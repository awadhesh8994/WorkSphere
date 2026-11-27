export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
  static badRequest(message = "The request is invalid", details) { return new ApiError(400, "BAD_REQUEST", message, details); }
  static unauthorized(message = "Please sign in to continue") { return new ApiError(401, "UNAUTHORIZED", message); }
  static forbidden(message = "You do not have permission to do this") { return new ApiError(403, "FORBIDDEN", message); }
  static notFound(message = "We could not find what you were looking for") { return new ApiError(404, "NOT_FOUND", message); }
  static conflict(message = "This conflicts with existing data", code = "CONFLICT", details) { return new ApiError(409, code, message, details); }
  static limit(message, details) { return new ApiError(402, "PLAN_LIMIT_REACHED", message, details); }
}
