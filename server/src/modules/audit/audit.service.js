import { AuditLog } from "../../models/index.js";

/** Append an audit event. Pass `session` to commit it atomically with the business change. */
export async function recordAudit(ctx, { action, entityType, entityId, summary = "", metadata = {} }, session) {
  const doc = {
    organizationId: ctx.organizationId,
    actorId: ctx.actorId,
    action, entityType,
    entityId: entityId ? String(entityId) : undefined,
    summary, metadata,
    requestId: ctx.requestId,
  };
  await AuditLog.create([doc], session ? { session } : undefined);
}

/** Build the audit/outbox context from an Express request. */
export const ctxFrom = (req) => ({ organizationId: req.tenant.organizationId, actorId: req.user.id, requestId: req.id });
