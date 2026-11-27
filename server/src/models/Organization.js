import mongoose from "mongoose";
import { applyJson } from "./_plugins.js";
const { Schema } = mongoose;

const organizationSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  slug: { type: String, required: true, unique: true, lowercase: true },
  description: { type: String, default: "", maxlength: 300 },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  settings: {
    defaultTaskPriority: { type: String, default: "MEDIUM" },
    allowMemberProjectCreation: { type: Boolean, default: false },
  },
  deletedAt: Date,
}, { timestamps: true });
applyJson(organizationSchema);
export const Organization = mongoose.model("Organization", organizationSchema);
