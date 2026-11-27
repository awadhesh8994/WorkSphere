> **Superseded.** This early draft assumed PostgreSQL + Prisma. The implemented design is MongoDB + Mongoose: see `02-system-architecture.md`, `03-database-design.md`, `04-api-specification.md` and `15-implementation-notes.md`.

# WorkSphere System Architecture

## Architecture style
Start with a **modular monolith**: one deployable backend, separated into business modules. This keeps local development and deployment manageable while preserving clear boundaries. Extract services only when a demonstrated scaling or ownership need justifies it.

## Request flow
1. React sends an HTTPS request to the Express API.
2. Authentication middleware verifies the user/session.
3. Tenant context is resolved from trusted server-side membership data.
4. Authorization checks the requested action and resource.
5. Validation checks request parameters and body.
6. Service layer applies business rules.
7. Repository/Prisma layer accesses PostgreSQL.
8. Domain events trigger notifications/jobs where needed.
9. Socket.IO delivers authorized realtime events.

## Components
- **React/Vite:** UI, routes, forms and user interactions.
- **TanStack Query:** server-state fetching, caching and invalidation.
- **Zustand:** small client-only state such as UI preferences.
- **Express:** REST API, middleware and module routing.
- **PostgreSQL:** durable relational data.
- **Prisma:** schema, migrations and typed database access.
- **Redis:** cache, rate-limit support and BullMQ backend.
- **BullMQ:** asynchronous email and reminder jobs.
- **Socket.IO:** realtime updates; room membership must be authorized server-side.
- **Docker:** reproducible local dependencies.
- **GitHub Actions:** lint/test/build pipeline (to be added).
- **AWS:** future production hosting, object storage and managed database/cache.

## Multi-tenancy
Use a shared database and shared tables with logical tenant isolation. Tenant-owned records carry `organization_id`. Never trust an organization ID merely because the browser sent it. Verify active membership and permissions on every request. Use tenant-scoped queries, composite foreign keys where appropriate, and PostgreSQL Row-Level Security as defense in depth.

## Security principles
- Passwords: Argon2id hashes; never store plaintext.
- Sessions: short-lived access tokens and revocable refresh-token sessions.
- Cookies: secure, HttpOnly, SameSite settings in production.
- Validate all inputs with Zod.
- Apply rate limits to authentication and sensitive endpoints.
- Use least-privilege authorization.
- Keep secrets out of Git.
- Record security-relevant actions in append-only audit events.
- Test cross-tenant access attempts explicitly.
