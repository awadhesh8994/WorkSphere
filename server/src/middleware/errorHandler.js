import { ZodError } from "zod";
import { ApiError } from "../utils/ApiError.js";
import { logger } from "../utils/logger.js";
import { env } from "../config/env.js";

export function notFoundHandler(req, _res, next) {
  next(new ApiError(404, "ROUTE_NOT_FOUND", `${req.method} ${req.path} does not exist`));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  let status = 500, code = "INTERNAL_ERROR", message = "Something went wrong on our side. Please try again.", details;

  if (err instanceof ApiError) {
    ({ status, code, message, details } = err);
  } else if (err instanceof ZodError) {
    status = 400; code = "VALIDATION_ERROR"; message = "Please check the highlighted fields";
    details = err.issues.map((i) => ({ field: i.path.join("."), message: i.message }));
  } else if (err?.code === 11000) {
    status = 409; code = "DUPLICATE"; message = "That value is already in use";
    details = Object.keys(err.keyPattern || {}).map((f) => ({ field: f, message: "Already in use" }));
  } else if (err?.name === "CastError") {
    status = 400; code = "INVALID_ID"; message = "One of the identifiers in the request is not valid";
  } else if (err?.type === "entity.too.large") {
    status = 413; code = "PAYLOAD_TOO_LARGE"; message = "The request is too large";
  } else if (err?.type === "entity.parse.failed") {
    status = 400; code = "INVALID_JSON"; message = "The request body is not valid JSON";
  }

  if (status >= 500) logger.error("unhandled error", { requestId: req.id, error: err?.message, stack: env.isProd ? undefined : err?.stack });

  res.status(status).json({
    success: false,
    message,
    error: { code, requestId: req.id, details },
  });
}
