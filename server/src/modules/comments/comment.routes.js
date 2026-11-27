import { Router } from "express";
import { z } from "zod";
import { Comment, User, Membership } from "../../models/index.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ok, created, noContent } from "../../utils/response.js";
import { ApiError } from "../../utils/ApiError.js";
import { withTransaction } from "../../config/database.js";
import { validate } from "../../middleware/validate.js";
import { authenticate } from "../../middleware/authenticate.js";
import { resolveTenant, requirePermission } from "../../middleware/tenant.js";
import { loadTask } from "../../middleware/task.js";
import { ctxFrom } from "../audit/audit.service.js";
import { queueEvent, nudgeOutbox } from "../notifications/outbox.service.js";
import { canWriteInProject, resolveProjectAccess } from "../projects/project.access.js";
import { isManagerOrAbove } from "../../config/permissions.js";

const router = Router();
const T = [authenticate, resolveTenant];
const id = z.string().regex(/^[a-f\d]{24}$/i);
const bodySchema = z.object({ body: z.string().trim().min(1, "Write a comment first").max(4000), mentions: z.array(id).max(10).optional() });

async function withAuthors(comments) {
  const users = new Map((await User.find({ _id: { $in: comments.map((c) => c.authorId) } }).select("name avatarColor")).map((u) => [String(u._id), u]));
  return comments.map((c) => { const u = users.get(String(c.authorId)); return { ...c.toJSON(), author: u ? { id: String(u._id), name: u.name, avatarColor: u.avatarColor } : null }; });
}

router.get("/tasks/:taskId/comments", ...T, loadTask(), asyncHandler(async (req, res) => {
  ok(res, await withAuthors(await Comment.find({ organizationId: req.tenant.organizationId, taskId: req.task._id }).sort({ createdAt: 1 }).limit(500)));
}));

router.post("/tasks/:taskId/comments", ...T, loadTask(), requirePermission("comment:create"), validate({ body: bodySchema }), asyncHandler(async (req, res) => {
  if (!canWriteInProject(req.tenant.role, req.projectAccess)) throw ApiError.forbidden("You have view-only access to this project");
  // Mentions must be active members who can see this project; silently drop anyone else.
  const mentions = [];
  for (const uid of new Set(req.valid.body.mentions || [])) {
    if (await resolveProjectAccess({ userId: uid, organizationId: req.tenant.organizationId, projectId: req.task.projectId })) {
      if (await Membership.exists({ organizationId: req.tenant.organizationId, userId: uid, status: "ACTIVE" })) mentions.push(uid);
    }
  }
  const comment = await withTransaction(async (session) => {
    const [c] = await Comment.create([{ organizationId: req.tenant.organizationId, taskId: req.task._id, authorId: req.user.id, body: req.valid.body.body, mentions }], { session });
    await queueEvent(ctxFrom(req), "comment.created", { commentId: String(c._id), taskId: String(req.task._id), projectId: String(req.task.projectId) }, session);
    return c;
  });
  nudgeOutbox();
  created(res, (await withAuthors([comment]))[0], "Comment added");
}));

const loadComment = async (req) => {
  const c = await Comment.findOne({ _id: req.params.commentId, organizationId: req.tenant.organizationId });
  if (!c) throw ApiError.notFound("Comment not found");
  return c;
};

router.patch("/comments/:commentId", ...T, validate({ body: bodySchema.pick({ body: true }) }), asyncHandler(async (req, res) => {
  const c = await loadComment(req);
  if (String(c.authorId) !== req.user.id) throw ApiError.forbidden("You can only edit your own comments");
  c.body = req.valid.body.body; c.editedAt = new Date();
  await c.save();
  ok(res, (await withAuthors([c]))[0], "Comment updated");
}));

router.delete("/comments/:commentId", ...T, asyncHandler(async (req, res) => {
  const c = await loadComment(req);
  if (String(c.authorId) !== req.user.id && !isManagerOrAbove(req.tenant.role)) throw ApiError.forbidden("You can only delete your own comments");
  await c.deleteOne();
  noContent(res);
}));

export default router;
