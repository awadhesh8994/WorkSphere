/**
 * Central RBAC policy. Roles are organization-specific.
 * Enforced on the server in middleware/services; the UI only mirrors it for convenience.
 */
const O = "OWNER", A = "ADMIN", M = "MANAGER", E = "EMPLOYEE", V = "VIEWER";

export const PERMISSIONS = {
  "org:read": [O, A, M, E, V],
  "org:update": [O, A],
  "org:delete": [O],
  "org:transfer": [O],
  "member:read": [O, A, M, E, V],
  "member:invite": [O, A],
  "member:update": [O, A],
  "member:remove": [O, A],
  "workspace:create": [O, A, M],
  "workspace:update": [O, A, M],
  "workspace:delete": [O, A],
  "project:create": [O, A, M],
  "project:update": [O, A, M],
  "project:delete": [O, A],
  "project:members": [O, A, M],
  "task:create": [O, A, M, E],
  "task:update": [O, A, M, E],
  "task:delete": [O, A, M],
  "comment:create": [O, A, M, E],
  "attachment:upload": [O, A, M, E],
  "attachment:delete": [O, A, M],
  "analytics:read": [O, A, M],
  "audit:read": [O, A],
  "billing:read": [O, A],
  "billing:manage": [O],
};

export const can = (role, permission) => Boolean(PERMISSIONS[permission]?.includes(role));
export const ROLE_RANK = { OWNER: 5, ADMIN: 4, MANAGER: 3, EMPLOYEE: 2, VIEWER: 1 };
export const isOrgAdmin = (role) => role === "OWNER" || role === "ADMIN";
export const isManagerOrAbove = (role) => ROLE_RANK[role] >= ROLE_RANK.MANAGER;

/** Employees may edit tasks they reported or are assigned to; Managers and above may edit any. */
export function canEditTask(role, task, userId) {
  if (!can(role, "task:update")) return false;
  if (isManagerOrAbove(role)) return true;
  const me = String(userId);
  return String(task.assigneeId || "") === me || String(task.reporterId) === me;
}

/** Roles that may be assigned work. Viewers are read-only. */
export const canBeAssigned = (role) => role !== "VIEWER";

/** Which roles `actorRole` may grant or modify. Only the Owner can create Admins; nobody sets OWNER directly. */
export function canAssignRole(actorRole, targetRole) {
  if (targetRole === "OWNER") return false;
  if (actorRole === "OWNER") return true;
  if (actorRole === "ADMIN") return targetRole !== "ADMIN";
  return false;
}
