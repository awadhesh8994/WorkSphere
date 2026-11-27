import mongoose from "mongoose";
import { SUBSCRIPTION_STATUS } from "../config/constants.js";
import { applyJson } from "./_plugins.js";
const { Schema } = mongoose;

const subscriptionSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, unique: true },
  provider: { type: String, default: "simulated" },
  providerCustomerId: String,
  providerSubscriptionId: String,
  planCode: { type: String, default: "free" },
  status: { type: String, enum: SUBSCRIPTION_STATUS, default: "ACTIVE" },
  currentPeriodEnd: Date,
  cancelAtPeriodEnd: { type: Boolean, default: false },
  pastDueSince: Date,
  pendingPlanCode: String,
  checkoutSessionId: String,
}, { timestamps: true });
applyJson(subscriptionSchema);
export const Subscription = mongoose.model("Subscription", subscriptionSchema);
