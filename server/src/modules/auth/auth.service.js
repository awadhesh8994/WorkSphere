import argon2 from "argon2";
import { User, RefreshSession, Membership } from "../../models/index.js";
import { ApiError } from "../../utils/ApiError.js";
import { randomToken, sha256 } from "../../utils/crypto.js";
import { env } from "../../config/env.js";
import { ACCESS_COOKIE, REFRESH_COOKIE, signAccessToken } from "../../middleware/authenticate.js";
import { enqueue } from "../../jobs/queues.js";
import { templates } from "../../jobs/email.js";

const HASH_OPTIONS = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };
const COLORS = ["#0f7b8a", "#3b6fd8", "#7a5af8", "#c2410c", "#0e9f6e", "#b5179e", "#a16207", "#be123c"];
const DUMMY_HASH_PROMISE = argon2.hash("not-a-real-password", HASH_OPTIONS);
const REFRESH_RACE_WINDOW_MS = 10_000;

export const hashPassword = (pw) => argon2.hash(pw, HASH_OPTIONS);

function cookieBase() {
  return { httpOnly: true, sameSite: "lax", secure: env.isProd };
}

export function setSessionCookies(res, userId, refreshToken) {
  res.cookie(ACCESS_COOKIE, signAccessToken(userId), { ...cookieBase(), path: "/", maxAge: env.ACCESS_TOKEN_TTL_MIN * 60_000 });
  res.cookie(REFRESH_COOKIE, refreshToken, { ...cookieBase(), path: "/api/v1/auth", maxAge: env.REFRESH_TOKEN_TTL_DAYS * 86_400_000 });
}
export function clearSessionCookies(res) {
  res.clearCookie(ACCESS_COOKIE, { ...cookieBase(), path: "/" });
  res.clearCookie(REFRESH_COOKIE, { ...cookieBase(), path: "/api/v1/auth" });
}

async function startSession(user, req, res, familyId = randomToken(12)) {
  const refreshToken = randomToken(48);
  await RefreshSession.create({
    userId: user._id, familyId, tokenHash: sha256(refreshToken),
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000),
    userAgent: (req.get("user-agent") || "").slice(0, 200), ip: req.ip, lastUsedAt: new Date(),
  });
  setSessionCookies(res, user._id, refreshToken);
}

export async function register({ name, email, password }, req, res) {
  if (await User.exists({ email })) throw ApiError.conflict("An account with this email already exists. Try signing in instead.", "EMAIL_TAKEN");
  const user = await User.create({
    name, email, passwordHash: await hashPassword(password),
    avatarColor: COLORS[Math.floor(Math.random() * COLORS.length)], lastLoginAt: new Date(),
  });
  await startSession(user, req, res);
  return user;
}

export async function login({ email, password }, req, res) {
  const user = await User.findOne({ email }).select("+passwordHash");
  // Always run a verify so response time does not reveal whether the account exists.
  const valid = await argon2.verify(user ? user.passwordHash : await DUMMY_HASH_PROMISE, password).catch(() => false);
  if (!user || !valid) throw new ApiError(401, "INVALID_CREDENTIALS", "Email or password is incorrect");
  user.lastLoginAt = new Date();
  await user.save();
  await startSession(user, req, res);
  return user;
}

export async function refresh(req, res) {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (!token) throw ApiError.unauthorized();
  const session = await RefreshSession.findOne({ tokenHash: sha256(token) });
  if (!session) { clearSessionCookies(res); throw ApiError.unauthorized(); }

  if (session.revokedAt) {
    // A rotated token coming back soon after is almost always two tabs racing; the new cookie is already set.
    if (session.replacedByHash && Date.now() - session.revokedAt.getTime() < REFRESH_RACE_WINDOW_MS) {
      throw new ApiError(401, "REFRESH_RACE", "Session was just refreshed. Retry the request.");
    }
    // Otherwise treat it as token theft: revoke the entire family.
    await RefreshSession.updateMany({ familyId: session.familyId, revokedAt: null }, { $set: { revokedAt: new Date() } });
    clearSessionCookies(res);
    throw ApiError.unauthorized("Your session is no longer valid. Please sign in again.");
  }
  if (session.expiresAt < new Date()) { clearSessionCookies(res); throw ApiError.unauthorized(); }

  const user = await User.findById(session.userId);
  if (!user) { clearSessionCookies(res); throw ApiError.unauthorized(); }

  const next = randomToken(48);
  const nextHash = sha256(next);
  const claimed = await RefreshSession.updateOne({ _id: session._id, revokedAt: null }, { $set: { revokedAt: new Date(), replacedByHash: nextHash } });
  if (!claimed.modifiedCount) throw new ApiError(401, "REFRESH_RACE", "Session was just refreshed. Retry the request.");
  await RefreshSession.create({
    userId: user._id, familyId: session.familyId, tokenHash: nextHash,
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000),
    userAgent: (req.get("user-agent") || "").slice(0, 200), ip: req.ip, lastUsedAt: new Date(),
  });
  setSessionCookies(res, user._id, next);
  return user;
}

export async function logout(req, res) {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (token) await RefreshSession.updateOne({ tokenHash: sha256(token), revokedAt: null }, { $set: { revokedAt: new Date() } });
  clearSessionCookies(res);
}

export async function currentUserPayload(user) {
  const memberships = await Membership.find({ userId: user._id, status: "ACTIVE" }).populate({ path: "organizationId", match: { deletedAt: null }, select: "name slug" });
  const organizations = memberships
    .filter((m) => m.organizationId)
    .map((m) => ({ id: String(m.organizationId._id), name: m.organizationId.name, slug: m.organizationId.slug, role: m.role }));
  return { user: user.toJSON(), organizations };
}

export async function forgotPassword({ email }) {
  const user = await User.findOne({ email });
  if (user) {
    const token = randomToken(32);
    user.passwordResetTokenHash = sha256(token);
    user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60_000);
    await user.save();
    const mail = templates.passwordReset({ name: user.name, url: `${env.CLIENT_URL}/reset-password?token=${token}` });
    await enqueue("email", { to: user.email, ...mail });
  }
  // Same response either way to prevent account enumeration.
}

export async function resetPassword({ token, password }) {
  const user = await User.findOne({ passwordResetTokenHash: sha256(token), passwordResetExpiresAt: { $gt: new Date() } }).select("+passwordResetTokenHash +passwordResetExpiresAt");
  if (!user) throw new ApiError(400, "RESET_TOKEN_INVALID", "This reset link is invalid or has expired. Request a new one.");
  user.passwordHash = await hashPassword(password);
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpiresAt = undefined;
  await user.save();
  await RefreshSession.updateMany({ userId: user._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
}

export async function updateProfile(user, { name, emailNotifications }) {
  if (name) user.name = name;
  if (typeof emailNotifications === "boolean") user.preferences.emailNotifications = emailNotifications;
  await user.save();
  return user;
}

export async function changePassword(userId, { currentPassword, newPassword }, req) {
  const user = await User.findById(userId).select("+passwordHash");
  if (!(await argon2.verify(user.passwordHash, currentPassword).catch(() => false))) {
    throw new ApiError(400, "WRONG_PASSWORD", "Your current password is incorrect");
  }
  user.passwordHash = await hashPassword(newPassword);
  await user.save();
  // Sign out every other device; keep this one.
  const current = req.cookies?.[REFRESH_COOKIE];
  await RefreshSession.updateMany({ userId, revokedAt: null, tokenHash: { $ne: current ? sha256(current) : "" } }, { $set: { revokedAt: new Date() } });
}

export async function listSessions(userId, req) {
  const current = req.cookies?.[REFRESH_COOKIE];
  const currentHash = current ? sha256(current) : null;
  const sessions = await RefreshSession.find({ userId, revokedAt: null, expiresAt: { $gt: new Date() } }).sort({ lastUsedAt: -1 });
  return sessions.map((s) => ({ ...s.toJSON(), current: s.tokenHash === currentHash }));
}

export async function revokeSession(userId, sessionId) {
  const res = await RefreshSession.updateOne({ _id: sessionId, userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
  if (!res.modifiedCount) throw ApiError.notFound("Session not found");
}
