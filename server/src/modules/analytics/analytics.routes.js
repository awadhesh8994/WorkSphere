import { Router } from "express";
import { Task, Project, Membership, User } from "../../models/index.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ok } from "../../utils/response.js";
import { authenticate } from "../../middleware/authenticate.js";
import { resolveTenant, requirePermission } from "../../middleware/tenant.js";
import { accessibleProjectIds } from "../projects/project.service.js";

const router = Router();
const T = [authenticate, resolveTenant];

/**
 * Metric definitions (all scoped to projects the caller may read, top-level tasks only, archived excluded):
 *  open = status != DONE · overdue = open with dueAt in the past · completedOverTime = tasks by completedAt day.
 */
router.get("/organizations/:organizationId/analytics/overview", ...T, requirePermission("analytics:read"), asyncHandler(async (req, res) => {
  const { organizationId, role } = req.tenant;
  const days = Math.min(90, Math.max(7, Number.parseInt(req.query.days, 10) || 30));
  const since = new Date(); since.setHours(0, 0, 0, 0); since.setDate(since.getDate() - (days - 1));
  const now = new Date();
  const projectIds = await accessibleProjectIds(organizationId, req.user.id, role);
  const base = { organizationId, projectId: { $in: projectIds }, parentTaskId: null, archivedAt: null };

  const [byStatus, byPriority, overdue, completed, workload, perProject, activeProjects, members] = await Promise.all([
    Task.aggregate([{ $match: base }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
    Task.aggregate([{ $match: { ...base, status: { $ne: "DONE" } } }, { $group: { _id: "$priority", n: { $sum: 1 } } }]),
    Task.countDocuments({ ...base, status: { $ne: "DONE" }, dueAt: { $lt: now, $ne: null } }),
    Task.aggregate([{ $match: { ...base, completedAt: { $gte: since } } }, { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$completedAt" } }, n: { $sum: 1 } } }]),
    Task.aggregate([
      { $match: { ...base, status: { $ne: "DONE" } } },
      { $group: { _id: "$assigneeId", open: { $sum: 1 }, overdue: { $sum: { $cond: [{ $and: [{ $ne: ["$dueAt", null] }, { $lt: ["$dueAt", now] }] }, 1, 0] } } } },
      { $sort: { open: -1 } }, { $limit: 12 },
    ]),
    Task.aggregate([{ $match: base }, { $group: { _id: "$projectId", total: { $sum: 1 }, done: { $sum: { $cond: [{ $eq: ["$status", "DONE"] }, 1, 0] } } } }]),
    Project.countDocuments({ organizationId, _id: { $in: projectIds }, archivedAt: null, status: "ACTIVE" }),
    Membership.countDocuments({ organizationId, status: "ACTIVE" }),
  ]);

  const statusMap = Object.fromEntries(["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"].map((s) => [s, 0]));
  for (const r of byStatus) statusMap[r._id] = r.n;
  const priorityMap = Object.fromEntries(["LOW", "MEDIUM", "HIGH", "URGENT"].map((s) => [s, 0]));
  for (const r of byPriority) priorityMap[r._id] = r.n;

  const doneByDay = new Map(completed.map((c) => [c._id, c.n]));
  const series = [];
  for (let i = 0; i < days; i += 1) {
    const d = new Date(since); d.setDate(since.getDate() + i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    series.push({ date: key, completed: doneByDay.get(key) || 0 });
  }

  const users = new Map((await User.find({ _id: { $in: workload.map((w) => w._id).filter(Boolean) } }).select("name avatarColor")).map((u) => [String(u._id), u]));
  const projects = new Map((await Project.find({ _id: { $in: perProject.map((p) => p._id) } }).select("name key color")).map((p) => [String(p._id), p]));
  const total = Object.values(statusMap).reduce((a, b) => a + b, 0);

  ok(res, {
    totals: { activeProjects, members, tasks: total, open: total - statusMap.DONE, overdue, completed: statusMap.DONE, completionRate: total ? Math.round((statusMap.DONE / total) * 100) : 0 },
    tasksByStatus: statusMap, openByPriority: priorityMap, completedOverTime: series,
    workload: workload.map((w) => ({ userId: w._id ? String(w._id) : null, name: w._id ? users.get(String(w._id))?.name || "Former member" : "Unassigned", avatarColor: users.get(String(w._id))?.avatarColor, open: w.open, overdue: w.overdue })),
    projectProgress: perProject.map((p) => ({ projectId: String(p._id), name: projects.get(String(p._id))?.name, key: projects.get(String(p._id))?.key, color: projects.get(String(p._id))?.color, total: p.total, done: p.done, percent: p.total ? Math.round((p.done / p.total) * 100) : 0 })).sort((a, b) => b.total - a.total).slice(0, 8),
    range: { days, since },
  });
}));

export default router;
