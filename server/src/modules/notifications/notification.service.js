import { Notification, Organization, User } from "../../models/index.js";
import { emitToUser } from "../../realtime/socketServer.js";
import { enqueue } from "../../jobs/queues.js";
import { templates } from "../../jobs/email.js";
import { env } from "../../config/env.js";

const EMAIL_TYPES = new Set(["task.assigned", "comment.mentioned", "task.due_soon", "billing.updated"]);

/**
 * Create in-app notifications (idempotent per recipient + sourceKey), push them live,
 * and queue an email for the types that warrant one.
 */
export async function notifyUsers({ organizationId, recipientIds, type, title, body = "", path = "", actorId, payload = {}, sourceKey }) {
  const org = await Organization.findById(organizationId).select("slug");
  const link = org ? `/app/${org.slug}/${path}`.replace(/\/$/, "") : "";
  const unique = [...new Set(recipientIds.filter(Boolean).map(String))].filter((id) => id !== String(actorId || ""));
  const created = [];
  for (const recipientId of unique) {
    try {
      const doc = await Notification.create({ organizationId, recipientId, type, title, body, link, actorId, payload, sourceKey });
      created.push(doc);
      emitToUser(recipientId, "notification.created", doc.toJSON());
      if (EMAIL_TYPES.has(type)) {
        const user = await User.findById(recipientId).select("email preferences");
        if (user?.preferences?.emailNotifications) {
          const mail = templates.notification({ title, body, url: `${env.CLIENT_URL}${link}` });
          await enqueue("email", { to: user.email, ...mail }, { jobId: sourceKey ? `mail:${sourceKey}:${recipientId}` : undefined });
        }
      }
    } catch (err) {
      if (err?.code !== 11000) throw err; // duplicate = already delivered; safe to skip
    }
  }
  return created;
}
