import { registerProcessor } from "../queues.js";
import { deliverEmail } from "../email.js";
import { Task, Notification, Project, Subscription, Attachment } from "../../models/index.js";
import { notifyUsers } from "../../modules/notifications/notification.service.js";
import { storage } from "../../storage/index.js";
import { PAST_DUE_GRACE_DAYS } from "../../config/constants.js";
import { logger } from "../../utils/logger.js";

/** email: idempotent by nature of the caller's jobId; payload holds no secrets beyond the link the recipient needs. */
registerProcessor("email", async ({ data }) => deliverEmail(data));

/** reminders: tasks due within 24h that have not been reminded yet. Safe to re-run (reminderSentAt + unique sourceKey). */
registerProcessor("reminders", async () => {
  const now = new Date();
  const soon = new Date(now.getTime() + 24 * 3600 * 1000);
  const tasks = await Task.find({ dueAt: { $gt: now, $lte: soon }, status: { $ne: "DONE" }, assigneeId: { $ne: null }, reminderSentAt: null, archivedAt: null }).limit(500);
  for (const task of tasks) {
    const claimed = await Task.updateOne({ _id: task._id, reminderSentAt: null }, { $set: { reminderSentAt: now } });
    if (!claimed.modifiedCount) continue;
    const project = await Project.findById(task.projectId).select("key name");
    await notifyUsers({
      organizationId: task.organizationId, recipientIds: [task.assigneeId], type: "task.due_soon", sourceKey: `due:${task._id}:${task.dueAt.getTime()}`,
      title: `${task.key} is due soon`, body: `"${task.title}" is due ${task.dueAt.toLocaleString("en-IN")}.`,
      path: `tasks/${task._id}`, payload: { taskId: String(task._id), projectId: String(task.projectId), project: project?.name },
    });
  }
  if (tasks.length) logger.info("due-date reminders processed", { count: tasks.length });
});

/** maintenance: expire lapsed subscriptions and drop abandoned uploads. Reconciles state against the clock. */
registerProcessor("maintenance", async () => {
  const now = new Date();
  const graceCutoff = new Date(now.getTime() - PAST_DUE_GRACE_DAYS * 86400 * 1000);
  await Subscription.updateMany({ status: "CANCELED", currentPeriodEnd: { $lte: now } }, { $set: { status: "EXPIRED", planCode: "free" } });
  await Subscription.updateMany({ status: "PAST_DUE", pastDueSince: { $lte: graceCutoff } }, { $set: { status: "UNPAID", planCode: "free" } });
  const stale = await Attachment.find({ status: "PENDING", createdAt: { $lt: new Date(now.getTime() - 3600 * 1000) } }).limit(200);
  for (const a of stale) { await storage.remove(a.storageKey).catch(() => {}); await a.deleteOne(); }
  // Opportunistic cleanup of old read notifications (90 days).
  await Notification.deleteMany({ readAt: { $lt: new Date(now.getTime() - 90 * 86400 * 1000) } });
});

export const RECURRING = [
  { name: "reminders", everyMs: 15 * 60 * 1000 },
  { name: "maintenance", everyMs: 60 * 60 * 1000 },
];
