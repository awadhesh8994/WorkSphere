import { Router } from "express";
import { devMailbox, smtpConfigured } from "../../jobs/email.js";
import { env } from "../../config/env.js";
import { ok } from "../../utils/response.js";

const router = Router();
/** Development helper: shows captured emails (invites, resets) when no SMTP server is configured. Never available in production. */
router.get("/mailbox", (_req, res) => {
  if (env.isProd || smtpConfigured) return res.status(404).json({ success: false, message: "Not found", error: { code: "NOT_FOUND" } });
  ok(res, devMailbox);
});
export default router;
