import { Project, ProjectMembership, Task, Comment, Attachment, Workspace, Membership, User } from "../../models/index.js";
import { withTransaction } from "../../config/database.js";
import { ApiError } from "../../utils/ApiError.js";
import { escapeRegex, parsePagination, pageMeta } from "../../utils/pagination.js";
import { assertWithinLimit } from "../billing/plan.service.js";
import { recordAudit } from "../audit/audit.service.js";
import { queueEvent } from "../notifications/outbox.service.js";
import { isOrgAdmin } from "../../config/permissions.js";
import { storage } from "../../storage/index.js";

/** Ids of projects this user may read in this organization (ORGANIZATION visibility + private ones they belong to). */
export async function accessibleProjectIds(organizationId, userId, role) {
  if (isOrgAdmin(role)) return (await Project.find({ organizationId }).select("_id")).map((p) => p._id);
  const memberOf = (await ProjectMembership.find({ organizationId, userId }).select("projectId")).map((p) => p.projectId);
  const rows = await Project.find({ organizationId, $or: [{ visibility: "ORGANIZATION" }, { _id: { $in: memberOf } }] }).select("_id");
  return rows.map((p) => p._id);
}

const SORTS = { createdAt: "createdAt", name: "name", dueDate: "dueDate", updatedAt: "updatedAt" };

export async function listProjects({ organizationId, userId, role }, query) {
  const pg = parsePagination(query);
  const ids = await accessibleProjectIds(organizationId, userId, role);
  const filter = { organizationId, _id: { $in: ids } };
  if (query.workspaceId) filter.workspaceId = query.workspaceId;
  if (query.status) filter.status = query.status;
  else if (query.includeArchived !== "true") filter.archivedAt = null;
  if (query.q) { const rx = new RegExp(escapeRegex(query.q), "i"); filter.$or = [{ name: rx }, { key: rx }]; }
  const sortBy = SORTS[query.sortBy] || "createdAt";
  const order = query.order === "asc" ? 1 : -1;

  const [items, total] = await Promise.all([
    Project.find(filter).sort({ [sortBy]: order, _id: 1 }).skip(pg.skip).limit(pg.limit),
    Project.countDocuments(filter),
  ]);
  return { data: await decorate(items, organizationId), meta: pageMeta(pg, total) };
}

/** Attach task progress, member counts and workspace names (3 aggregate queries, no N+1). */
export async function decorate(projects, organizationId) {
  const ids = projects.map((p) => p._id);
  const [taskStats, memberStats, workspaces] = await Promise.all([
    Task.aggregate([
      { $match: { organizationId, projectId: { $in: ids }, parentTaskId: null, archivedAt: null } },
      { $group: { _id: "$projectId", total: { $sum: 1 }, done: { $sum: { $cond: [{ $eq: ["$status", "DONE"] }, 1, 0] } }, overdue: { $sum: { $cond: [{ $and: [{ $ne: ["$status", "DONE"] }, { $lt: ["$dueAt", new Date()] }, { $ne: ["$dueAt", null] }] }, 1, 0] } } } },
    ]),
    ProjectMembership.aggregate([{ $match: { projectId: { $in: ids } } }, { $group: { _id: "$projectId", n: { $sum: 1 } } }]),
    Workspace.find({ _id: { $in: projects.map((p) => p.workspaceId) } }).select("name color"),
  ]);
  const ts = new Map(taskStats.map((t) => [String(t._id), t]));
  const ms = new Map(memberStats.map((m) => [String(m._id), m.n]));
  const ws = new Map(workspaces.map((w) => [String(w._id), w]));
  return projects.map((p) => {
    const s = ts.get(String(p._id)) || { total: 0, done: 0, overdue: 0 };
    return { ...p.toJSON(), taskCount: s.total, doneCount: s.done, overdueCount: s.overdue, progress: s.total ? Math.round((s.done / s.total) * 100) : 0, memberCount: ms.get(String(p._id)) || 0, workspace: ws.get(String(p.workspaceId)) ? { id: String(p.workspaceId), name: ws.get(String(p.workspaceId)).name, color: ws.get(String(p.workspaceId)).color } : null };
  });
}

export async function createProject(ctx, body) {
  const workspace = await Workspace.findOne({ _id: body.workspaceId, organizationId: ctx.organizationId, archivedAt: null });
  if (!workspace) throw ApiError.badRequest("Choose a workspace that belongs to this organization");
  await assertWithinLimit(ctx.organizationId, "projects", 1);
  if (await Project.exists({ organizationId: ctx.organizationId, key: body.key })) throw ApiError.conflict(`The key ${body.key} is already used by another project`, "KEY_TAKEN");
  return withTransaction(async (session) => {
    const [project] = await Project.create([{ ...body, organizationId: ctx.organizationId, createdBy: ctx.actorId }], { session });
    await ProjectMembership.create([{ organizationId: ctx.organizationId, projectId: project._id, userId: ctx.actorId, accessLevel: "MANAGER" }], { session });
    await recordAudit(ctx, { action: "project.created", entityType: "Project", entityId: project._id, summary: `Created project ${project.name} (${project.key})` }, session);
    return project;
  });
}

export async function updateProject(ctx, project, patch) {
  if (patch.workspaceId) {
    const ws = await Workspace.findOne({ _id: patch.workspaceId, organizationId: ctx.organizationId, archivedAt: null });
    if (!ws) throw ApiError.badRequest("Choose a workspace that belongs to this organization");
  }
  const wasArchived = Boolean(project.archivedAt);
  const becomesArchived = patch.status === "ARCHIVED";
  if (wasArchived && patch.status && !becomesArchived) await assertWithinLimit(ctx.organizationId, "projects", 1);
  const before = { status: project.status, visibility: project.visibility, name: project.name };
  Object.assign(project, patch);
  if (patch.status) project.archivedAt = becomesArchived ? new Date() : null;
  await withTransaction(async (session) => {
    await project.save({ session });
    const action = becomesArchived && !wasArchived ? "project.archived" : "project.updated";
    await recordAudit(ctx, { action, entityType: "Project", entityId: project._id, summary: `${action === "project.archived" ? "Archived" : "Updated"} project ${project.name}`, metadata: { before, fields: Object.keys(patch) } }, session);
  });
  return project;
}

/** Permanently delete a project and everything inside it. Files are removed after the database commit. */
export async function deleteProject(ctx, project) {
  const attachments = await Attachment.find({ organizationId: ctx.organizationId, taskId: { $in: (await Task.find({ projectId: project._id, organizationId: ctx.organizationId }).select("_id")).map((t) => t._id) } }).select("storageKey");
  await withTransaction(async (session) => {
    const taskIds = (await Task.find({ projectId: project._id, organizationId: ctx.organizationId }).select("_id").session(session)).map((t) => t._id);
    await Comment.deleteMany({ organizationId: ctx.organizationId, taskId: { $in: taskIds } }, { session });
    await Attachment.deleteMany({ organizationId: ctx.organizationId, taskId: { $in: taskIds } }, { session });
    await Task.deleteMany({ organizationId: ctx.organizationId, projectId: project._id }, { session });
    await ProjectMembership.deleteMany({ projectId: project._id }, { session });
    await project.deleteOne({ session });
    await recordAudit(ctx, { action: "project.deleted", entityType: "Project", entityId: project._id, summary: `Deleted project ${project.name}`, metadata: { tasks: taskIds.length } }, session);
  });
  await Promise.all(attachments.map((a) => storage.remove(a.storageKey).catch(() => {})));
}

export async function listProjectMembers(project) {
  const rows = await ProjectMembership.find({ projectId: project._id }).populate("userId", "name email avatarColor");
  const roles = new Map((await Membership.find({ organizationId: project.organizationId, userId: { $in: rows.map((r) => r.userId?._id) } }).select("userId role")).map((m) => [String(m.userId), m.role]));
  return rows.filter((r) => r.userId).map((r) => ({ userId: String(r.userId._id), name: r.userId.name, email: r.userId.email, avatarColor: r.userId.avatarColor, accessLevel: r.accessLevel, orgRole: roles.get(String(r.userId._id)) }));
}

export async function addProjectMember(ctx, project, { userId, accessLevel }) {
  const membership = await Membership.findOne({ organizationId: ctx.organizationId, userId, status: "ACTIVE" });
  if (!membership) throw ApiError.badRequest("That person is not an active member of this organization");
  const existing = await ProjectMembership.findOne({ projectId: project._id, userId });
  await withTransaction(async (session) => {
    if (existing) { existing.accessLevel = accessLevel; await existing.save({ session }); }
    else {
      await ProjectMembership.create([{ organizationId: ctx.organizationId, projectId: project._id, userId, accessLevel }], { session });
      await queueEvent(ctx, "project.member_added", { projectId: String(project._id), userId: String(userId) }, session);
    }
    const u = await User.findById(userId).select("name").session(session);
    await recordAudit(ctx, { action: "project.member_added", entityType: "Project", entityId: project._id, summary: `Added ${u?.name} to ${project.name} as ${accessLevel.toLowerCase()}`, metadata: { userId: String(userId), accessLevel } }, session);
  });
}

export async function removeProjectMember(ctx, project, userId) {
  const res = await ProjectMembership.deleteOne({ projectId: project._id, userId });
  if (!res.deletedCount) throw ApiError.notFound("That person is not on this project");
  await Task.updateMany({ organizationId: ctx.organizationId, projectId: project._id, assigneeId: userId, status: { $ne: "DONE" } }, { $set: { assigneeId: null } });
  await recordAudit(ctx, { action: "project.member_removed", entityType: "Project", entityId: project._id, summary: `Removed a member from ${project.name}`, metadata: { userId: String(userId) } });
}
