import { z } from "zod";
import { ROLES } from "../../config/constants.js";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");
export const createOrgSchema = z.object({ name: z.string().trim().min(2, "Enter an organization name").max(80), description: z.string().trim().max(300).optional() });
export const updateOrgSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(300).optional(),
  settings: z.object({ defaultTaskPriority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(), allowMemberProjectCreation: z.boolean().optional() }).optional(),
});
export const deleteOrgSchema = z.object({ confirmName: z.string().min(1) });
export const memberQuerySchema = z.object({ q: z.string().trim().max(80).optional(), role: z.enum(ROLES).optional(), status: z.enum(["ACTIVE", "SUSPENDED"]).optional(), page: z.string().optional(), limit: z.string().optional() });
export const updateMemberSchema = z.object({ role: z.enum(ROLES).optional(), status: z.enum(["ACTIVE", "SUSPENDED"]).optional(), jobTitle: z.string().trim().max(80).optional() });
export const transferSchema = z.object({ userId: objectId, password: z.string().min(1) });
export const inviteSchema = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email address"), role: z.enum(["ADMIN", "MANAGER", "EMPLOYEE", "VIEWER"]) });
export const acceptInviteSchema = z.object({ token: z.string().min(20).max(200) });
export const previewQuerySchema = z.object({ token: z.string().min(20).max(200) });
export { objectId };
