import crypto from "node:crypto";
import { Subscription, PaymentEvent, Organization } from "../../models/index.js";
import { withTransaction } from "../../config/database.js";
import { ApiError } from "../../utils/ApiError.js";
import { hmac, safeEqual, randomToken } from "../../utils/crypto.js";
import { env } from "../../config/env.js";
import { PLANS, PLAN_LIST, getPlan } from "../../config/plans.js";
import { recordAudit } from "../audit/audit.service.js";
import { queueEvent, nudgeOutbox } from "../notifications/outbox.service.js";
import { effectivePlanCode, getUsage } from "./plan.service.js";
import { PAST_DUE_GRACE_DAYS } from "../../config/constants.js";

const PERIOD_MS = 30 * 86_400_000;
const TOLERANCE_MS = 5 * 60_000;

export async function getBilling(organizationId) {
  const sub = (await Subscription.findOne({ organizationId })) || (await Subscription.create({ organizationId }));
  const code = effectivePlanCode(sub);
  const usage = await getUsage(organizationId);
  const plan = getPlan(code);
  const graceEndsAt = sub.status === "PAST_DUE" && sub.pastDueSince ? new Date(sub.pastDueSince.getTime() + PAST_DUE_GRACE_DAYS * 86_400_000) : null;
  return {
    plan, subscription: sub.toJSON(), effectivePlanCode: code, usage, graceEndsAt,
    overLimit: ["members", "projects", "storageMb"].filter((k) => plan.limits[k] !== -1 && usage[k] > plan.limits[k]),
    plans: PLAN_LIST,
  };
}

export async function listInvoices(organizationId) {
  const rows = await PaymentEvent.find({ organizationId, eventType: { $in: ["checkout.session.completed", "invoice.paid"] } }).sort({ createdAt: -1 }).limit(50);
  return rows.map((r) => r.toJSON());
}

/** Owner picks a plan. We open a (simulated) hosted checkout session; nothing is paid until a signed webhook arrives. */
export async function createCheckout(ctx, org, planCode) {
  const plan = PLANS[planCode];
  if (!plan || plan.code === "free") throw ApiError.badRequest("Choose Pro or Business. To go back to Free, cancel your subscription.");
  const sub = await Subscription.findOne({ organizationId: ctx.organizationId });
  if (effectivePlanCode(sub) === plan.code && sub.status === "ACTIVE" && !sub.cancelAtPeriodEnd) throw ApiError.conflict("You are already on this plan", "SAME_PLAN");
  const sessionId = `cs_sim_${randomToken(12)}`;
  sub.checkoutSessionId = sessionId;
  sub.pendingPlanCode = plan.code;
  await sub.save();
  await recordAudit(ctx, { action: "billing.checkout_started", entityType: "Subscription", entityId: sub._id, summary: `Started checkout for ${plan.name}`, metadata: { planCode: plan.code } });
  return { sessionId, planCode: plan.code, amount: plan.priceMonthly, currency: plan.currency, checkoutUrl: `/app/${org.slug}/billing/checkout/${sessionId}` };
}

export async function getCheckoutSession(organizationId, sessionId) {
  const sub = await Subscription.findOne({ organizationId, checkoutSessionId: sessionId });
  if (!sub) throw ApiError.notFound("This checkout session has expired or does not exist");
  const plan = PLANS[sub.pendingPlanCode];
  return { sessionId, plan, amount: plan.priceMonthly, currency: plan.currency };
}

// ---------- Simulated payment provider ----------
const sign = (timestamp, rawBody) => `t=${timestamp},v1=${hmac(env.BILLING_WEBHOOK_SECRET, `${timestamp}.${rawBody}`)}`;

/** Stands in for the provider: builds a signed event and delivers it through the exact same code path as a real webhook. */
export async function simulateProvider(ctx, { type, sessionId }) {
  if (env.isProd) throw ApiError.forbidden("The payment simulator is disabled in production");
  const sub = await Subscription.findOne({ organizationId: ctx.organizationId });
  const plan = PLANS[sub.pendingPlanCode || sub.planCode];
  const event = {
    id: `evt_sim_${crypto.randomUUID()}`, type,
    data: { organizationId: String(ctx.organizationId), sessionId: sessionId || sub.checkoutSessionId, planCode: plan?.code, amount: plan?.priceMonthly ?? 0, currency: "INR" },
  };
  const raw = JSON.stringify(event);
  return processWebhook({ provider: "simulated", rawBody: raw, signatureHeader: sign(Date.now(), raw) });
}

/**
 * Webhook processing. Order matters:
 *  1) verify the signature over the RAW body (constant-time) and reject stale timestamps (replay),
 *  2) insert the provider event id (unique) so duplicates are processed exactly once,
 *  3) apply the state change in the same transaction.
 */
export async function processWebhook({ provider, rawBody, signatureHeader }) {
  if (provider !== "simulated") throw ApiError.badRequest("Unknown payment provider");
  const parts = Object.fromEntries(String(signatureHeader || "").split(",").map((p) => p.split("=")));
  const t = Number(parts.t);
  if (!parts.v1 || !t || Math.abs(Date.now() - t) > TOLERANCE_MS) throw new ApiError(400, "WEBHOOK_SIGNATURE_INVALID", "Invalid webhook signature");
  const expected = hmac(env.BILLING_WEBHOOK_SECRET, `${t}.${rawBody}`);
  if (!safeEqual(expected, parts.v1)) throw new ApiError(400, "WEBHOOK_SIGNATURE_INVALID", "Invalid webhook signature");

  const event = JSON.parse(rawBody);
  const organizationId = event.data?.organizationId;
  const org = organizationId && (await Organization.findById(organizationId).select("_id"));
  if (!org) return { received: true, ignored: "unknown organization" };
  const ctx = { organizationId: org._id, actorId: undefined };

  try {
    return await withTransaction(async (session) => {
      const invoiceNumber = `INV-${new Date().toISOString().slice(0, 7).replace("-", "")}-${randomToken(3).toUpperCase().replace(/[-_]/g, "X")}`;
      await PaymentEvent.create([{ organizationId: org._id, provider, providerEventId: event.id, eventType: event.type, amount: event.data.amount, currency: event.data.currency, planCode: event.data.planCode, invoiceNumber, processedAt: new Date() }], { session });
      const sub = await Subscription.findOne({ organizationId: org._id }).session(session);

      if (event.type === "checkout.session.completed") {
        if (!sub.checkoutSessionId || sub.checkoutSessionId !== event.data.sessionId) return { received: true, ignored: "stale checkout session" };
        sub.planCode = sub.pendingPlanCode; sub.status = "ACTIVE"; sub.cancelAtPeriodEnd = false; sub.pastDueSince = undefined;
        sub.currentPeriodEnd = new Date(Date.now() + PERIOD_MS);
        sub.providerCustomerId ||= `cus_sim_${randomToken(6)}`; sub.providerSubscriptionId = `sub_sim_${randomToken(6)}`;
        sub.pendingPlanCode = undefined; sub.checkoutSessionId = undefined;
        await sub.save({ session });
        await recordAudit(ctx, { action: "billing.plan_changed", entityType: "Subscription", entityId: sub._id, summary: `Plan changed to ${getPlan(sub.planCode).name}`, metadata: { planCode: sub.planCode, eventId: event.id } }, session);
        await queueEvent({ organizationId: org._id, actorId: "system" }, "billing.updated", { title: `Your plan is now ${getPlan(sub.planCode).name}`, body: "Payment received. New limits apply immediately." }, session);
      } else if (event.type === "invoice.payment_failed") {
        sub.status = "PAST_DUE"; sub.pastDueSince ||= new Date();
        await sub.save({ session });
        await recordAudit(ctx, { action: "billing.payment_failed", entityType: "Subscription", entityId: sub._id, summary: "A payment failed", metadata: { eventId: event.id } }, session);
        await queueEvent({ organizationId: org._id, actorId: "system" }, "billing.updated", { title: "A payment failed", body: `Your plan stays active for ${PAST_DUE_GRACE_DAYS} days. Update billing to avoid losing access to paid limits.` }, session);
      } else if (event.type === "invoice.paid") {
        sub.status = "ACTIVE"; sub.pastDueSince = undefined; sub.currentPeriodEnd = new Date(Date.now() + PERIOD_MS);
        await sub.save({ session });
        await recordAudit(ctx, { action: "billing.payment_recovered", entityType: "Subscription", entityId: sub._id, summary: "Payment received; subscription is active again", metadata: { eventId: event.id } }, session);
        await queueEvent({ organizationId: org._id, actorId: "system" }, "billing.updated", { title: "Payment received", body: "Your subscription is active again." }, session);
      }
      return { received: true };
    }).finally(nudgeOutbox);
  } catch (err) {
    if (err?.code === 11000 || err?.errorResponse?.code === 11000 || String(err?.message).includes("E11000")) return { received: true, duplicate: true };
    throw err;
  }
}

export async function cancelSubscription(ctx) {
  const sub = await Subscription.findOne({ organizationId: ctx.organizationId });
  if (sub.planCode === "free" || sub.status === "EXPIRED") throw ApiError.badRequest("You are already on the Free plan");
  sub.status = "CANCELED"; sub.cancelAtPeriodEnd = true;
  sub.currentPeriodEnd ||= new Date(Date.now() + PERIOD_MS);
  await sub.save();
  await recordAudit(ctx, { action: "billing.canceled", entityType: "Subscription", entityId: sub._id, summary: "Canceled subscription (active until period end)", metadata: { periodEnd: sub.currentPeriodEnd } });
  return sub;
}

export async function resumeSubscription(ctx) {
  const sub = await Subscription.findOne({ organizationId: ctx.organizationId });
  if (sub.status !== "CANCELED" || !sub.currentPeriodEnd || sub.currentPeriodEnd < new Date()) throw ApiError.badRequest("There is no canceled subscription to resume");
  sub.status = "ACTIVE"; sub.cancelAtPeriodEnd = false;
  await sub.save();
  await recordAudit(ctx, { action: "billing.resumed", entityType: "Subscription", entityId: sub._id, summary: "Resumed subscription" });
  return sub;
}
