import mongoose from "mongoose";
import { Task } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { resolveProjectAccess } from "../modules/projects/project.access.js";

/** Load a task under the trusted tenant, then enforce read access to its project. */
export const loadTask = (paramName = "taskId") => async (req, _res, next) => {
  const raw = req.params[paramName];
  if (!mongoose.isValidObjectId(raw)) return next(ApiError.notFound("Task not found"));
  const task = await Task.findOne({ _id: raw, organizationId: req.tenant.organizationId });
  if (!task) return next(ApiError.notFound("Task not found"));
  const access = await resolveProjectAccess({ userId: req.user.id, organizationId: req.tenant.organizationId, projectId: task.projectId });
  if (!access) return next(ApiError.notFound("Task not found"));
  req.task = task; req.project = access.project; req.projectAccess = access.projectAccess;
  next();
};
