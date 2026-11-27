import mongoose from "mongoose";
import { NOTIFICATION_TYPES } from "../config/constants.js";
import { applyJson } from "./_plugins.js";
const { Schema } = mongoose;

const notificationSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  recipientId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  type: { type: String, enum: NOTIFICATION_TYPES, required: true },
  title: { type: String, required: true },
  body: { type: String, default: "" },
  link: { type: String, default: "" },
  actorId: { type: Schema.Types.ObjectId, ref: "User" },
  payload: { type: Schema.Types.Mixed, default: {} },
  sourceKey: { type: String },
  readAt: Date,
}, { timestamps: true });
notificationSchema.index({ recipientId: 1, readAt: 1, createdAt: -1 });
// Idempotency: the same source event never notifies the same person twice.
notificationSchema.index({ recipientId: 1, sourceKey: 1 }, { unique: true, partialFilterExpression: { sourceKey: { $type: "string" } } });
applyJson(notificationSchema, ["sourceKey"]);
export const Notification = mongoose.model("Notification", notificationSchema);
