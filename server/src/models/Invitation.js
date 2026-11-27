import mongoose from "mongoose";
import { ROLES } from "../config/constants.js";
import { applyJson } from "./_plugins.js";
const { Schema } = mongoose;

const invitationSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  role: { type: String, enum: ROLES.filter((r) => r !== "OWNER"), required: true },
  tokenHash: { type: String, required: true, unique: true },
  invitedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  expiresAt: { type: Date, required: true },
  acceptedAt: Date,
  revokedAt: Date,
}, { timestamps: true });
invitationSchema.index({ organizationId: 1, email: 1 });
applyJson(invitationSchema, ["tokenHash"]);
export const Invitation = mongoose.model("Invitation", invitationSchema);
