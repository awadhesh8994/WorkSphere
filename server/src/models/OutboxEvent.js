import mongoose from "mongoose";
const { Schema } = mongoose;

/** Transactional outbox: written in the same transaction as the business change. */
const outboxEventSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  eventType: { type: String, required: true },
  payload: { type: Schema.Types.Mixed, default: {} },
  publishedAt: Date,
  lockedUntil: Date,
  attempts: { type: Number, default: 0 },
  lastError: String,
}, { timestamps: true });
outboxEventSchema.index({ publishedAt: 1, lockedUntil: 1, createdAt: 1 });
export const OutboxEvent = mongoose.model("OutboxEvent", outboxEventSchema);
