/** Mirrors the server policy so the UI can hide actions people cannot perform. The server remains the authority. */
const O = "OWNER", A = "ADMIN", M = "MANAGER", E = "EMPLOYEE", V = "VIEWER";
const MATRIX = {
  "org:update": [O, A], "org:delete": [O], "org:transfer": [O],
  "member:invite": [O, A], "member:update": [O, A], "member:remove": [O, A],
  "workspace:create": [O, A, M], "workspace:update": [O, A, M], "workspace:delete": [O, A],
  "project:create": [O, A, M], "project:update": [O, A, M], "project:delete": [O, A], "project:members": [O, A, M],
  "task:create": [O, A, M, E], "task:update": [O, A, M, E], "task:delete": [O, A, M],
  "comment:create": [O, A, M, E], "attachment:upload": [O, A, M, E],
  "analytics:read": [O, A, M], "audit:read": [O, A], "billing:read": [O, A], "billing:manage": [O],
};
export const can = (role, permission) => Boolean(MATRIX[permission]?.includes(role));
const RANK = { OWNER: 5, ADMIN: 4, MANAGER: 3, EMPLOYEE: 2, VIEWER: 1 };
export const isManagerOrAbove = (role) => RANK[role] >= RANK.MANAGER;
export const canEditTask = (role, task, userId) =>
  can(role, "task:update") && (isManagerOrAbove(role) || task.assigneeId === userId || task.reporterId === userId);
export const canWriteInProject = (role, projectAccess) => role !== "VIEWER" && (isManagerOrAbove(role) || projectAccess !== "VIEWER");
export function assignableRoles(actorRole) {
  if (actorRole === "OWNER") return ["ADMIN", "MANAGER", "EMPLOYEE", "VIEWER"];
  if (actorRole === "ADMIN") return ["MANAGER", "EMPLOYEE", "VIEWER"];
  return [];
}
