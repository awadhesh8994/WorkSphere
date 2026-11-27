import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError.js";
import { Membership, Organization } from "../models/index.js";
import { can } from "../config/permissions.js";

/**
 * Resolve the trusted tenant context.
 * The organization id from the route or X-Organization-Id header is only a *selector*:
 * we verify the caller has an ACTIVE membership and derive the role from the database.
 * Non-members get 404 so we never confirm that a foreign organization exists.
 */
export async function resolveTenant(req, _res, next) {
  const raw = req.params.organizationId || req.get("x-organization-id");
  if (!raw) return next(ApiError.badRequest("Organization context is required"));
  if (!mongoose.isValidObjectId(raw)) return next(ApiError.notFound("Organization not found"));

  const membership = await Membership.findOne({ organizationId: raw, userId: req.user.id, status: "ACTIVE" });
  if (!membership) return next(ApiError.notFound("Organization not found"));
  const organization = await Organization.findOne({ _id: raw, deletedAt: null });
  if (!organization) return next(ApiError.notFound("Organization not found"));

  req.tenant = { organizationId: organization._id, organization, role: membership.role, membership };
  next();
}

/** Require an org-level permission. Must run after resolveTenant. */
export const requirePermission = (permission) => (req, _res, next) => {
  if (!can(req.tenant.role, permission)) return next(ApiError.forbidden());
  next();
};
