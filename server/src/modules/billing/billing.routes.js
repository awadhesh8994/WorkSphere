import express, { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ok, created } from "../../utils/response.js";
import { validate } from "../../middleware/validate.js";
import { authenticate } from "../../middleware/authenticate.js";
import { resolveTenant, requirePermission } from "../../middleware/tenant.js";
import { ctxFrom } from "../audit/audit.service.js";
import { PLAN_LIST } from "../../config/plans.js";
import * as svc from "./billing.service.js";

const router = Router();
const T = [authenticate, resolveTenant];
const base = "/organizations/:organizationId/billing";

router.get("/billing/plans", (_req, res) => ok(res, PLAN_LIST));
router.get(base, ...T, requirePermission("billing:read"), asyncHandler(async (req, res) => ok(res, await svc.getBilling(req.tenant.organizationId))));
router.get(`${base}/invoices`, ...T, requirePermission("billing:read"), asyncHandler(async (req, res) => ok(res, await svc.listInvoices(req.tenant.organizationId))));
router.post(`${base}/checkout`, ...T, requirePermission("billing:manage"), validate({ body: z.object({ planCode: z.enum(["pro", "business"]) }) }), asyncHandler(async (req, res) => {
  created(res, await svc.createCheckout(ctxFrom(req), req.tenant.organization, req.valid.body.planCode), "Checkout started");
}));
router.get(`${base}/checkout/:sessionId`, ...T, requirePermission("billing:manage"), asyncHandler(async (req, res) => ok(res, await svc.getCheckoutSession(req.tenant.organizationId, req.params.sessionId))));
router.post(`${base}/cancel`, ...T, requirePermission("billing:manage"), asyncHandler(async (req, res) => { await svc.cancelSubscription(ctxFrom(req)); ok(res, await svc.getBilling(req.tenant.organizationId), "Subscription canceled"); }));
router.post(`${base}/resume`, ...T, requirePermission("billing:manage"), asyncHandler(async (req, res) => { await svc.resumeSubscription(ctxFrom(req)); ok(res, await svc.getBilling(req.tenant.organizationId), "Subscription resumed"); }));

/** Development-only: plays the role of the payment provider by sending a correctly signed webhook to ourselves. */
router.post(`${base}/simulate`, ...T, requirePermission("billing:manage"),
  validate({ body: z.object({ type: z.enum(["checkout.session.completed", "invoice.payment_failed", "invoice.paid"]), sessionId: z.string().optional() }) }),
  asyncHandler(async (req, res) => {
    await svc.simulateProvider(ctxFrom(req), req.valid.body);
    ok(res, await svc.getBilling(req.tenant.organizationId), "Provider event processed");
  }));

/** Real webhook entry point. Needs the RAW body for signature verification, so it mounts before the JSON parser. */
export const webhookRouter = Router();
webhookRouter.post("/:provider", express.raw({ type: "*/*", limit: "256kb" }), asyncHandler(async (req, res) => {
  const result = await svc.processWebhook({ provider: req.params.provider, rawBody: req.body.toString("utf8"), signatureHeader: req.get("x-webhook-signature") });
  res.status(200).json({ success: true, data: result });
}));

export default router;
