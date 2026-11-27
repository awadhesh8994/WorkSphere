import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ok, created, noContent } from "../../utils/response.js";
import { ApiError } from "../../utils/ApiError.js";
import { validate } from "../../middleware/validate.js";
import { authenticate } from "../../middleware/authenticate.js";
import { resolveTenant, requirePermission } from "../../middleware/tenant.js";
import { loadProject } from "../../middleware/project.js";
import { ctxFrom } from "../audit/audit.service.js";
import { PROJECT_STATUS, PROJECT_VISIBILITY, PROJECT_ACCESS } from "../../config/constants.js";
import { Task, User } from "../../models/index.js";
import * as svc from "./project.service.js";

const router = Router();
const T = [authenticate, resolveTenant];
const id = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const createSchema = z.object({
  workspaceId: id,
  name: z.string().trim().min(2, "Enter a project name").max(80),
  key: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9]{1,5}$/, "Use 2–6 letters or numbers, starting with a letter"),
  description: z.string().trim().max(1000).optional(),
  visibility: z.enum(PROJECT_VISIBILITY).optional(),
  color: color.optional(),
  dueDate: z.string().datetime().nullable().optional(),
});
const updateSchema = createSchema.omit({ key: true }).partial().extend({ status: z.enum(PROJECT_STATUS).optional() });
const memberSchema = z.object({ userId: id, accessLevel: z.enum(PROJECT_ACCESS).default("MEMBER") });
const withAccess = (req, data) => ({ ...data, myAccessLevel: req.projectAccess });

router.get("/organizations/:organizationId/projects", ...T, asyncHandler(async (req, res) => {
  const { data, meta } = await svc.listProjects({ organizationId: req.tenant.organizationId, userId: req.user.id, role: req.tenant.role }, req.query);
  ok(res, data, "OK", meta);
}));

router.post("/organizations/:organizationId/projects", ...T, requirePermission("project:create"), validate({ body: createSchema }), asyncHandler(async (req, res) => {
  const project = await svc.createProject(ctxFrom(req), req.valid.body);
  created(res, (await svc.decorate([project], req.tenant.organizationId))[0], "Project created");
}));

router.get("/projects/:projectId", ...T, loadProject(), asyncHandler(async (req, res) => {
  const [p] = await svc.decorate([req.project], req.tenant.organizationId);
  ok(res, withAccess(req, p));
}));

router.patch("/projects/:projectId", ...T, loadProject(), requirePermission("project:update"), validate({ body: updateSchema }), asyncHandler(async (req, res) => {
  const body = { ...req.valid.body };
  if (body.dueDate !== undefined) body.dueDate = body.dueDate ? new Date(body.dueDate) : null;
  const project = await svc.updateProject(ctxFrom(req), req.project, body);
  const [p] = await svc.decorate([project], req.tenant.organizationId);
  ok(res, withAccess(req, p), "Project updated");
}));

router.delete("/projects/:projectId", ...T, loadProject(), requirePermission("project:delete"), asyncHandler(async (req, res) => {
  await svc.deleteProject(ctxFrom(req), req.project);
  noContent(res);
}));

router.get("/projects/:projectId/members", ...T, loadProject(), asyncHandler(async (req, res) => ok(res, await svc.listProjectMembers(req.project))));
router.post("/projects/:projectId/members", ...T, loadProject(), requirePermission("project:members"), validate({ body: memberSchema }), asyncHandler(async (req, res) => {
  await svc.addProjectMember(ctxFrom(req), req.project, req.valid.body);
  created(res, await svc.listProjectMembers(req.project), "Member added to project");
}));
router.delete("/projects/:projectId/members/:userId", ...T, loadProject(), requirePermission("project:members"), asyncHandler(async (req, res) => {
  await svc.removeProjectMember(ctxFrom(req), req.project, req.params.userId);
  noContent(res);
}));

/** CSV export. Synchronous and bounded: fine for typical project sizes. */
router.get("/projects/:projectId/export.csv", ...T, loadProject(), requirePermission("analytics:read"), asyncHandler(async (req, res) => {
  const tasks = await Task.find({ organizationId: req.tenant.organizationId, projectId: req.project._id, archivedAt: null }).sort({ number: 1 }).limit(5000);
  const users = new Map((await User.find({ _id: { $in: tasks.flatMap((t) => [t.assigneeId, t.reporterId]).filter(Boolean) } }).select("name")).map((u) => [String(u._id), u.name]));
  // Neutralise spreadsheet formula injection (=, +, -, @) as well as CSV quoting.
  const cell = (v) => { let s = v == null ? "" : String(v); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replaceAll('"', '""')}"`; };
  const rows = [["Key", "Title", "Status", "Priority", "Assignee", "Reporter", "Due", "Labels", "Created"].map(cell).join(",")];
  for (const t of tasks) rows.push([t.key, t.title, t.status, t.priority, users.get(String(t.assigneeId)) || "", users.get(String(t.reporterId)) || "", t.dueAt?.toISOString() || "", t.labels.join("; "), t.createdAt.toISOString()].map(cell).join(","));
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${req.project.key}-tasks.csv"`);
  res.send(rows.join("\n"));
}));

export default router;
void ApiError;
