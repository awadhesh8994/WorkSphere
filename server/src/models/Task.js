import mongoose from "mongoose";
import { TASK_STATUS, TASK_PRIORITY } from "../config/constants.js";
import { applyJson } from "./_plugins.js";
const { Schema } = mongoose;

const taskSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true },
  parentTaskId: { type: Schema.Types.ObjectId, ref: "Task", default: null },
  number: { type: Number, required: true },
  key: { type: String, required: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, default: "", maxlength: 10000 },
  status: { type: String, enum: TASK_STATUS, default: "TODO" },
  priority: { type: String, enum: TASK_PRIORITY, default: "MEDIUM" },
  assigneeId: { type: Schema.Types.ObjectId, ref: "User", default: null },
  reporterId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  dueAt: Date,
  labels: { type: [{ type: String, trim: true, maxlength: 24 }], default: [] },
  position: { type: Number, default: 0 },
  version: { type: Number, default: 1 },
  completedAt: Date,
  reminderSentAt: Date,
  archivedAt: Date,
}, { timestamps: true });
taskSchema.index({ organizationId: 1, projectId: 1, status: 1, priority: 1 });
taskSchema.index({ organizationId: 1, assigneeId: 1, dueAt: 1 });
taskSchema.index({ organizationId: 1, projectId: 1, number: 1 }, { unique: true });
taskSchema.index({ organizationId: 1, parentTaskId: 1 });
taskSchema.index({ title: "text", description: "text" });
applyJson(taskSchema);
export const Task = mongoose.model("Task", taskSchema);
