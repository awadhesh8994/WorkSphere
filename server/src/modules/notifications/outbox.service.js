import { OutboxEvent, Task, Project, User, Membership, Comment } from "../../models/index.js";
import { emitToProject } from "../../realtime/socketServer.js";
import { notifyUsers } from "./notification.service.js";
import { logger } from "../../utils/logger.js";

/** Write an outbox row. Call inside the same transaction as the business change. */
export async function queueEvent(ctx, eventType, payload, session) {
  await OutboxEvent.create([{ organizationId: ctx.organizationId, eventType, payload: { ...payload, actorId: String(ctx.actorId) } }], session ? { session } : undefined);
}

const label = (t) => t.replaceAll("_", " ").toLowerCase();

const handlers = {
  async "task.created"(ev) {
    const { taskId, projectId, actorId } = ev.payload;
    const task = await Task.findOne({ _id: taskId, organizationId: ev.organizationId });
    if (!task) return;
    emitToProject(projectId, "task.created", { task: task.toJSON(), actorId });
    if (task.assigneeId) await assignedNotice(ev, task, actorId);
  },
  async "task.updated"(ev) {
    const { taskId, projectId, actorId, changes = [], previous = {} } = ev.payload;
    const task = await Task.findOne({ _id: taskId, organizationId: ev.organizationId });
    if (!task) return;
    emitToProject(projectId, "task.updated", { task: task.toJSON(), actorId, changes });
    if (changes.includes("assigneeId") && task.assigneeId) {
      emitToProject(projectId, "task.assigned", { taskId, assigneeId: String(task.assigneeId) });
      await assignedNotice(ev, task, actorId);
    }
    if (changes.includes("status")) {
      const actor = await User.findById(actorId).select("name");
      await notifyUsers({
        organizationId: ev.organizationId, recipientIds: [task.assigneeId, task.reporterId], type: "task.status_changed", actorId,
        sourceKey: `evt:${ev._id}:status`, title: `${task.key} moved to ${label(task.status)}`,
        body: `${actor?.name || "Someone"} moved "${task.title}" from ${label(previous.status || "")} to ${label(task.status)}.`,
        path: `tasks/${task._id}`, payload: { taskId, projectId },
      });
    }
  },
  async "task.deleted"(ev) {
    emitToProject(ev.payload.projectId, "task.deleted", { taskId: ev.payload.taskId, actorId: ev.payload.actorId });
  },
  async "comment.created"(ev) {
    const { commentId, taskId, projectId, actorId } = ev.payload;
    const [comment, task, actor] = await Promise.all([
      Comment.findOne({ _id: commentId, organizationId: ev.organizationId }),
      Task.findOne({ _id: taskId, organizationId: ev.organizationId }),
      User.findById(actorId).select("name"),
    ]);
    if (!comment || !task) return;
    emitToProject(projectId, "comment.created", { comment: comment.toJSON(), taskId, actorId });
    const mentioned = comment.mentions.map(String);
    if (mentioned.length) {
      await notifyUsers({
        organizationId: ev.organizationId, recipientIds: mentioned, type: "comment.mentioned", actorId, sourceKey: `evt:${ev._id}:mention`,
        title: `${actor?.name || "Someone"} mentioned you on ${task.key}`, body: comment.body.slice(0, 140), path: `tasks/${task._id}`, payload: { taskId, projectId },
      });
    }
    const others = [task.assigneeId, task.reporterId].filter((id) => id && !mentioned.includes(String(id)));
    await notifyUsers({
      organizationId: ev.organizationId, recipientIds: others, type: "comment.created", actorId, sourceKey: `evt:${ev._id}:comment`,
      title: `New comment on ${task.key}`, body: `${actor?.name || "Someone"}: ${comment.body.slice(0, 140)}`, path: `tasks/${task._id}`, payload: { taskId, projectId },
    });
  },
  async "project.member_added"(ev) {
    const { projectId, userId, actorId } = ev.payload;
    const project = await Project.findOne({ _id: projectId, organizationId: ev.organizationId });
    if (!project) return;
    await notifyUsers({
      organizationId: ev.organizationId, recipientIds: [userId], type: "project.added", actorId, sourceKey: `evt:${ev._id}`,
      title: `You were added to ${project.name}`, body: "You can now see its tasks and board.", path: `projects/${project._id}`, payload: { projectId },
    });
  },
  async "billing.updated"(ev) {
    const admins = await Membership.find({ organizationId: ev.organizationId, role: { $in: ["OWNER", "ADMIN"] }, status: "ACTIVE" }).select("userId");
    await notifyUsers({
      organizationId: ev.organizationId, recipientIds: admins.map((m) => m.userId), type: "billing.updated", sourceKey: `evt:${ev._id}`,
      title: ev.payload.title, body: ev.payload.body || "", path: "billing", payload: {},
    });
  },
};

async function assignedNotice(ev, task, actorId) {
  const actor = await User.findById(actorId).select("name");
  await notifyUsers({
    organizationId: ev.organizationId, recipientIds: [task.assigneeId], type: "task.assigned", actorId,
    sourceKey: `evt:${ev._id}:assigned`, title: `${actor?.name || "Someone"} assigned you ${task.key}`,
    body: task.title, path: `tasks/${task._id}`, payload: { taskId: String(task._id), projectId: String(task.projectId) },
  });
}

const MAX_ATTEMPTS = 8;

/** Claim and process pending events. Claiming is atomic, so several API instances can run this safely. */
export async function processOutbox(limit = 25) {
  let processed = 0;
  for (let i = 0; i < limit; i += 1) {
    const now = new Date();
    const ev = await OutboxEvent.findOneAndUpdate(
      { publishedAt: null, $or: [{ lockedUntil: null }, { lockedUntil: { $lt: now } }] },
      { $set: { lockedUntil: new Date(now.getTime() + 30_000) }, $inc: { attempts: 1 } },
      { sort: { createdAt: 1 }, returnDocument: "after" },
    );
    if (!ev) break;
    try {
      await handlers[ev.eventType]?.(ev);
      ev.publishedAt = new Date(); ev.lockedUntil = null; await ev.save();
      processed += 1;
    } catch (err) {
      logger.warn("outbox handler failed", { eventType: ev.eventType, attempts: ev.attempts, error: err.message });
      ev.lastError = err.message;
      if (ev.attempts >= MAX_ATTEMPTS) ev.publishedAt = new Date(); // dead-letter: stop retrying, keep lastError for inspection
      ev.lockedUntil = new Date(Date.now() + 5_000 * ev.attempts);
      await ev.save();
    }
  }
  return processed;
}

let timer = null, running = false;
export async function pump() {
  if (running) return;
  running = true;
  try { await processOutbox(); } finally { running = false; }
}
export const nudgeOutbox = () => setImmediate(() => pump().catch(() => {}));
export function startOutboxDispatcher() {
  timer = setInterval(() => pump().catch(() => {}), 2000);
  timer.unref?.();
}
export const stopOutboxDispatcher = () => timer && clearInterval(timer);
