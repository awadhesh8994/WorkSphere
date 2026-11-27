import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ok, created } from "../../utils/response.js";
import { validate } from "../../middleware/validate.js";
import { authenticate } from "../../middleware/authenticate.js";
import { authLimiter, recoveryLimiter } from "../../middleware/security.js";
import * as svc from "./auth.service.js";
import * as v from "./auth.validation.js";

const router = Router();

router.post("/register", authLimiter, validate({ body: v.registerSchema }), asyncHandler(async (req, res) => {
  const user = await svc.register(req.valid.body, req, res);
  created(res, await svc.currentUserPayload(user), "Account created");
}));

router.post("/login", authLimiter, validate({ body: v.loginSchema }), asyncHandler(async (req, res) => {
  const user = await svc.login(req.valid.body, req, res);
  ok(res, await svc.currentUserPayload(user), "Signed in");
}));

router.post("/refresh", asyncHandler(async (req, res) => {
  const user = await svc.refresh(req, res);
  ok(res, await svc.currentUserPayload(user), "Session refreshed");
}));

router.post("/logout", asyncHandler(async (req, res) => {
  await svc.logout(req, res);
  ok(res, null, "Signed out");
}));

router.get("/me", authenticate, asyncHandler(async (req, res) => ok(res, await svc.currentUserPayload(req.user.doc))));

router.patch("/me", authenticate, validate({ body: v.profileSchema }), asyncHandler(async (req, res) => {
  const user = await svc.updateProfile(req.user.doc, req.valid.body);
  ok(res, await svc.currentUserPayload(user), "Profile updated");
}));

router.post("/change-password", authenticate, validate({ body: v.changePasswordSchema }), asyncHandler(async (req, res) => {
  await svc.changePassword(req.user.id, req.valid.body, req);
  ok(res, null, "Password changed. Other devices were signed out.");
}));

router.post("/forgot-password", recoveryLimiter, validate({ body: v.forgotSchema }), asyncHandler(async (req, res) => {
  await svc.forgotPassword(req.valid.body);
  ok(res, null, "If an account exists for that email, a reset link is on its way.");
}));

router.post("/reset-password", recoveryLimiter, validate({ body: v.resetSchema }), asyncHandler(async (req, res) => {
  await svc.resetPassword(req.valid.body);
  ok(res, null, "Password updated. You can sign in now.");
}));

router.get("/sessions", authenticate, asyncHandler(async (req, res) => ok(res, await svc.listSessions(req.user.id, req))));
router.delete("/sessions/:sessionId", authenticate, asyncHandler(async (req, res) => {
  await svc.revokeSession(req.user.id, req.params.sessionId);
  ok(res, null, "Session signed out");
}));

export default router;
