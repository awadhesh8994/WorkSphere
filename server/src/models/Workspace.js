import mongoose from "mongoose";
import { applyJson } from "./_plugins.js";
const { Schema } = mongoose;

const workspaceSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  slug: { type: String, required: true, lowercase: true },
  description: { type: String, default: "", maxlength: 300 },
  color: { type: String, default: "#0f7b8a" },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  archivedAt: Date,
}, { timestamps: true });
workspaceSchema.index({ organizationId: 1, slug: 1 }, { unique: true });
applyJson(workspaceSchema);
export const Workspace = mongoose.model("Workspace", workspaceSchema);
