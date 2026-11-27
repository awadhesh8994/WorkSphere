import mongoose from "mongoose";
const { Schema } = mongoose;

const userSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  emailVerifiedAt: Date,
  avatarColor: { type: String, default: "#0f7b8a" },
  lastLoginAt: Date,
  passwordResetTokenHash: { type: String, select: false },
  passwordResetExpiresAt: { type: Date, select: false },
  preferences: {
    emailNotifications: { type: Boolean, default: true },
  },
}, { timestamps: true });

userSchema.set("toJSON", {
  transform: (_doc, ret) => {
    ret.id = ret._id.toString();
    delete ret._id; delete ret.__v; delete ret.passwordHash;
    delete ret.passwordResetTokenHash; delete ret.passwordResetExpiresAt;
    return ret;
  },
});
export const User = mongoose.model("User", userSchema);
