import mongoose from "mongoose";
import { applyJson } from "./_plugins.js";
const { Schema } = mongoose;

const commentSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  taskId: { type: Schema.Types.ObjectId, ref: "Task", required: true },
  authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  body: { type: String, required: true, trim: true, maxlength: 4000 },
  mentions: [{ type: Schema.Types.ObjectId, ref: "User" }],
  editedAt: Date,
}, { timestamps: true });
commentSchema.index({ organizationId: 1, taskId: 1, createdAt: 1 });
applyJson(commentSchema);
export const Comment = mongoose.model("Comment", commentSchema);
