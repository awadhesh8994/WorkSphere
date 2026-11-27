# 10 — Testing and Quality Strategy

## Testing pyramid
1. Unit tests: permission functions, validation, services and utility logic.
2. Integration tests: Express routes with a test database and controlled dependencies.
3. Database tests: constraints, transactions and tenant isolation.
4. End-to-end tests: critical browser workflows.
5. Load/security checks: selected endpoints and authorization boundaries.

## Essential test scenarios
### Authentication
- Registration normalizes email.
- Duplicate email is rejected.
- Password is never returned.
- Invalid credentials do not reveal whether an account exists.
- Refresh rotation and revocation work.

### Multi-tenancy
- Tenant A member cannot read Tenant B project by ID.
- Tenant A member cannot update/delete Tenant B task.
- Cross-tenant assignee IDs are rejected.
- A user with different roles in two organizations gets the correct permissions in each.
- RLS blocks access when application query scoping is accidentally omitted.

### Membership and RBAC
- Employee cannot change own role.
- Admin cannot perform Owner-only billing/ownership operations.
- Viewer cannot mutate projects or tasks.
- Invitation token is single-use and expires.

### Projects and tasks
- Task cannot reference a project in another organization.
- Due dates and status transitions are validated.
- Concurrent updates have defined behavior.
- Pagination and filters are bounded.

### Billing and jobs
- Invalid webhook signature is rejected.
- Duplicate webhook event is processed once.
- Retry-safe job does not send duplicate side effects where deduplication is required.

## Quality gates
Before merging:
- formatting/linting passes
- unit and integration tests pass
- frontend production build passes
- no secrets committed
- migrations reviewed
- tenant isolation tests pass
- API docs updated

## Suggested commands (to be added as scripts)
```bash
npm test
npm run build
```
Add ESLint and Prettier configuration during the implementation phase.
