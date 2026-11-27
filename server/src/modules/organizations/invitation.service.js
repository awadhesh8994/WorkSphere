import { Invitation, Membership, User, Organization } from "../../models/index.js";
import { withTransaction } from "../../config/database.js";
import { ApiError } from "../../utils/ApiError.js";
import { randomToken, sha256 } from "../../utils/crypto.js";
import { env } from "../../config/env.js";
import { enqueue } from "../../jobs/queues.js";
import { templates, smtpConfigured } from "../../jobs/email.js";
import { assertWithinLimit } from "../billing/plan.service.js";
import { recordAudit } from "../audit/audit.service.js";
import { canAssignRole } from "../../config/permissions.js";

const INVITE_TTL_MS = 7 * 86_400_000;
const devLink = (url) => (!env.isProd && !smtpConfigured ? url : undefined);

async function issue(ctx, org, actor, { email, role }, session) {
  const token = randomToken(32);
  const [invite] = await Invitation.create([{ organizationId: org._id, email, role, tokenHash: sha256(token), invitedBy: actor.id, expiresAt: new Date(Date.now() + INVITE_TTL_MS) }], { session });
  const url = `${env.CLIENT_URL}/invite?token=${token}`;
  return { invite, url };
}

export async function createInvitation(ctx, org, actor, actorRole, { email, role }) {
  if (!canAssignRole(actorRole, role)) throw ApiError.forbidden("Your role cannot invite people as " + role.toLowerCase());
  const existingUser = await User.findOne({ email }).select("_id");
  if (existingUser && (await Membership.exists({ organizationId: org._id, userId: existingUser._id, status: "ACTIVE" }))) {
    throw ApiError.conflict("This person is already a member of the organization", "ALREADY_MEMBER");
  }
  const pending = await Invitation.countDocuments({ organizationId: org._id, acceptedAt: null, revokedAt: null, expiresAt: { $gt: new Date() }, email: { $ne: email } });
  await assertWithinLimit(org._id, "members", 1 + pending);

  const { invite, url } = await withTransaction(async (session) => {
    // Re-inviting the same email replaces the previous pending invitation.
    await Invitation.updateMany({ organizationId: org._id, email, acceptedAt: null, revokedAt: null }, { $set: { revokedAt: new Date() } }, { session });
    const issued = await issue(ctx, org, actor, { email, role }, session);
    await recordAudit(ctx, { action: "member.invited", entityType: "Invitation", entityId: issued.invite._id, summary: `Invited ${email} as ${role}`, metadata: { email, role } }, session);
    return issued;
  });
  const mail = templates.invitation({ orgName: org.name, inviterName: actor.name, role: role.toLowerCase(), url });
  await enqueue("email", { to: email, ...mail }, { jobId: `invite:${invite._id}` });
  return { invitation: invite.toJSON(), devInviteUrl: devLink(url) };
}

export async function listInvitations(organizationId) {
  const items = await Invitation.find({ organizationId, acceptedAt: null, revokedAt: null, expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 }).populate("invitedBy", "name");
  return items.map((i) => ({ ...i.toJSON(), invitedBy: i.invitedBy ? { id: String(i.invitedBy._id), name: i.invitedBy.name } : null }));
}

export async function revokeInvitation(ctx, invitationId) {
  const res = await Invitation.findOneAndUpdate({ _id: invitationId, organizationId: ctx.organizationId, acceptedAt: null, revokedAt: null }, { $set: { revokedAt: new Date() } });
  if (!res) throw ApiError.notFound("Invitation not found");
  await recordAudit(ctx, { action: "member.invitation_revoked", entityType: "Invitation", entityId: invitationId, summary: `Revoked invitation for ${res.email}` });
}

export async function resendInvitation(ctx, org, actor, actorRole, invitationId) {
  const old = await Invitation.findOne({ _id: invitationId, organizationId: org._id, acceptedAt: null, revokedAt: null });
  if (!old) throw ApiError.notFound("Invitation not found");
  return createInvitation(ctx, org, actor, actorRole, { email: old.email, role: old.role });
}

/** Public preview so the accept page can show who invited you, without exposing anything sensitive. */
export async function previewInvitation(token) {
  const invite = await Invitation.findOne({ tokenHash: sha256(token) });
  const bad = () => new ApiError(404, "INVITE_INVALID", "This invitation link is not valid.");
  if (!invite) throw bad();
  const status = invite.acceptedAt ? "ACCEPTED" : invite.revokedAt ? "REVOKED" : invite.expiresAt < new Date() ? "EXPIRED" : "PENDING";
  const [org, inviter] = await Promise.all([Organization.findById(invite.organizationId).select("name"), User.findById(invite.invitedBy).select("name")]);
  return { organizationName: org?.name, inviterName: inviter?.name, email: invite.email, role: invite.role, status, hasAccount: Boolean(await User.exists({ email: invite.email })) };
}

export async function acceptInvitation(user, token) {
  const tokenHash = sha256(token);
  const invalid = (reason) => new ApiError(400, "INVITE_INVALID", `This invitation ${reason}. Ask an admin to send a new one.`);

  const invite = await Invitation.findOne({ tokenHash });
  if (!invite) throw invalid("is not valid");
  if (invite.acceptedAt) throw invalid("has already been used");
  if (invite.revokedAt) throw invalid("was revoked");
  if (invite.expiresAt < new Date()) throw invalid("has expired");
  if (invite.email !== user.email) {
    throw new ApiError(403, "INVITE_EMAIL_MISMATCH", `This invitation was sent to ${invite.email}. Sign in with that email to accept it.`);
  }
  const org = await Organization.findOne({ _id: invite.organizationId, deletedAt: null });
  if (!org) throw invalid("is not valid");
  const existing = await Membership.findOne({ organizationId: org._id, userId: user.id });
  if (existing?.status === "ACTIVE") throw ApiError.conflict("You are already a member of this organization", "ALREADY_MEMBER");
  await assertWithinLimit(org._id, "members", 1);

  await withTransaction(async (session) => {
    const now = new Date();
    // Atomic single-use consume. Throwing here aborts the whole transaction (no membership is created).
    const consumed = await Invitation.findOneAndUpdate(
      { _id: invite._id, acceptedAt: null, revokedAt: null, expiresAt: { $gt: now } },
      { $set: { acceptedAt: now } },
      { session },
    );
    if (!consumed) throw invalid("has already been used");
    if (existing) { existing.role = invite.role; existing.status = "ACTIVE"; await existing.save({ session }); }
    else await Membership.create([{ organizationId: org._id, userId: user.id, role: invite.role, status: "ACTIVE" }], { session });
    await recordAudit({ organizationId: org._id, actorId: user.id }, { action: "member.joined", entityType: "Membership", entityId: user.id, summary: `${user.name} joined as ${invite.role}`, metadata: { role: invite.role } }, session);
  });
  return { organizationId: String(org._id), slug: org.slug, name: org.name, role: invite.role };
}
