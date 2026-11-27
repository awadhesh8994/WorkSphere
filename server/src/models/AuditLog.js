import mongoose from "mongoose";
import { applyJson } from "./_plugins.js";
const { Schema } = mongoose;

/** Append-only: the application never updates or deletes these documents. */
const auditLogSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  actorId: { type: Schema.Types.ObjectId, ref: "User" },
  action: { type: String, required: true },
  entityType: { type: String, required: true },
  entityId: { type: String },
  summary: { type: String, default: "" },
  metadata: { type: Schema.Types.Mixed, default: {} },
  requestId: String,
}, { timestamps: { createdAt: true, updatedAt: false } });
auditLogSchema.index({ organizationId: 1, createdAt: -1 });
auditLogSchema.index({ organizationId: 1, actorId: 1, createdAt: -1 });
auditLogSchema.index({ organizationId: 1, entityType: 1, entityId: 1, createdAt: -1 });
applyJson(auditLogSchema);
export const AuditLog = mongoose.model("AuditLog", auditLogSchema);
