import rateLimit from "express-rate-limit";
import { ApiError } from "../utils/ApiError.js";
import { env } from "../config/env.js";

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF defence for cookie sessions: unsafe requests must carry a custom header
 * (forces a CORS preflight, which cross-site pages cannot pass) and, when the
 * browser sends an Origin, it must be our client. SameSite=Lax cookies add a third layer.
 */
export function csrfGuard(req, _res, next) {
  if (SAFE.has(req.method) || req.path.startsWith("/billing/webhooks/") || req.path.startsWith("/files/")) return next();
  if (req.get("x-requested-with") !== "WorkSphere") return next(ApiError.forbidden("Missing required request header"));
  const origin = req.get("origin");
  if (origin && origin !== env.CLIENT_URL && !env.isTest) return next(ApiError.forbidden("Request origin is not allowed"));
  next();
}

const limiterOptions = (windowMs, max, message) => ({
  windowMs, max, standardHeaders: true, legacyHeaders: false,
  skip: () => env.isTest,
  handler: (_req, res) => res.status(429).json({ success: false, message, error: { code: "RATE_LIMITED" } }),
});

export const apiLimiter = rateLimit(limiterOptions(60_000, 600, "Too many requests. Please slow down."));
export const authLimiter = rateLimit(limiterOptions(15 * 60_000, 20, "Too many attempts. Please try again in a few minutes."));
export const recoveryLimiter = rateLimit(limiterOptions(60 * 60_000, 8, "Too many recovery requests. Please try again later."));
