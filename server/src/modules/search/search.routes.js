import { Router } from "express";
import { Project, Task, Membership, User } from "../../models/index.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ok } from "../../utils/response.js";
import { authenticate } from "../../middleware/authenticate.js";
import { resolveTenant } from "../../middleware/tenant.js";
import { escapeRegex } from "../../utils/pagination.js";
import { accessibleProjectIds } from "../projects/project.service.js";

const router = Router();

/** Global search for the top bar. Results are limited to projects the caller may read. */
router.get("/organizations/:organizationId/search", authenticate, resolveTenant, asyncHandler(async (req, res) => {
  const q = String(req.query.q || "").trim().slice(0, 60);
  if (q.length < 2) return ok(res, { projects: [], tasks: [], members: [] });
  const rx = new RegExp(escapeRegex(q), "i");
  const { organizationId, role } = req.tenant;
  const ids = await accessibleProjectIds(organizationId, req.user.id, role);
  const [projects, tasks, users] = await Promise.all([
    Project.find({ organizationId, _id: { $in: ids }, $or: [{ name: rx }, { key: rx }] }).limit(5).select("name key color status"),
    Task.find({ organizationId, projectId: { $in: ids }, archivedAt: null, $or: [{ title: rx }, { key: rx }] }).limit(6).select("title key status projectId"),
    User.find({ $or: [{ name: rx }, { email: rx }] }).limit(20).select("name email avatarColor"),
  ]);
  const memberIds = new Set((await Membership.find({ organizationId, status: "ACTIVE", userId: { $in: users.map((u) => u._id) } }).select("userId")).map((m) => String(m.userId)));
  ok(res, {
    projects: projects.map((p) => p.toJSON()),
    tasks: tasks.map((t) => t.toJSON()),
    members: users.filter((u) => memberIds.has(String(u._id))).slice(0, 5).map((u) => u.toJSON()),
  });
}));

export default router;
