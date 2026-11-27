import argon2 from "argon2";
import { Organization, Membership, Subscription, User, Task, ProjectMembership } from "../../models/index.js";
import { withTransaction } from "../../config/database.js";
import { ApiError } from "../../utils/ApiError.js";
import { uniqueSlug } from "../../utils/slug.js";
import { escapeRegex, parsePagination, pageMeta } from "../../utils/pagination.js";
import { recordAudit } from "../audit/audit.service.js";
import { canAssignRole } from "../../config/permissions.js";
import { effectivePlanCode } from "../billing/plan.service.js";

/** Organization + initial Owner membership + Free subscription succeed or fail together. */
export async function createOrganization(user, { name, description = "" }) {
  const slug = await uniqueSlug(name, (s) => Organization.exists({ slug: s }));
  return withTransaction(async (session) => {
    const [org] = await Organization.create([{ name, slug, description, createdBy: user.id }], { session });
    await Membership.create([{ organizationId: org._id, userId: user.id, role: "OWNER", status: "ACTIVE" }], { session });
    await Subscription.create([{ organizationId: org._id, planCode: "free", status: "ACTIVE" }], { session });
    await recordAudit({ organizationId: org._id, actorId: user.id }, { action: "organization.created", entityType: "Organization", entityId: org._id, summary: `Created organization ${name}` }, session);
    return org;
  });
}

export async function listMyOrganizations(userId) {
  const memberships = await Membership.find({ userId, status: "ACTIVE" }).populate({ path: "organizationId", match: { deletedAt: null } });
  const orgs = memberships.filter((m) => m.organizationId);
  const subs = await Subscription.find({ organizationId: { $in: orgs.map((m) => m.organizationId._id) } });
  const subMap = new Map(subs.map((s) => [String(s.organizationId), s]));
  return orgs.map((m) => ({ ...m.organizationId.toJSON(), role: m.role, planCode: effectivePlanCode(subMap.get(String(m.organizationId._id))) }));
}

export async function updateOrganization(ctx, org, patch) {
  const before = { name: org.name, description: org.description };
  if (patch.name) org.name = patch.name;
  if (patch.description !== undefined) org.description = patch.description;
  if (patch.settings) Object.assign(org.settings, patch.settings);
  await withTransaction(async (session) => {
    await org.save({ session });
    await recordAudit(ctx, { action: "organization.updated", entityType: "Organization", entityId: org._id, summary: "Updated organization settings", metadata: { before, fields: Object.keys(patch) } }, session);
  });
  return org;
}

export async function deleteOrganization(ctx, org, confirmName) {
  if (confirmName !== org.name) throw ApiError.badRequest("Type the organization name exactly to confirm deletion");
  await withTransaction(async (session) => {
    org.deletedAt = new Date();
    await org.save({ session });
    await recordAudit(ctx, { action: "organization.deleted", entityType: "Organization", entityId: org._id, summary: `Deleted organization ${org.name}` }, session);
  });
}

export async function listMembers(organizationId, query) {
  const pg = parsePagination(query, { defaultLimit: 50 });
  const filter = { organizationId, status: query.status || { $in: ["ACTIVE", "SUSPENDED"] } };
  if (query.role) filter.role = query.role;
  if (query.q) {
    const rx = new RegExp(escapeRegex(query.q), "i");
    const users = await User.find({ $or: [{ name: rx }, { email: rx }] }).select("_id");
    filter.userId = { $in: users.map((u) => u._id) };
  }
  const [items, total] = await Promise.all([
    Membership.find(filter).sort({ createdAt: 1 }).skip(pg.skip).limit(pg.limit).populate("userId", "name email avatarColor lastLoginAt"),
    Membership.countDocuments(filter),
  ]);
  const data = items.filter((m) => m.userId).map((m) => ({
    id: m.id, userId: String(m.userId._id), name: m.userId.name, email: m.userId.email, avatarColor: m.userId.avatarColor,
    role: m.role, status: m.status, jobTitle: m.jobTitle, joinedAt: m.createdAt, lastLoginAt: m.userId.lastLoginAt,
  }));
  return { data, meta: pageMeta(pg, total) };
}

export async function updateMember(ctx, actorRole, targetUserId, patch) {
  const target = await Membership.findOne({ organizationId: ctx.organizationId, userId: targetUserId, status: { $in: ["ACTIVE", "SUSPENDED"] } });
  if (!target) throw ApiError.notFound("Member not found");
  const isSelf = String(targetUserId) === String(ctx.actorId);
  if (target.role === "OWNER") throw ApiError.forbidden("The owner's role cannot be changed. Transfer ownership first.");
  if (patch.role && patch.role !== target.role) {
    if (isSelf) throw ApiError.forbidden("You cannot change your own role");
    if (!canAssignRole(actorRole, patch.role) || !canAssignRole(actorRole, target.role)) throw ApiError.forbidden("Your role cannot assign that role");
  }
  if (patch.status && patch.status !== target.status) {
    if (isSelf) throw ApiError.forbidden("You cannot suspend yourself");
    if (!canAssignRole(actorRole, target.role)) throw ApiError.forbidden("Your role cannot change this member");
  }
  const before = { role: target.role, status: target.status };
  await withTransaction(async (session) => {
    if (patch.role) target.role = patch.role;
    if (patch.status) target.status = patch.status;
    if (patch.jobTitle !== undefined) target.jobTitle = patch.jobTitle;
    await target.save({ session });
    await recordAudit(ctx, { action: patch.role && patch.role !== before.role ? "member.role_changed" : "member.updated", entityType: "Membership", entityId: target._id, summary: `Updated member (${before.role} → ${target.role})`, metadata: { userId: String(targetUserId), before, after: { role: target.role, status: target.status } } }, session);
  });
  return target;
}

export async function removeMember(ctx, actorRole, targetUserId) {
  const target = await Membership.findOne({ organizationId: ctx.organizationId, userId: targetUserId, status: { $in: ["ACTIVE", "SUSPENDED"] } });
  if (!target) throw ApiError.notFound("Member not found");
  if (target.role === "OWNER") throw ApiError.forbidden("The owner cannot be removed. Transfer ownership first.");
  const isSelf = String(targetUserId) === String(ctx.actorId);
  if (!isSelf && !canAssignRole(actorRole, target.role)) throw ApiError.forbidden("Your role cannot remove this member");
  await withTransaction(async (session) => {
    target.status = "REMOVED";
    await target.save({ session });
    await Task.updateMany({ organizationId: ctx.organizationId, assigneeId: targetUserId, status: { $ne: "DONE" } }, { $set: { assigneeId: null } }, { session });
    await ProjectMembership.deleteMany({ organizationId: ctx.organizationId, userId: targetUserId }, { session });
    await recordAudit(ctx, { action: isSelf ? "member.left" : "member.removed", entityType: "Membership", entityId: target._id, summary: isSelf ? "Left the organization" : "Removed a member", metadata: { userId: String(targetUserId), role: target.role } }, session);
  });
}

export async function transferOwnership(ctx, actorUserDoc, { userId, password }) {
  const actor = await User.findById(actorUserDoc.id).select("+passwordHash");
  if (!(await argon2.verify(actor.passwordHash, password).catch(() => false))) throw new ApiError(400, "WRONG_PASSWORD", "Your password is incorrect");
  if (String(userId) === String(ctx.actorId)) throw ApiError.badRequest("Choose another member to become the owner");
  await withTransaction(async (session) => {
    const target = await Membership.findOne({ organizationId: ctx.organizationId, userId, status: "ACTIVE" }).session(session);
    if (!target) throw ApiError.notFound("Member not found");
    await Membership.updateOne({ organizationId: ctx.organizationId, userId: ctx.actorId, role: "OWNER" }, { $set: { role: "ADMIN" } }, { session });
    target.role = "OWNER";
    await target.save({ session });
    await recordAudit(ctx, { action: "organization.ownership_transferred", entityType: "Organization", entityId: ctx.organizationId, summary: "Transferred ownership", metadata: { newOwnerId: String(userId) } }, session);
  });
}
