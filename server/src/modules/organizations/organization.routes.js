import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ok, created, noContent } from "../../utils/response.js";
import { validate } from "../../middleware/validate.js";
import { authenticate } from "../../middleware/authenticate.js";
import { resolveTenant, requirePermission } from "../../middleware/tenant.js";
import { ctxFrom } from "../audit/audit.service.js";
import * as org from "./organization.service.js";
import * as inv from "./invitation.service.js";
import * as v from "./organization.validation.js";
import { can } from "../../config/permissions.js";
import { ApiError } from "../../utils/ApiError.js";

const router = Router();
export const invitationRouter = Router();

// Invitations that are not tied to an organization the caller already belongs to
invitationRouter.get("/preview", validate({ query: v.previewQuerySchema }), asyncHandler(async (req, res) => ok(res, await inv.previewInvitation(req.valid.query.token))));
invitationRouter.post("/accept", authenticate, validate({ body: v.acceptInviteSchema }), asyncHandler(async (req, res) => {
  ok(res, await inv.acceptInvitation(req.user, req.valid.body.token), "You joined the organization");
}));

router.post("/", validate({ body: v.createOrgSchema }), asyncHandler(async (req, res) => {
  created(res, (await org.createOrganization(req.user, req.valid.body)).toJSON(), "Organization created");
}));
router.get("/", asyncHandler(async (req, res) => ok(res, await org.listMyOrganizations(req.user.id))));

const scoped = Router({ mergeParams: true });
router.use("/:organizationId", resolveTenant, scoped);

scoped.get("/", asyncHandler(async (req, res) => ok(res, { ...req.tenant.organization.toJSON(), role: req.tenant.role })));
scoped.patch("/", requirePermission("org:update"), validate({ body: v.updateOrgSchema }), asyncHandler(async (req, res) => {
  ok(res, (await org.updateOrganization(ctxFrom(req), req.tenant.organization, req.valid.body)).toJSON(), "Organization updated");
}));
scoped.delete("/", requirePermission("org:delete"), validate({ body: v.deleteOrgSchema }), asyncHandler(async (req, res) => {
  await org.deleteOrganization(ctxFrom(req), req.tenant.organization, req.valid.body.confirmName);
  noContent(res);
}));

scoped.get("/members", requirePermission("member:read"), validate({ query: v.memberQuerySchema }), asyncHandler(async (req, res) => {
  const { data, meta } = await org.listMembers(req.tenant.organizationId, req.valid.query);
  ok(res, data, "OK", meta);
}));
scoped.patch("/members/:userId", requirePermission("member:update"), validate({ body: v.updateMemberSchema }), asyncHandler(async (req, res) => {
  await org.updateMember(ctxFrom(req), req.tenant.role, req.params.userId, req.valid.body);
  ok(res, null, "Member updated");
}));
scoped.delete("/members/:userId", asyncHandler(async (req, res) => {
  const self = req.params.userId === "me" || req.params.userId === req.user.id;
  if (!self && !can(req.tenant.role, "member:remove")) throw ApiError.forbidden();
  await org.removeMember(ctxFrom(req), req.tenant.role, self ? req.user.id : req.params.userId);
  noContent(res);
}));
scoped.post("/transfer-ownership", requirePermission("org:transfer"), validate({ body: v.transferSchema }), asyncHandler(async (req, res) => {
  await org.transferOwnership(ctxFrom(req), req.user, req.valid.body);
  ok(res, null, "Ownership transferred");
}));

scoped.get("/invitations", requirePermission("member:invite"), asyncHandler(async (req, res) => ok(res, await inv.listInvitations(req.tenant.organizationId))));
scoped.post("/invitations", requirePermission("member:invite"), validate({ body: v.inviteSchema }), asyncHandler(async (req, res) => {
  const result = await inv.createInvitation(ctxFrom(req), req.tenant.organization, req.user, req.tenant.role, req.valid.body);
  created(res, result, "Invitation sent");
}));
scoped.post("/invitations/:invitationId/resend", requirePermission("member:invite"), asyncHandler(async (req, res) => {
  created(res, await inv.resendInvitation(ctxFrom(req), req.tenant.organization, req.user, req.tenant.role, req.params.invitationId), "Invitation sent again");
}));
scoped.delete("/invitations/:invitationId", requirePermission("member:invite"), asyncHandler(async (req, res) => {
  await inv.revokeInvitation(ctxFrom(req), req.params.invitationId);
  noContent(res);
}));

export default router;
