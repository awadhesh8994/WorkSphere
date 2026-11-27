import { Router } from "express";
import { AuditLog, User } from "../../models/index.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ok } from "../../utils/response.js";
import { authenticate } from "../../middleware/authenticate.js";
import { resolveTenant, requirePermission } from "../../middleware/tenant.js";
import { parsePagination, pageMeta, escapeRegex } from "../../utils/pagination.js";

const router = Router();

/** Read-only by design: there is no route (and no code path) that updates or deletes audit records. */
router.get("/organizations/:organizationId/audit-logs", authenticate, resolveTenant, requirePermission("audit:read"), asyncHandler(async (req, res) => {
  const { organizationId } = req.tenant;
  const pg = parsePagination(req.query, { defaultLimit: 25 });
  const filter = { organizationId };
  if (/^[a-f\d]{24}$/i.test(req.query.actorId || "")) filter.actorId = req.query.actorId;
  if (req.query.action) filter.action = new RegExp(`^${escapeRegex(String(req.query.action))}`);
  if (req.query.entityType) filter.entityType = String(req.query.entityType);
  const range = {};
  if (req.query.from && !Number.isNaN(Date.parse(req.query.from))) range.$gte = new Date(req.query.from);
  if (req.query.to && !Number.isNaN(Date.parse(req.query.to))) { const t = new Date(req.query.to); t.setHours(23, 59, 59, 999); range.$lte = t; }
  if (Object.keys(range).length) filter.createdAt = range;
  if (req.query.q) filter.summary = new RegExp(escapeRegex(String(req.query.q)), "i");

  const [items, total] = await Promise.all([AuditLog.find(filter).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit), AuditLog.countDocuments(filter)]);
  const users = new Map((await User.find({ _id: { $in: items.map((i) => i.actorId).filter(Boolean) } }).select("name avatarColor email")).map((u) => [String(u._id), u]));
  ok(res, items.map((i) => ({ ...i.toJSON(), actor: i.actorId && users.get(String(i.actorId)) ? { id: String(i.actorId), name: users.get(String(i.actorId)).name, avatarColor: users.get(String(i.actorId)).avatarColor } : null })), "OK", pageMeta(pg, total));
}));

export default router;
