import crypto from "node:crypto";
import { logger } from "../utils/logger.js";

export function requestId(req, res, next) {
  req.id = `req_${crypto.randomBytes(8).toString("hex")}`;
  res.setHeader("X-Request-Id", req.id);
  const start = Date.now();
  res.on("finish", () => {
    if (req.path === "/api/v1/health") return;
    logger.info("request", { requestId: req.id, method: req.method, path: req.path, status: res.statusCode, ms: Date.now() - start, userId: req.user?.id });
  });
  next();
}
