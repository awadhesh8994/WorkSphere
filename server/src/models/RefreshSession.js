import mongoose from "mongoose";
import { applyJson } from "./_plugins.js";
const { Schema } = mongoose;

const refreshSessionSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  familyId: { type: String, required: true },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
  revokedAt: Date,
  replacedByHash: String,
  userAgent: { type: String, default: "" },
  ip: { type: String, default: "" },
  lastUsedAt: Date,
}, { timestamps: true });
refreshSessionSchema.index({ userId: 1, revokedAt: 1 });
refreshSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 7 });
applyJson(refreshSessionSchema, ["tokenHash", "replacedByHash", "familyId"]);
export const RefreshSession = mongoose.model("RefreshSession", refreshSessionSchema);
