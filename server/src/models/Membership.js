import mongoose from "mongoose";
import { ROLES, MEMBERSHIP_STATUS } from "../config/constants.js";
import { applyJson } from "./_plugins.js";
const { Schema } = mongoose;

const membershipSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  role: { type: String, enum: ROLES, required: true },
  status: { type: String, enum: MEMBERSHIP_STATUS, default: "ACTIVE" },
  jobTitle: { type: String, default: "", maxlength: 80 },
}, { timestamps: true });
membershipSchema.index({ organizationId: 1, userId: 1 }, { unique: true });
membershipSchema.index({ userId: 1, status: 1 });
applyJson(membershipSchema);
export const Membership = mongoose.model("Membership", membershipSchema);
