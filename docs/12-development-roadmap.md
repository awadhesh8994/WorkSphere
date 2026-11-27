# 12 — Development Roadmap

Suggested individual learning schedule: approximately 10–12 weeks, depending on available hours and debugging time. The sequence matters more than the exact calendar.

| Phase | Scope | Deliverable |
|---|---|---|
| 0 | Tooling, repo and architecture | Running frontend/API and Docker dependencies |
| 1 | Mongoose schemas and indexes | Collections, unique indexes, seed |
| 2 | Authentication | Register/login/refresh/logout/current user |
| 3 | Organizations and tenancy | Organization creation, membership and tenant guards |
| 4 | RBAC and invitations | Role policies and invitation lifecycle |
| 5 | Workspaces and projects | CRUD, membership and filters |
| 6 | Tasks and comments | Task board, assignments, comments and history |
| 7 | Realtime | Authorized Socket.IO events |
| 8 | Redis and jobs | Email/reminder queues and retry behavior |
| 9 | Billing | Plans, checkout, signed webhooks and limits |
| 10 | Audit and analytics | Activity history and dashboard metrics |
| 11 | Quality and deployment | Tests, Docker images, CI/CD and cloud deployment |

## Definition of done for every feature
- Data model and migration reviewed.
- Input validation implemented.
- Permission and tenant checks implemented server-side.
- Success and error responses documented.
- Unit/integration tests added.
- UI handles loading, empty, error and success states.
- Logging does not expose secrets.
- README/API docs updated.
- Feature demonstrated locally.

## First milestone checklist
- [ ] Node.js LTS, Git and Docker Desktop installed.
- [ ] Repository opened in VS Code.
- [ ] MongoDB container healthy (replica set initiated).
- [ ] Redis container running.
- [ ] Frontend starts at port 5173.
- [ ] API health check returns success on port 5000.
- [ ] `.env` is ignored by Git.
- [ ] Initial commit created.

## Git commit style
Examples:
- `chore: initialize monorepo`
- `feat(auth): add registration endpoint`
- `feat(tenancy): enforce organization membership`
- `test(tasks): cover cross-tenant access`
- `docs(api): document project endpoints`
