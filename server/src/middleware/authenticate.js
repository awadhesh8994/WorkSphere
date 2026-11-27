import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";
import { User } from "../models/index.js";

export const ACCESS_COOKIE = "ws_at";
export const REFRESH_COOKIE = "ws_rt";

export const signAccessToken = (userId) =>
  jwt.sign({ sub: String(userId) }, env.JWT_ACCESS_SECRET, { expiresIn: `${env.ACCESS_TOKEN_TTL_MIN}m` });

export function verifyAccessToken(token) {
  try { return jwt.verify(token, env.JWT_ACCESS_SECRET); } catch { return null; }
}

export async function authenticate(req, _res, next) {
  const token = req.cookies?.[ACCESS_COOKIE];
  if (!token) return next(ApiError.unauthorized());
  const payload = verifyAccessToken(token);
  if (!payload) return next(new ApiError(401, "TOKEN_EXPIRED", "Your session expired. Please sign in again."));
  const user = await User.findById(payload.sub);
  if (!user) return next(ApiError.unauthorized());
  req.user = { id: String(user._id), name: user.name, email: user.email, doc: user };
  next();
}
