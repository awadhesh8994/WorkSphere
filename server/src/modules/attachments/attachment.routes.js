import express, { Router } from "express";
import { z } from "zod";
import { Attachment, User } from "../../models/index.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ok, created, noContent } from "../../utils/response.js";
import { ApiError } from "../../utils/ApiError.js";
import { validate } from "../../middleware/validate.js";
import { authenticate } from "../../middleware/authenticate.js";
import { resolveTenant, requirePermission } from "../../middleware/tenant.js";
import { loadTask } from "../../middleware/task.js";
import { ctxFrom, recordAudit } from "../audit/audit.service.js";
import { canWriteInProject } from "../projects/project.access.js";
import { isManagerOrAbove } from "../../config/permissions.js";
import { assertWithinLimit } from "../billing/plan.service.js";
import { storage } from "../../storage/index.js";
import * as svc from "./attachment.service.js";

const router = Router();
const T = [authenticate, resolveTenant];

const presignSchema = z.object({ fileName: z.string().trim().min(1).max(200), size: z.number().int().positive() });
const completeSchema = z.object({ attachmentId: z.string().regex(/^[a-f\d]{24}$/i) });

async function present(list) {
  const users = new Map((await User.find({ _id: { $in: list.map((a) => a.uploaderId) } }).select("name")).map((u) => [String(u._id), u.name]));
  return list.map((a) => ({ ...a.toJSON(), uploaderName: users.get(String(a.uploaderId)) || "Unknown", isImage: svc.IMAGE_TYPES.has(a.contentType) }));
}

router.get("/tasks/:taskId/attachments", ...T, loadTask(), asyncHandler(async (req, res) => {
  ok(res, await present(await Attachment.find({ organizationId: req.tenant.organizationId, taskId: req.task._id, status: "READY" }).sort({ createdAt: -1 })));
}));

/** Step 1: validate intent, enforce plan storage, reserve a record and hand back a signed upload URL. */
router.post("/tasks/:taskId/attachments/presign", ...T, loadTask(), requirePermission("attachment:upload"), validate({ body: presignSchema }), asyncHandler(async (req, res) => {
  if (!canWriteInProject(req.tenant.role, req.projectAccess)) throw ApiError.forbidden("You have view-only access to this project");
  const { fileName, size } = req.valid.body;
  const ext = svc.validateDeclared(fileName, size);
  await assertWithinLimit(req.tenant.organizationId, "storageMb", Math.ceil((size / 1024 / 1024) * 100) / 100);
  const attachment = await Attachment.create({
    organizationId: req.tenant.organizationId, taskId: req.task._id, uploaderId: req.user.id,
    originalName: svc.cleanName(fileName), storageKey: svc.newStorageKey(req.tenant.organizationId),
    contentType: svc.ALLOWED[ext].mime, declaredSize: size, status: "PENDING",
  });
  const upload = svc.signedUrl("upload", attachment._id, 10 * 60_000);
  created(res, { attachment: attachment.toJSON(), upload: { ...upload, method: "PUT" } }, "Upload ready");
}));

/** Step 3: confirm the bytes actually landed and match what was declared. */
router.post("/tasks/:taskId/attachments/complete", ...T, loadTask(), validate({ body: completeSchema }), asyncHandler(async (req, res) => {
  const a = await svc.findAttachment(req.tenant.organizationId, req.task._id, req.valid.body.attachmentId);
  if (String(a.uploaderId) !== req.user.id) throw ApiError.forbidden();
  if (a.status === "READY") return ok(res, (await present([a]))[0], "Attachment ready");
  if (!(await storage.exists(a.storageKey))) throw ApiError.badRequest("The file was not uploaded yet");
  const size = await storage.size(a.storageKey);
  if (size !== a.declaredSize) { await storage.remove(a.storageKey); await a.deleteOne(); throw ApiError.badRequest("The uploaded file size did not match. Please try again."); }
  a.status = "READY"; a.sizeBytes = size;
  await a.save();
  await recordAudit(ctxFrom(req), { action: "attachment.added", entityType: "Task", entityId: req.task._id, summary: `Attached ${a.originalName} to ${req.task.key}` });
  created(res, (await present([a]))[0], "File attached");
}));

router.get("/tasks/:taskId/attachments/:attachmentId/link", ...T, loadTask(), asyncHandler(async (req, res) => {
  const a = await svc.findAttachment(req.tenant.organizationId, req.task._id, req.params.attachmentId);
  if (a.status !== "READY") throw ApiError.notFound("Attachment not found");
  const inline = req.query.inline === "1" && svc.IMAGE_TYPES.has(a.contentType);
  ok(res, { ...svc.signedUrl("download", a._id, 5 * 60_000, inline ? "inline" : "") });
}));

router.delete("/tasks/:taskId/attachments/:attachmentId", ...T, loadTask(), asyncHandler(async (req, res) => {
  const a = await svc.findAttachment(req.tenant.organizationId, req.task._id, req.params.attachmentId);
  if (String(a.uploaderId) !== req.user.id && !isManagerOrAbove(req.tenant.role)) throw ApiError.forbidden("You can only remove files you uploaded");
  await storage.remove(a.storageKey).catch(() => {});
  await a.deleteOne();
  await recordAudit(ctxFrom(req), { action: "attachment.removed", entityType: "Task", entityId: req.task._id, summary: `Removed ${a.originalName} from ${req.task.key}` });
  noContent(res);
}));

/** File transfer endpoints are authorised by short-lived signatures, so plain <img>/<a> tags work. */
export const fileRouter = Router();

fileRouter.put("/upload/:id", express.raw({ type: () => true, limit: svc.MAX_BYTES + 1024 }), asyncHandler(async (req, res) => {
  if (!svc.verifySignature("upload", req.params.id, req.query.exp, req.query.sig)) throw new ApiError(403, "LINK_EXPIRED", "This upload link is invalid or has expired");
  const a = await Attachment.findOne({ _id: req.params.id, status: "PENDING" });
  if (!a) throw ApiError.notFound("Upload not found");
  const buffer = req.body;
  if (!Buffer.isBuffer(buffer) || buffer.length !== a.declaredSize) throw ApiError.badRequest("The uploaded file size does not match what was declared");
  svc.validateContent(svc.extOf(a.originalName), buffer);
  await storage.put(a.storageKey, buffer);
  ok(res, null, "Uploaded");
}));

fileRouter.get("/download/:id", asyncHandler(async (req, res) => {
  const inline = req.query.inline ? "inline" : "";
  if (!svc.verifySignature("download", req.params.id, req.query.exp, req.query.sig, inline)) throw new ApiError(403, "LINK_EXPIRED", "This download link is invalid or has expired");
  const a = await Attachment.findOne({ _id: req.params.id, status: "READY" });
  if (!a) throw ApiError.notFound("File not found");
  const asInline = inline && svc.IMAGE_TYPES.has(a.contentType);
  res.setHeader("Content-Type", a.contentType);
  res.setHeader("Content-Length", a.sizeBytes);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");
  res.setHeader("Content-Disposition", `${asInline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(a.originalName)}`);
  storage.stream(a.storageKey).on("error", () => res.destroy()).pipe(res);
}));

export default router;
