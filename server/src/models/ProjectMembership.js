import mongoose from "mongoose";
import { PROJECT_ACCESS } from "../config/constants.js";
import { applyJson } from "./_plugins.js";
const { Schema } = mongoose;

const projectMembershipSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true },
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  accessLevel: { type: String, enum: PROJECT_ACCESS, default: "MEMBER" },
}, { timestamps: true });
projectMembershipSchema.index({ projectId: 1, userId: 1 }, { unique: true });
projectMembershipSchema.index({ organizationId: 1, userId: 1 });
applyJson(projectMembershipSchema);
export const ProjectMembership = mongoose.model("ProjectMembership", projectMembershipSchema);
