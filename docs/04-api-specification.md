# 04 — API Specification

Base URL: `/api/v1`. JSON in and out. Authentication is by HttpOnly cookies (`ws_at` access, `ws_rt` refresh), so browser clients need no token handling.

## Conventions
- **Success:** `{ "success": true, "message": "...", "data": ..., "meta": { page, limit, total, totalPages } }`
- **Error:** `{ "success": false, "message": "human readable", "error": { "code": "STABLE_CODE", "requestId": "req_...", "details": [{ "field", "message" }] } }`
- **CSRF:** every unsafe request must send `X-Requested-With: WorkSphere`.
- **Tenant context:** routes under `/organizations/:organizationId/...` take it from the path; all other tenant routes (`/projects/:id`, `/tasks/:id`, …) read the `X-Organization-Id` header. The server verifies an ACTIVE membership and derives the role itself; a non-member gets **404**.
- **Pagination:** `?page=1&limit=20` (limits are capped). Filters and sort fields are allow-listed.
- **Common codes:** `VALIDATION_ERROR` 400 · `UNAUTHORIZED` 401 · `PLAN_LIMIT_REACHED` 402 · `FORBIDDEN` 403 · `NOT_FOUND` 404 · `CONFLICT`/`STALE_VERSION`/`KEY_TAKEN`/`ALREADY_MEMBER` 409 · `RATE_LIMITED` 429.

## Health
| Method | Path | Notes |
|---|---|---|
| GET | `/health` | Database state, and dev-only feature flags |

## Auth
| Method | Path | Notes |
|---|---|---|
| POST | `/auth/register` | `{name,email,password}`; sets cookies |
| POST | `/auth/login` | Same error for unknown email and wrong password |
| POST | `/auth/refresh` | Rotates the refresh token; reuse of an old token revokes the whole family |
| POST | `/auth/logout` | Revokes the current session |
| GET/PATCH | `/auth/me` | Profile and organizations; PATCH `{name?, emailNotifications?}` |
| POST | `/auth/change-password` | Signs out other devices |
| POST | `/auth/forgot-password` | Always 200 (no account enumeration) |
| POST | `/auth/reset-password` | Single-use token, 30 min, revokes all sessions |
| GET/DELETE | `/auth/sessions`, `/auth/sessions/:id` | Signed-in devices |

## Organizations, members, invitations
| Method | Path | Permission |
|---|---|---|
| POST/GET | `/organizations` | any user |
| GET/PATCH/DELETE | `/organizations/:orgId` | read: member · update: Owner/Admin · delete: Owner (confirm name) |
| GET | `/organizations/:orgId/members?q&role&status` | member |
| PATCH | `/organizations/:orgId/members/:userId` | Owner/Admin `{role?,status?,jobTitle?}` |
| DELETE | `/organizations/:orgId/members/:userId` | Owner/Admin, or `me` to leave |
| POST | `/organizations/:orgId/transfer-ownership` | Owner, confirms password |
| GET/POST | `/organizations/:orgId/invitations` | Owner/Admin; POST `{email,role}` |
| POST | `/organizations/:orgId/invitations/:id/resend` | Owner/Admin |
| DELETE | `/organizations/:orgId/invitations/:id` | Owner/Admin (revoke) |
| GET | `/invitations/preview?token=` | public |
| POST | `/invitations/accept` | signed in; email must match the invite; single use |

## Workspaces and projects
| Method | Path | Permission |
|---|---|---|
| GET/POST | `/organizations/:orgId/workspaces` | read: member · create: Owner/Admin/Manager |
| GET/PATCH/DELETE | `/workspaces/:id` | update: Owner/Admin/Manager · delete: Owner/Admin (must be empty) |
| GET/POST | `/organizations/:orgId/projects?q&workspaceId&status&sortBy&order&page&limit` | create: Owner/Admin/Manager; plan project limit enforced |
| GET/PATCH/DELETE | `/projects/:id` | update: Owner/Admin/Manager · delete: Owner/Admin |
| GET/POST/DELETE | `/projects/:id/members[/:userId]` | Owner/Admin/Manager |
| GET | `/projects/:id/export.csv` | Owner/Admin/Manager (formula-injection safe) |

## Tasks, comments, attachments
| Method | Path | Notes |
|---|---|---|
| GET/POST | `/projects/:projectId/tasks` | filters: `status,priority,assigneeId(me|unassigned|id),label,overdue,q,sortBy,order,includeSubtasks` |
| GET | `/tasks` | "My tasks" across accessible projects |
| GET/PATCH/DELETE | `/tasks/:id` | PATCH accepts `version` for optimistic locking; delete: Owner/Admin/Manager |
| PATCH | `/tasks/:id/move` | `{status, position, version?}` for the board |
| GET | `/tasks/:id/activity` | audit timeline |
| GET/POST | `/tasks/:id/comments` | POST `{body, mentions[]}` |
| PATCH/DELETE | `/comments/:id` | edit: author · delete: author or Manager+ |
| GET | `/tasks/:id/attachments` | |
| POST | `/tasks/:id/attachments/presign` | `{fileName,size}` → signed upload URL (10 min) |
| PUT | `/files/upload/:id?exp&sig` | raw bytes; size and magic bytes verified |
| POST | `/tasks/:id/attachments/complete` | `{attachmentId}` |
| GET | `/tasks/:id/attachments/:aid/link` | signed download URL (5 min) |
| GET | `/files/download/:id?exp&sig` | streams the file |
| DELETE | `/tasks/:id/attachments/:aid` | uploader or Manager+ |

## Notifications, search, analytics, audit
| Method | Path | Notes |
|---|---|---|
| GET | `/notifications?unread&organizationId&page` | `meta.unread` is the badge count |
| PATCH | `/notifications/:id/read` · POST `/notifications/read-all` | own notifications only |
| GET | `/organizations/:orgId/search?q=` | projects, tasks, people (scoped to readable projects) |
| GET | `/organizations/:orgId/analytics/overview?days=` | Owner/Admin/Manager |
| GET | `/organizations/:orgId/audit-logs?actorId&action&entityType&from&to&q` | Owner/Admin; read-only |

## Billing (simulated provider)
| Method | Path | Notes |
|---|---|---|
| GET | `/billing/plans` | catalogue |
| GET | `/organizations/:orgId/billing` | plan, usage, limits, grace period (Owner/Admin) |
| GET | `/organizations/:orgId/billing/invoices` | Owner/Admin |
| POST | `/organizations/:orgId/billing/checkout` | Owner `{planCode}` → checkout session; changes nothing yet |
| GET | `/organizations/:orgId/billing/checkout/:sessionId` | |
| POST | `/organizations/:orgId/billing/cancel` · `/resume` | Owner |
| POST | `/organizations/:orgId/billing/simulate` | **development only**: sends a signed test webhook |
| POST | `/billing/webhooks/simulated` | Real entry point. Header `X-Webhook-Signature: t=<ms>,v1=<hmac>`; HMAC-SHA256 over `t.rawBody`; 5 min tolerance; duplicate event ids processed once |

## Realtime (Socket.IO)
Authenticated by the same cookie. Server → client events: `notification.created` (user room), `task.created|updated|deleted|assigned`, `comment.created` (project room). Clients emit `project:join {organizationId, projectId}` and the server re-checks access before joining.
