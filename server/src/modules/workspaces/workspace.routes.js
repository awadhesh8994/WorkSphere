import { Router } from "express";
import { z } from "zod";
import { Workspace, Project } from "../../models/index.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ok, created, noContent } from "../../utils/response.js";
import { ApiError } from "../../utils/ApiError.js";
import { uniqueSlug } from "../../utils/slug.js";
import { validate } from "../../middleware/validate.js";
import { authenticate } from "../../middleware/authenticate.js";
import { resolveTenant, requirePermission } from "../../middleware/tenant.js";
import { recordAudit, ctxFrom } from "../audit/audit.service.js";

const router = Router();
const T = [authenticate, resolveTenant];
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const createSchema = z.object({ name: z.string().trim().min(2, "Enter a workspace name").max(80), description: z.string().trim().max(300).optional(), color: color.optional() });
const updateSchema = createSchema.partial().extend({ archived: z.boolean().optional() });

async function withCounts(workspaces) {
  const counts = await Project.aggregate([
    { $match: { workspaceId: { $in: workspaces.map((w) => w._id) }, archivedAt: null } },
    { $group: { _id: "$workspaceId", n: { $sum: 1 } } },
  ]);
  const map = new Map(counts.map((c) => [String(c._id), c.n]));
  return workspaces.map((w) => ({ ...w.toJSON(), projectCount: map.get(String(w._id)) || 0 }));
}

router.get("/organizations/:organizationId/workspaces", ...T, asyncHandler(async (req, res) => {
  const filter = { organizationId: req.tenant.organizationId };
  if (req.query.archived !== "true") filter.archivedAt = null;
  ok(res, await withCounts(await Workspace.find(filter).sort({ name: 1 })));
}));

router.post("/organizations/:organizationId/workspaces", ...T, requirePermission("workspace:create"), validate({ body: createSchema }), asyncHandler(async (req, res) => {
  const { organizationId } = req.tenant;
  const slug = await uniqueSlug(req.valid.body.name, (s) => Workspace.exists({ organizationId, slug: s }));
  const ws = await Workspace.create({ ...req.valid.body, organizationId, slug, createdBy: req.user.id });
  await recordAudit(ctxFrom(req), { action: "workspace.created", entityType: "Workspace", entityId: ws._id, summary: `Created workspace ${ws.name}` });
  created(res, ws.toJSON(), "Workspace created");
}));

const load = async (req) => {
  const ws = await Workspace.findOne({ _id: req.params.workspaceId, organizationId: req.tenant.organizationId });
  if (!ws) throw ApiError.notFound("Workspace not found");
  return ws;
};

router.get("/workspaces/:workspaceId", ...T, asyncHandler(async (req, res) => ok(res, (await withCounts([await load(req)]))[0])));

router.patch("/workspaces/:workspaceId", ...T, requirePermission("workspace:update"), validate({ body: updateSchema }), asyncHandler(async (req, res) => {
  const ws = await load(req);
  const { archived, ...fields } = req.valid.body;
  Object.assign(ws, fields);
  if (archived !== undefined) ws.archivedAt = archived ? new Date() : null;
  await ws.save();
  await recordAudit(ctxFrom(req), { action: archived ? "workspace.archived" : "workspace.updated", entityType: "Workspace", entityId: ws._id, summary: `${archived ? "Archived" : "Updated"} workspace ${ws.name}` });
  ok(res, ws.toJSON(), archived ? "Workspace archived" : "Workspace updated");
}));

router.delete("/workspaces/:workspaceId", ...T, requirePermission("workspace:delete"), asyncHandler(async (req, res) => {
  const ws = await load(req);
  if (await Project.exists({ workspaceId: ws._id, organizationId: req.tenant.organizationId })) {
    throw ApiError.conflict("Move or delete this workspace's projects first, or archive the workspace instead.", "WORKSPACE_NOT_EMPTY");
  }
  await ws.deleteOne();
  await recordAudit(ctxFrom(req), { action: "workspace.deleted", entityType: "Workspace", entityId: ws._id, summary: `Deleted workspace ${ws.name}` });
  noContent(res);
}));

export default router;
