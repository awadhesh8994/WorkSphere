import { Task, Project, Comment, Attachment, User, Membership, AuditLog } from "../../models/index.js";
import { withTransaction } from "../../config/database.js";
import { ApiError } from "../../utils/ApiError.js";
import { escapeRegex, parsePagination, pageMeta } from "../../utils/pagination.js";
import { recordAudit } from "../audit/audit.service.js";
import { queueEvent, nudgeOutbox } from "../notifications/outbox.service.js";
import { resolveProjectAccess } from "../projects/project.access.js";
import { canBeAssigned, canEditTask, isManagerOrAbove } from "../../config/permissions.js";
import { accessibleProjectIds } from "../projects/project.service.js";
import { storage } from "../../storage/index.js";

const person = (u) => (u ? { id: String(u._id), name: u.name, avatarColor: u.avatarColor } : null);

/** The assignee must be an active, non-viewer member who can actually see the project. */
export async function assertAssignable(organizationId, projectId, assigneeId) {
  if (!assigneeId) return;
  const membership = await Membership.findOne({ organizationId, userId: assigneeId, status: "ACTIVE" });
  if (!membership || !canBeAssigned(membership.role)) throw ApiError.badRequest("Tasks can only be assigned to active members who are not viewers");
  const access = await resolveProjectAccess({ userId: assigneeId, organizationId, projectId });
  if (!access) throw ApiError.badRequest("That person does not have access to this project. Add them to the project first.");
}

/** Attach assignee/reporter summaries and subtask/comment/attachment counts using batched queries. */
export async function serializeTasks(tasks, organizationId) {
  if (!tasks.length) return [];
  const ids = tasks.map((t) => t._id);
  const userIds = [...new Set(tasks.flatMap((t) => [t.assigneeId, t.reporterId]).filter(Boolean).map(String))];
  const [users, subs, comments, files] = await Promise.all([
    User.find({ _id: { $in: userIds } }).select("name avatarColor"),
    Task.aggregate([{ $match: { organizationId, parentTaskId: { $in: ids } } }, { $group: { _id: "$parentTaskId", total: { $sum: 1 }, done: { $sum: { $cond: [{ $eq: ["$status", "DONE"] }, 1, 0] } } } }]),
    Comment.aggregate([{ $match: { organizationId, taskId: { $in: ids } } }, { $group: { _id: "$taskId", n: { $sum: 1 } } }]),
    Attachment.aggregate([{ $match: { organizationId, taskId: { $in: ids }, status: "READY" } }, { $group: { _id: "$taskId", n: { $sum: 1 } } }]),
  ]);
  const um = new Map(users.map((u) => [String(u._id), u]));
  const sm = new Map(subs.map((s) => [String(s._id), s]));
  const cm = new Map(comments.map((c) => [String(c._id), c.n]));
  const fm = new Map(files.map((f) => [String(f._id), f.n]));
  return tasks.map((t) => {
    const s = sm.get(String(t._id));
    return { ...t.toJSON(), assignee: person(um.get(String(t.assigneeId))), reporter: person(um.get(String(t.reporterId))), subtaskCount: s?.total || 0, subtaskDone: s?.done || 0, commentCount: cm.get(String(t._id)) || 0, attachmentCount: fm.get(String(t._id)) || 0 };
  });
}

export async function createTask(ctx, project, body) {
  const { organizationId } = ctx;
  if (body.parentTaskId) {
    const parent = await Task.findOne({ _id: body.parentTaskId, organizationId, projectId: project._id, parentTaskId: null });
    if (!parent) throw ApiError.badRequest("Subtasks must belong to a top-level task in the same project");
  }
  await assertAssignable(organizationId, project._id, body.assigneeId);
  const status = body.status || "TODO";
  const task = await withTransaction(async (session) => {
    // Atomic per-project counter gives stable keys like WEB-12 even under concurrent creates.
    const counter = await Project.findOneAndUpdate({ _id: project._id, organizationId }, { $inc: { taskSeq: 1 } }, { session, returnDocument: "after" });
    const last = await Task.findOne({ organizationId, projectId: project._id, status, parentTaskId: body.parentTaskId || null }).sort({ position: -1 }).select("position").session(session);
    const [created] = await Task.create([{
      ...body, status, organizationId, projectId: project._id, parentTaskId: body.parentTaskId || null,
      number: counter.taskSeq, key: `${project.key}-${counter.taskSeq}`, reporterId: ctx.actorId,
      position: (last?.position ?? 0) + 1000, completedAt: status === "DONE" ? new Date() : undefined,
    }], { session });
    await recordAudit(ctx, { action: "task.created", entityType: "Task", entityId: created._id, summary: `Created ${created.key}: ${created.title}`, metadata: { projectId: String(project._id) } }, session);
    await queueEvent(ctx, "task.created", { taskId: String(created._id), projectId: String(project._id) }, session);
    return created;
  });
  nudgeOutbox();
  return task;
}

const TRACKED = ["title", "description", "status", "priority", "assigneeId", "dueAt", "labels", "position"];
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export async function updateTask(ctx, role, task, projectAccess, patch) {
  if (!canEditTask(role, task, ctx.actorId)) throw ApiError.forbidden("You can only edit tasks you reported or are assigned to");
  if (role === "VIEWER" || projectAccess === "VIEWER" && !isManagerOrAbove(role)) throw ApiError.forbidden("You have view-only access to this project");

  const { version, ...fields } = patch;
  if (version !== undefined && version !== task.version) {
    throw ApiError.conflict("Someone else changed this task while you were editing. Reload to see the latest version.", "STALE_VERSION", { currentVersion: task.version });
  }
  if (fields.dueAt !== undefined) fields.dueAt = fields.dueAt ? new Date(fields.dueAt) : null;
  if (fields.assigneeId !== undefined && !same(String(fields.assigneeId || ""), String(task.assigneeId || ""))) {
    await assertAssignable(ctx.organizationId, task.projectId, fields.assigneeId);
  }

  const changes = TRACKED.filter((k) => fields[k] !== undefined && !same(fields[k] instanceof Date ? fields[k].toISOString() : String(fields[k] ?? ""), task[k] instanceof Date ? task[k].toISOString() : String(task[k] ?? "")) && !(Array.isArray(fields[k]) && same(fields[k], task[k])));
  if (!changes.length) return task;

  const set = {};
  for (const k of changes) set[k] = fields[k];
  if (changes.includes("status")) set.completedAt = fields.status === "DONE" ? new Date() : null;
  if (changes.includes("dueAt")) set.reminderSentAt = null;
  const previous = { status: task.status, assigneeId: task.assigneeId ? String(task.assigneeId) : null, title: task.title };

  const updated = await withTransaction(async (session) => {
    // The version guard makes concurrent edits fail loudly instead of silently overwriting each other.
    const doc = await Task.findOneAndUpdate({ _id: task._id, organizationId: ctx.organizationId, version: task.version }, { $set: set, $inc: { version: 1 } }, { session, returnDocument: "after" });
    if (!doc) throw ApiError.conflict("Someone else changed this task while you were editing. Reload to see the latest version.", "STALE_VERSION");
    const meaningful = changes.filter((c) => c !== "position");
    if (changes.includes("status")) await recordAudit(ctx, { action: "task.status_changed", entityType: "Task", entityId: task._id, summary: `Moved ${task.key} from ${previous.status} to ${doc.status}`, metadata: { from: previous.status, to: doc.status } }, session);
    if (changes.includes("assigneeId")) await recordAudit(ctx, { action: "task.assigned", entityType: "Task", entityId: task._id, summary: doc.assigneeId ? `Assigned ${task.key}` : `Unassigned ${task.key}`, metadata: { from: previous.assigneeId, to: doc.assigneeId ? String(doc.assigneeId) : null } }, session);
    if (meaningful.some((c) => !["status", "assigneeId"].includes(c))) await recordAudit(ctx, { action: "task.updated", entityType: "Task", entityId: task._id, summary: `Edited ${task.key} (${meaningful.filter((c) => !["status", "assigneeId"].includes(c)).join(", ")})`, metadata: { fields: meaningful } }, session);
    await queueEvent(ctx, "task.updated", { taskId: String(task._id), projectId: String(task.projectId), changes, previous }, session);
    return doc;
  });
  nudgeOutbox();
  return updated;
}

export async function deleteTask(ctx, task) {
  const subIds = (await Task.find({ organizationId: ctx.organizationId, parentTaskId: task._id }).select("_id")).map((t) => t._id);
  const allIds = [task._id, ...subIds];
  const files = await Attachment.find({ organizationId: ctx.organizationId, taskId: { $in: allIds } }).select("storageKey");
  await withTransaction(async (session) => {
    await Comment.deleteMany({ organizationId: ctx.organizationId, taskId: { $in: allIds } }, { session });
    await Attachment.deleteMany({ organizationId: ctx.organizationId, taskId: { $in: allIds } }, { session });
    await Task.deleteMany({ organizationId: ctx.organizationId, _id: { $in: allIds } }, { session });
    await recordAudit(ctx, { action: "task.deleted", entityType: "Task", entityId: task._id, summary: `Deleted ${task.key}: ${task.title}`, metadata: { subtasks: subIds.length } }, session);
    await queueEvent(ctx, "task.deleted", { taskId: String(task._id), projectId: String(task.projectId) }, session);
  });
  await Promise.all(files.map((f) => storage.remove(f.storageKey).catch(() => {})));
  nudgeOutbox();
}

const SORTS = { position: "position", dueAt: "dueAt", priority: "priority", createdAt: "createdAt", updatedAt: "updatedAt" };

export async function listProjectTasks(organizationId, project, userId, query) {
  const pg = parsePagination(query, { defaultLimit: 200, maxLimit: 500 });
  const filter = { organizationId, projectId: project._id, archivedAt: null };
  if (query.includeSubtasks !== "true") filter.parentTaskId = null;
  if (query.parentTaskId) filter.parentTaskId = query.parentTaskId;
  if (query.status) filter.status = { $in: String(query.status).split(",") };
  if (query.priority) filter.priority = { $in: String(query.priority).split(",") };
  if (query.assigneeId === "me") filter.assigneeId = userId;
  else if (query.assigneeId === "unassigned") filter.assigneeId = null;
  else if (query.assigneeId) filter.assigneeId = query.assigneeId;
  if (query.label) filter.labels = query.label;
  if (query.overdue === "true") { filter.dueAt = { $lt: new Date() }; filter.status = { $ne: "DONE" }; }
  if (query.q) { const rx = new RegExp(escapeRegex(query.q), "i"); filter.$or = [{ title: rx }, { key: rx }]; }
  const sortBy = SORTS[query.sortBy] || "position";
  const order = query.order === "desc" ? -1 : 1;
  const [items, total] = await Promise.all([
    Task.find(filter).sort({ [sortBy]: order, _id: 1 }).skip(pg.skip).limit(pg.limit),
    Task.countDocuments(filter),
  ]);
  return { data: await serializeTasks(items, organizationId), meta: pageMeta(pg, total) };
}

export async function listMyTasks({ organizationId, userId, role }, query) {
  const ids = await accessibleProjectIds(organizationId, userId, role);
  const filter = { organizationId, assigneeId: userId, projectId: { $in: ids }, archivedAt: null };
  if (query.includeDone !== "true") filter.status = { $ne: "DONE" };
  const items = await Task.find(filter).limit(300);
  items.sort((a, b) => (a.dueAt && b.dueAt ? a.dueAt - b.dueAt : a.dueAt ? -1 : b.dueAt ? 1 : b.updatedAt - a.updatedAt));
  const projects = new Map((await Project.find({ _id: { $in: [...new Set(items.map((t) => String(t.projectId)))] } }).select("name key color")).map((p) => [String(p._id), p]));
  const data = await serializeTasks(items, organizationId);
  return data.map((t) => ({ ...t, project: projects.get(String(t.projectId)) ? { id: String(t.projectId), name: projects.get(String(t.projectId)).name, key: projects.get(String(t.projectId)).key, color: projects.get(String(t.projectId)).color } : null }));
}

export async function getTaskDetail(organizationId, task, project) {
  const [serialized] = await serializeTasks([task], organizationId);
  const subs = await Task.find({ organizationId, parentTaskId: task._id }).sort({ position: 1, createdAt: 1 });
  const parent = task.parentTaskId ? await Task.findOne({ _id: task.parentTaskId, organizationId }).select("key title") : null;
  return { ...serialized, subtasks: await serializeTasks(subs, organizationId), parent: parent ? { id: String(parent._id), key: parent.key, title: parent.title } : null, project: { id: String(project._id), name: project.name, key: project.key, color: project.color, status: project.status } };
}

export async function taskActivity(organizationId, taskId) {
  const logs = await AuditLog.find({ organizationId, entityType: "Task", entityId: String(taskId) }).sort({ createdAt: -1 }).limit(50);
  const users = new Map((await User.find({ _id: { $in: logs.map((l) => l.actorId).filter(Boolean) } }).select("name avatarColor")).map((u) => [String(u._id), u]));
  return logs.map((l) => ({ ...l.toJSON(), actor: person(users.get(String(l.actorId))) }));
}
