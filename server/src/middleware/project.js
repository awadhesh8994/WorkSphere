import { ApiError } from "../utils/ApiError.js";
import { resolveProjectAccess } from "../modules/projects/project.access.js";

/** Load a project under the trusted tenant and enforce read access. Foreign or hidden projects look like 404. */
export const loadProject = (paramName = "projectId") => async (req, _res, next) => {
  const access = await resolveProjectAccess({ userId: req.user.id, organizationId: req.tenant.organizationId, projectId: req.params[paramName] });
  if (!access) return next(ApiError.notFound("Project not found"));
  req.project = access.project;
  req.projectAccess = access.projectAccess;
  next();
};
