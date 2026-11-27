import mongoose from "mongoose";
import { applyJson } from "./_plugins.js";
const { Schema } = mongoose;

/** One row per provider webhook event. The unique providerEventId makes processing idempotent. */
const paymentEventSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization" },
  provider: { type: String, required: true },
  providerEventId: { type: String, required: true, unique: true },
  eventType: { type: String, required: true },
  amount: { type: Number, default: 0 },
  currency: { type: String, default: "INR" },
  planCode: String,
  invoiceNumber: String,
  processedAt: Date,
}, { timestamps: true });
paymentEventSchema.index({ organizationId: 1, createdAt: -1 });
applyJson(paymentEventSchema);
export const PaymentEvent = mongoose.model("PaymentEvent", paymentEventSchema);
