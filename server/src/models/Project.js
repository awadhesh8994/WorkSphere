import mongoose from "mongoose";
import { PROJECT_STATUS, PROJECT_VISIBILITY } from "../config/constants.js";
import { applyJson } from "./_plugins.js";
const { Schema } = mongoose;

const projectSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  workspaceId: { type: Schema.Types.ObjectId, ref: "Workspace", required: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  key: { type: String, required: true, uppercase: true, trim: true, match: /^[A-Z][A-Z0-9]{1,5}$/ },
  description: { type: String, default: "", maxlength: 1000 },
  status: { type: String, enum: PROJECT_STATUS, default: "ACTIVE" },
  visibility: { type: String, enum: PROJECT_VISIBILITY, default: "ORGANIZATION" },
  color: { type: String, default: "#0f7b8a" },
  dueDate: Date,
  taskSeq: { type: Number, default: 0 },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  archivedAt: Date,
}, { timestamps: true });
projectSchema.index({ organizationId: 1, key: 1 }, { unique: true });
projectSchema.index({ organizationId: 1, workspaceId: 1, status: 1, createdAt: -1 });
applyJson(projectSchema, ["taskSeq"]);
export const Project = mongoose.model("Project", projectSchema);
