# 05 — Security and Multi-Tenancy

## Threats to address
- Broken object-level authorization (IDOR/BOLA).
- Cross-tenant data leakage.
- Privilege escalation by changing role fields.
- Credential stuffing and brute force.
- XSS, CSRF and unsafe file uploads.
- NoSQL injection (validate every input with Zod so operators like `$ne` never reach a query; escape user text before building regular expressions).
- Webhook spoofing and replay.
- Leaked secrets and excessive logs.
- Realtime room subscription to another tenant's data.

## Authentication
- Normalize email before lookup and uniqueness checks.
- Hash passwords with Argon2id and appropriate parameters.
- Use short-lived access credentials.
- Store refresh-token hashes, rotate on use and revoke on logout/reuse detection.
- Prefer HttpOnly, Secure, SameSite cookies for browser sessions.
- If cookie authentication is used, implement CSRF protection appropriate to deployment.
- Rate-limit login, registration and password recovery.
- Use generic recovery responses to reduce account enumeration.
- Never log passwords, tokens, cookies or reset links.

## Authorization / RBAC
Initial organization roles:
| Role | Organization settings | Members | Projects | Tasks | Billing |
|---|---|---|---|---|---|
| Owner | Full | Full | Full | Full | Full |
| Admin | Most | Manage | Full | Full | No owner-only actions |
| Manager | No | Limited | Manage assigned scope | Manage team scope | No |
| Employee | No | No | Read permitted | Update permitted | No |
| Viewer | No | No | Read permitted | Read permitted | No |

This is a starting policy matrix. Enforce permissions in server services/middleware, not by hiding buttons in React. Resource-level project membership may narrow access further.

## Tenant isolation checklist
1. Authenticate user.
2. Resolve organization from route/context.
3. Query membership for `(userId, organizationId, active status)`.
4. Derive trusted tenant context on the server.
5. Check action permission.
6. Query/update with `organizationId` in the predicate.
7. Verify related records belong to the same tenant.
8. Emit events only to authorized tenant/user rooms.
9. Test negative cross-tenant cases.

Never use a global lookup like `findUnique({ where: { id } })` for a tenant resource and assume its ID is sufficient. Scope by tenant and verify relations.

## Defense in depth without row-level security
MongoDB has no row-level security, so isolation relies on several independent layers, each covered by tests:
1. `resolveTenant` verifies an ACTIVE membership for `(userId, organizationId)` and derives the role from the database. Non-members receive 404 so foreign tenants are not revealed.
2. Every tenant-owned query includes `organizationId` in its predicate (`{ _id, organizationId }`).
3. Related ids (assignee, parent task, mentions, project members) are re-verified against the same tenant before use.
4. Project-level visibility (`PRIVATE`) narrows access further; hidden projects also look like 404.
5. Socket rooms are joined only after the server re-checks membership/project access.
6. Automated negative tests: cross-tenant read, update, delete, assignee injection and forged `X-Organization-Id`.
For stronger isolation at scale, consider a collection-per-tenant or database-per-tenant model.

## HTTP and application hardening
- Helmet security headers.
- Strict CORS allowlist.
- Request body size limits.
- Zod validation and output shaping.
- Rate limiting.
- Secure cookies and HTTPS in production.
- Parameterized queries.
- Content-type and file-size validation.
- Signed, short-lived object-storage URLs.
- Avoid exposing internal errors and stack traces.

## File uploads
Store files in object storage, not in the application container. Validate size, MIME type and file signature where feasible. Generate opaque storage keys. Authorize upload and download against the task and organization. Do not trust client-supplied filenames or MIME type.

## Audit
Record actor, organization, action, entity type/id, timestamp, request ID and minimal metadata. Avoid recording secrets or sensitive content. Restrict mutation/deletion of audit records.
