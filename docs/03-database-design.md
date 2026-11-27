# 03 — Database Design (MongoDB + Mongoose)

All ids are MongoDB `ObjectId`s. Every tenant-owned collection carries `organizationId` and every query filters by it. Timestamps (`createdAt`, `updatedAt`) are added by Mongoose.

## Collections

| Collection | Purpose | Key fields | Indexes |
|---|---|---|---|
| `users` | Accounts | name, email (normalized), passwordHash (Argon2id, never selected by default), preferences, reset-token hash/expiry | unique `email` |
| `organizations` | Tenants | name, unique slug, description, settings, createdBy, deletedAt (soft delete) | unique `slug` |
| `memberships` | User ↔ organization with a role | organizationId, userId, role (OWNER/ADMIN/MANAGER/EMPLOYEE/VIEWER), status (ACTIVE/SUSPENDED/REMOVED), jobTitle | unique `{organizationId,userId}`; `{userId,status}` |
| `invitations` | Pending invites | organizationId, email, role, **tokenHash** (token never stored), invitedBy, expiresAt, acceptedAt, revokedAt | unique `tokenHash`; `{organizationId,email}` |
| `workspaces` | Group projects | organizationId, name, slug, color, archivedAt | unique `{organizationId,slug}` |
| `projects` | Units of work | organizationId, workspaceId, name, key, status, visibility (ORGANIZATION/PRIVATE), dueDate, taskSeq (atomic counter) | unique `{organizationId,key}`; `{organizationId,workspaceId,status,createdAt}` |
| `projectmemberships` | Per-project access | organizationId, projectId, userId, accessLevel (MANAGER/MEMBER/VIEWER) | unique `{projectId,userId}`; `{organizationId,userId}` |
| `tasks` | Work items and one-level subtasks | organizationId, projectId, parentTaskId, number, key (e.g. WEB-12), title, description, status, priority, assigneeId, reporterId, dueAt, labels, position, **version**, completedAt, reminderSentAt | unique `{organizationId,projectId,number}`; `{organizationId,projectId,status,priority}`; `{organizationId,assigneeId,dueAt}`; `{organizationId,parentTaskId}`; text index on title/description |
| `comments` | Discussion | organizationId, taskId, authorId, body, mentions[], editedAt | `{organizationId,taskId,createdAt}` |
| `attachments` | File metadata | organizationId, taskId, uploaderId, originalName, **opaque storageKey**, contentType (server-derived), sizeBytes, declaredSize, status (PENDING/READY) | unique `storageKey`; `{organizationId,taskId,createdAt}` |
| `notifications` | In-app inbox | organizationId, recipientId, type, title, body, link, payload, readAt, sourceKey | `{recipientId,readAt,createdAt}`; unique partial `{recipientId,sourceKey}` (idempotent delivery) |
| `subscriptions` | One per organization | planCode, status, currentPeriodEnd, cancelAtPeriodEnd, pastDueSince, checkoutSessionId | unique `organizationId` |
| `paymentevents` | Webhook ledger / invoices | providerEventId, eventType, amount, invoiceNumber | unique `providerEventId` (exactly-once) |
| `auditlogs` | Append-only history | organizationId, actorId, action, entityType, entityId, summary, metadata, requestId | `{organizationId,createdAt}`; `{organizationId,actorId,createdAt}`; `{organizationId,entityType,entityId,createdAt}` |
| `refreshsessions` | Refresh-token families | userId, familyId, **tokenHash**, expiresAt, revokedAt, replacedByHash, userAgent | unique `tokenHash`; TTL on `expiresAt` |
| `outboxevents` | Transactional outbox | organizationId, eventType, payload, publishedAt, lockedUntil, attempts, lastError | `{publishedAt,lockedUntil,createdAt}` |

## Relationships (enforced by the application)
```mermaid
erDiagram
  USER ||--o{ MEMBERSHIP : has
  ORGANIZATION ||--o{ MEMBERSHIP : has
  ORGANIZATION ||--o{ WORKSPACE : owns
  WORKSPACE ||--o{ PROJECT : groups
  PROJECT ||--o{ PROJECTMEMBERSHIP : has
  USER ||--o{ PROJECTMEMBERSHIP : joins
  PROJECT ||--o{ TASK : contains
  TASK ||--o{ TASK : "subtasks (1 level)"
  TASK ||--o{ COMMENT : has
  TASK ||--o{ ATTACHMENT : has
  USER ||--o{ NOTIFICATION : receives
  ORGANIZATION ||--|| SUBSCRIPTION : has
  ORGANIZATION ||--o{ AUDITLOG : records
```

## Integrity rules
- Task keys use an atomic `$inc` on `projects.taskSeq` inside the creating transaction, so concurrent creates never collide.
- Optimistic concurrency: tasks carry `version`; updates use `{_id, organizationId, version}` as the predicate and return **409 STALE_VERSION** on a lost race.
- Deleting a project/task removes dependent comments, attachments (and files after commit) in one transaction.
- Removing a member unassigns their open tasks and project memberships in one transaction.
- Secrets are stored only as hashes (passwords, refresh tokens, invitation and reset tokens).

## Seeding
`npm run seed` creates the demo organization "Acme Studio" with six users (one per role), two workspaces, three projects, thirteen tasks, comments and a notification.
