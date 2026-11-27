import mongoose from "mongoose";
import { applyJson } from "./_plugins.js";
const { Schema } = mongoose;

const attachmentSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  taskId: { type: Schema.Types.ObjectId, ref: "Task", required: true },
  uploaderId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  originalName: { type: String, required: true, maxlength: 200 },
  storageKey: { type: String, required: true, unique: true },
  contentType: { type: String, required: true },
  sizeBytes: { type: Number, default: 0 },
  status: { type: String, enum: ["PENDING", "READY"], default: "PENDING" },
  declaredSize: { type: Number, required: true },
}, { timestamps: true });
attachmentSchema.index({ organizationId: 1, taskId: 1, createdAt: -1 });
applyJson(attachmentSchema, ["storageKey", "declaredSize"]);
export const Attachment = mongoose.model("Attachment", attachmentSchema);
