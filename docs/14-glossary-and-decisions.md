# 14 — Glossary and Architecture Decisions

## Glossary
- **SaaS:** Software delivered as a hosted service.
- **Tenant:** A customer organization using the shared application.
- **Multi-tenancy:** Serving multiple tenants while isolating their data.
- **RBAC:** Role-Based Access Control.
- **IDOR/BOLA:** Accessing an object without proper object-level authorization.
- **ORM:** Object-Relational Mapper.
- **Index plan:** The set of unique and query indexes declared on the Mongoose schemas.
- **Outbox:** A collection of events written in the same transaction as the change that caused them.
- **Cache:** Temporary copy used to reduce repeated work.
- **Queue:** Durable/managed work list for asynchronous processing.
- **Idempotency:** Repeating an operation does not create duplicate effects.
- **Webhook:** Provider-initiated HTTP event callback.
- **Outbox pattern:** Persist an event with a business transaction, then publish it asynchronously.
- **CI/CD:** Continuous Integration and Continuous Delivery/Deployment.

## Architecture decision records

### ADR-001: Modular monolith first
Decision: one backend deployable with clear modules.
Reason: lower operational complexity and easier individual development.
Trade-off: modules need disciplined boundaries to avoid becoming tangled.

### ADR-002: MongoDB with Mongoose (supersedes the original PostgreSQL decision)
Decision: relational database.
Reason: core entities have relationships and strong integrity requirements.
Trade-off: referential integrity is enforced by the application and indexes, not the database; transactions require a replica set.

### ADR-003: Shared-table tenancy
Decision: shared database with `organizationId` on every tenant-owned document and layered application checks (no RLS in MongoDB).
Reason: cost-effective and practical for a portfolio SaaS.
Trade-off: every query and relation must preserve tenant context.

### ADR-004: JavaScript across frontend/backend
Decision: use JavaScript initially.
Reason: align with existing React/Node familiarity and focus on engineering concepts.
Trade-off: add JSDoc, Zod validation and lint rules to improve correctness; TypeScript can be adopted later.

### ADR-005: TanStack Query + Zustand
Decision: server state in TanStack Query, small client state in Zustand.
Reason: avoid duplicate sources of truth and unnecessary global state.

### ADR-006: Redis is not the source of truth
Decision: MongoDB owns durable business state.
Reason: cache/queue data can expire or be rebuilt; important records must remain durable.
