> **Superseded.** This early draft assumed PostgreSQL + Prisma. The implemented design is MongoDB + Mongoose: see `02-system-architecture.md`, `03-database-design.md`, `04-api-specification.md` and `15-implementation-notes.md`.

# REST API design

Base path: `/api/v1`

## Authentication
| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/auth/register` | Register user |
| POST | `/auth/login` | Login |
| POST | `/auth/refresh` | Rotate refresh session |
| POST | `/auth/logout` | Revoke current session |
| GET | `/auth/me` | Current user |
| POST | `/auth/forgot-password` | Request password reset |
| POST | `/auth/reset-password` | Complete password reset |

## Organizations and members
| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/organizations` | Create organization |
| GET | `/organizations` | List user's organizations |
| GET | `/organizations/:organizationId` | Get organization |
| PATCH | `/organizations/:organizationId` | Update organization |
| DELETE | `/organizations/:organizationId` | Delete organization (owner policy) |
| GET | `/organizations/:organizationId/members` | List members |
| PATCH | `/organizations/:organizationId/members/:userId` | Change membership role/status |
| POST | `/organizations/:organizationId/invitations` | Invite member |

## Workspaces, projects and tasks
| Method | Endpoint | Purpose |
|---|---|---|
| GET/POST | `/workspaces` | List/create workspaces |
| GET/PATCH/DELETE | `/workspaces/:workspaceId` | Read/update/delete workspace |
| GET/POST | `/projects` | List/create projects |
| GET/PATCH/DELETE | `/projects/:projectId` | Read/update/delete project |
| GET/POST | `/projects/:projectId/tasks` | List/create tasks |
| GET/PATCH/DELETE | `/tasks/:taskId` | Read/update/delete task |
| POST | `/tasks/:taskId/comments` | Add comment |
| GET | `/tasks/:taskId/comments` | List comments |

## Other modules
| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/notifications` | List notifications |
| PATCH | `/notifications/:id/read` | Mark notification read |
| GET | `/audit-logs` | View organization audit history |
| GET | `/analytics/overview` | Organization dashboard metrics |
| GET | `/subscription` | Current subscription |
| POST | `/billing/checkout` | Start checkout |

## Response convention
Success:
```json
{
  "success": true,
  "message": "Project created successfully",
  "data": { "id": "uuid", "name": "WorkSphere Development" }
}
```

Error:
```json
{
  "success": false,
  "message": "You do not have permission to perform this action",
  "error": { "code": "FORBIDDEN" }
}
```

Use appropriate HTTP status codes: 200, 201, 204, 400, 401, 403, 404, 409 and 500.

## API security rules
- Derive tenant context from authenticated membership, not an untrusted request field.
- Scope every tenant-owned read/write by organization.
- Verify resource ownership and role permissions.
- Validate params, query strings and request bodies.
- Avoid leaking whether another tenant's resource exists; return a consistent not-found/forbidden policy.
- Add pagination, filtering and stable sorting to list endpoints.
