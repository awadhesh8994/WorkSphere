# 02 — System Architecture

## Architecture style: modular monolith
One backend deployment with independent business modules. Modules communicate through explicit service interfaces and domain events, not arbitrary cross-module database logic. This avoids premature microservice complexity while allowing future extraction.

## Logical architecture
```mermaid
flowchart TB
  Browser[React + Vite browser app]
  Edge[HTTPS / reverse proxy]
  API[Express REST API]
  Auth[Authentication + tenant context]
  Modules[Domain modules]
  DB[(MongoDB)]
  Redis[(Redis)]
  Worker[BullMQ worker]
  Socket[Socket.IO server]
  Mail[Email provider]
  Pay[Payment provider]
  Storage[Object storage]

  Browser --> Edge --> API --> Auth --> Modules
  Modules --> DB
  Modules --> Redis
  Modules --> Socket
  Modules --> Worker --> Mail
  Modules --> Pay
  Modules --> Storage
  Socket --> Browser
```

## Request lifecycle
1. Browser sends request with session credentials.
2. Security middleware sets headers, request ID and rate limits.
3. Authentication identifies the user.
4. Tenant resolver validates active membership for requested organization.
5. Permission layer checks role, resource and action.
6. Zod validates route params, query and body.
7. Controller maps HTTP input/output.
8. Service executes business rules and transaction boundaries.
9. Service/repository code (Mongoose) performs tenant-scoped persistence; every query carries `organizationId`.
10. Domain event is recorded/published after successful commit.
11. Response is returned; realtime/background effects are delivered separately.

## Module boundaries
- auth: credentials, refresh sessions and recovery.
- users: profile and account preferences.
- organizations: tenant lifecycle and settings.
- memberships: organization roles and invitations.
- workspaces: workspace lifecycle.
- projects: project metadata and project access.
- tasks: task lifecycle, assignment and status.
- comments: task discussion.
- files: attachment metadata and signed upload/download.
- notifications: in-app notification state.
- billing: plan catalog, checkout and webhook handling.
- analytics: read models and aggregate queries.
- audit: append-only event history.

## Data flow and consistency
- MongoDB (replica set) is the source of truth.
- Redis is disposable; never rely on cache as the only copy of important data.
- Use DB transactions for multi-row invariants.
- Use an outbox pattern for reliable external side effects when needed: commit business change and outbox event together, then worker publishes event.
- Socket events are notifications of committed state, not the durable state itself.
- Background jobs must be retry-safe and idempotent.

## Scaling path
1. Start with one API and one worker process.
2. Add indexes, query profiling, pagination and caching.
3. Scale stateless API replicas behind a load balancer.
4. Use managed MongoDB (e.g. Atlas)/Redis and object storage.
5. Add queue workers independently.
6. Extract a service only when independent scaling, ownership or fault isolation justifies it.

## Architecture decision: MongoDB (replaces the original PostgreSQL proposal)
The original pack proposed PostgreSQL because the core entities (membership, organization, project, task, subscription) have strong relationships. The project owner chose **MongoDB with Mongoose**, so the implementation adapts:

- **Integrity** moves from foreign keys to (a) unique compound indexes (`{organizationId, userId}`, `{organizationId, key}`, `{organizationId, projectId, number}`), (b) `organizationId` on every tenant-owned document, and (c) service-level checks that related documents belong to the same tenant.
- **Atomicity** uses multi-document transactions (replica set required, which `docker-compose.yml` configures): organization + owner membership + subscription, invitation acceptance, task create/update + audit + outbox row, webhook idempotency + state change.
- **Defense in depth** replaces PostgreSQL RLS (which MongoDB lacks) with tenant resolution middleware, tenant-scoped repository predicates, and negative cross-tenant tests in the automated suite.
- **Trade-offs accepted:** no database-enforced referential integrity, so orphan prevention is the application's job (e.g. deleting a project deletes its tasks, comments and files in one transaction); analytics use aggregation pipelines instead of SQL.

## Architecture decision: shared schema tenancy
A shared database and shared tables reduce operational overhead for this learning product. Tenant isolation is enforced in application queries and reinforced with database constraints/RLS. Larger enterprise customers could eventually require isolated schemas or databases.
