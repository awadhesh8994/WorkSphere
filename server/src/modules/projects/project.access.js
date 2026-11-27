import mongoose from "mongoose";
import { Membership, Project, ProjectMembership } from "../../models/index.js";
import { isOrgAdmin, isManagerOrAbove } from "../../config/permissions.js";

/**
 * Project access policy.
 *  - ORGANIZATION projects: every active org member can read.
 *  - PRIVATE projects: only Owners/Admins and explicit project members can read.
 */
export async function resolveProjectAccess({ userId, organizationId, projectId }) {
  if (![userId, organizationId, projectId].every((v) => mongoose.isValidObjectId(v))) return null;
  const membership = await Membership.findOne({ organizationId, userId, status: "ACTIVE" });
  if (!membership) return null;
  const project = await Project.findOne({ _id: projectId, organizationId });
  if (!project) return null;
  const pm = await ProjectMembership.findOne({ projectId, userId });
  const role = membership.role;
  const canRead = project.visibility === "ORGANIZATION" || isOrgAdmin(role) || Boolean(pm);
  if (!canRead) return null;
  return { project, role, projectAccess: pm?.accessLevel || null };
}

export const canReadProject = async (args) => Boolean(await resolveProjectAccess(args));

/** Writers: Managers and above, plus Employees who are not restricted to project-level VIEWER. */
export function canWriteInProject(role, projectAccess) {
  if (role === "VIEWER") return false;
  if (isManagerOrAbove(role)) return true;
  return projectAccess !== "VIEWER";
}

export function canManageProject(role) { return isManagerOrAbove(role); }
