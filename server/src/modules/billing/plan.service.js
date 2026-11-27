import { Membership, Project, Attachment, Subscription } from "../../models/index.js";
import { getPlan, withinLimit } from "../../config/plans.js";
import { PAST_DUE_GRACE_DAYS } from "../../config/constants.js";
import { ApiError } from "../../utils/ApiError.js";

/** Which plan's limits apply right now, given subscription state and grace periods. */
export function effectivePlanCode(sub, now = Date.now()) {
  if (!sub || sub.planCode === "free") return "free";
  if (sub.status === "ACTIVE" || sub.status === "TRIALING") return sub.planCode;
  if (sub.status === "CANCELED") return sub.currentPeriodEnd && sub.currentPeriodEnd.getTime() > now ? sub.planCode : "free";
  if (sub.status === "PAST_DUE") {
    const since = sub.pastDueSince?.getTime() ?? now;
    return now - since < PAST_DUE_GRACE_DAYS * 86_400_000 ? sub.planCode : "free";
  }
  return "free";
}

export async function getUsage(organizationId) {
  const [members, projects, storage] = await Promise.all([
    Membership.countDocuments({ organizationId, status: "ACTIVE" }),
    Project.countDocuments({ organizationId, archivedAt: null }),
    Attachment.aggregate([{ $match: { organizationId } }, { $group: { _id: null, bytes: { $sum: { $cond: [{ $eq: ["$status", "READY"] }, "$sizeBytes", "$declaredSize"] } } } }]),
  ]);
  return { members, projects, storageMb: Math.round(((storage[0]?.bytes || 0) / 1024 / 1024) * 100) / 100 };
}

export async function getEffectivePlan(organizationId) {
  const sub = await Subscription.findOne({ organizationId });
  return { plan: getPlan(effectivePlanCode(sub)), subscription: sub };
}

/** Throw 402 when adding `extra` more of a resource would exceed the plan. Over-limit orgs keep existing data but cannot add more. */
export async function assertWithinLimit(organizationId, resource, extra = 1) {
  const { plan } = await getEffectivePlan(organizationId);
  const usage = await getUsage(organizationId);
  const limit = plan.limits[resource];
  const used = usage[resource];
  const labels = { members: "members", projects: "active projects", storageMb: "MB of storage" };
  const fits = resource === "storageMb" ? limit === -1 || used + extra <= limit : withinLimit(limit, used + extra - 1);
  if (!fits) {
    throw ApiError.limit(`Your ${plan.name} plan allows ${limit} ${labels[resource]}. Upgrade your plan to add more.`, { resource, limit, used, plan: plan.code });
  }
}
