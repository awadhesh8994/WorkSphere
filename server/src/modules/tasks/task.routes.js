import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ok, created, noContent } from "../../utils/response.js";
import { ApiError } from "../../utils/ApiError.js";
import { validate } from "../../middleware/validate.js";
import { authenticate } from "../../middleware/authenticate.js";
import { resolveTenant, requirePermission } from "../../middleware/tenant.js";
import { loadProject } from "../../middleware/project.js";
import { loadTask } from "../../middleware/task.js";
import { ctxFrom } from "../audit/audit.service.js";
import { canWriteInProject } from "../projects/project.access.js";
import { TASK_STATUS, TASK_PRIORITY } from "../../config/constants.js";
import * as svc from "./task.service.js";

const router = Router();
const T = [authenticate, resolveTenant];
const id = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");
const labels = z.array(z.string().trim().min(1).max(24)).max(8);

const createSchema = z.object({
  title: z.string().trim().min(2, "Give the task a title").max(200),
  description: z.string().max(10000).optional(),
  status: z.enum(TASK_STATUS).optional(),
  priority: z.enum(TASK_PRIORITY).optional(),
  assigneeId: id.nullable().optional(),
  dueAt: z.string().datetime().nullable().optional(),
  labels: labels.optional(),
  parentTaskId: id.nullable().optional(),
});
const updateSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().max(10000).optional(),
  status: z.enum(TASK_STATUS).optional(),
  priority: z.enum(TASK_PRIORITY).optional(),
  assigneeId: id.nullable().optional(),
  dueAt: z.string().datetime().nullable().optional(),
  labels: labels.optional(),
  position: z.number().finite().optional(),
  version: z.number().int().optional(),
});
const moveSchema = z.object({ status: z.enum(TASK_STATUS), position: z.number().finite(), version: z.number().int().optional() });

router.get("/projects/:projectId/tasks", ...T, loadProject(), asyncHandler(async (req, res) => {
  const { data, meta } = await svc.listProjectTasks(req.tenant.organizationId, req.project, req.user.id, req.query);
  ok(res, data, "OK", meta);
}));

router.post("/projects/:projectId/tasks", ...T, loadProject(), requirePermission("task:create"), validate({ body: createSchema }), asyncHandler(async (req, res) => {
  if (!canWriteInProject(req.tenant.role, req.projectAccess)) throw ApiError.forbidden("You have view-only access to this project");
  if (req.project.archivedAt) throw ApiError.conflict("This project is archived. Restore it to add tasks.", "PROJECT_ARCHIVED");
  const body = { ...req.valid.body, dueAt: req.valid.body.dueAt ? new Date(req.valid.body.dueAt) : undefined };
  const task = await svc.createTask(ctxFrom(req), req.project, body);
  created(res, (await svc.serializeTasks([task], req.tenant.organizationId))[0], "Task created");
}));

router.get("/tasks", ...T, asyncHandler(async (req, res) => {
  ok(res, await svc.listMyTasks({ organizationId: req.tenant.organizationId, userId: req.user.id, role: req.tenant.role }, req.query));
}));

router.get("/tasks/:taskId", ...T, loadTask(), asyncHandler(async (req, res) => ok(res, { ...(await svc.getTaskDetail(req.tenant.organizationId, req.task, req.project)), myAccessLevel: req.projectAccess })));

router.patch("/tasks/:taskId", ...T, loadTask(), validate({ body: updateSchema }), asyncHandler(async (req, res) => {
  const updated = await svc.updateTask(ctxFrom(req), req.tenant.role, req.task, req.projectAccess, req.valid.body);
  ok(res, (await svc.serializeTasks([updated], req.tenant.organizationId))[0], "Task updated");
}));

router.patch("/tasks/:taskId/move", ...T, loadTask(), validate({ body: moveSchema }), asyncHandler(async (req, res) => {
  const updated = await svc.updateTask(ctxFrom(req), req.tenant.role, req.task, req.projectAccess, req.valid.body);
  ok(res, (await svc.serializeTasks([updated], req.tenant.organizationId))[0], "Task moved");
}));

router.delete("/tasks/:taskId", ...T, loadTask(), requirePermission("task:delete"), asyncHandler(async (req, res) => {
  await svc.deleteTask(ctxFrom(req), req.task);
  noContent(res);
}));

router.get("/tasks/:taskId/activity", ...T, loadTask(), asyncHandler(async (req, res) => ok(res, await svc.taskActivity(req.tenant.organizationId, req.task._id))));

export default router;
