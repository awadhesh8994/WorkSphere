# 01 — Product Requirements Document (PRD)

## 1. Product summary
WorkSphere is a multi-tenant project and team management SaaS. One deployment serves multiple customer organizations. Each organization manages its own workspaces, people, projects and tasks. Data must not leak across organizations.

## 2. Problem statement
Small and medium teams often spread work across chat, spreadsheets and disconnected task tools. WorkSphere centralizes task ownership, deadlines, status, collaboration and visibility while allowing each organization to manage its own members and access policies.

## 3. Goals
- Demonstrate end-to-end full-stack engineering.
- Support multiple organizations safely in one shared database.
- Provide usable project/task workflows.
- Demonstrate relational modeling, authorization, transactions and testing.
- Include realtime updates, asynchronous jobs and subscription lifecycle.
- Be deployable, observable and explainable in interviews.

## 4. Non-goals for the first release
- Full Jira feature parity.
- Native mobile apps.
- Complex enterprise SSO/SAML.
- Multi-region active-active deployment.
- General-purpose document editor.
- Real money movement outside a provider's approved checkout flow.
- Microservices from day one.

## 5. Personas and roles
| Persona | Needs |
|---|---|
| Organization Owner | Full control, billing, member administration and deletion/export policies |
| Admin | Organization settings, members, workspaces and projects |
| Manager | Plan work, assign tasks and review progress |
| Employee | View assigned work, update tasks and collaborate |
| Viewer | Read-only visibility into permitted projects |
| Platform Operator | Operational support; access must be restricted, justified and audited |

Roles are organization-specific. A person can be Admin in one organization and Viewer in another.

## 6. Main user journeys
### Journey A — Sign up and create an organization
1. Visitor registers with name, email and password.
2. Server normalizes email and stores an Argon2id password hash.
3. User creates an organization.
4. In one database transaction, create organization and Owner membership.
5. User lands in the organization workspace.

Acceptance: organization creation cannot leave an organization without its initial owner if the transaction fails.

### Journey B — Invite a teammate
1. Owner/Admin enters invitee email and role.
2. Server checks inviter permission and plan member limit.
3. Store a hashed, expiring invitation token.
4. Send email asynchronously.
5. Invitee accepts; server validates token and creates/activates membership.
6. Invitation token becomes unusable.

Acceptance: expired, revoked, reused and wrong-organization invitations are rejected.

### Journey C — Create and deliver a project
1. Manager creates a workspace/project.
2. Manager adds permitted project members.
3. Manager creates tasks with priority, status, assignee and due date.
4. Employee updates task and adds comments.
5. Authorized teammates receive realtime events.
6. Activity is recorded for audit/history where appropriate.

Acceptance: a user cannot assign a task to someone who is not an eligible member of the organization/project.

### Journey D — Subscribe
1. Owner chooses a plan.
2. Server creates a checkout session with the payment provider.
3. Provider sends a signed webhook.
4. Server verifies signature and processes event idempotently.
5. Subscription status and plan limits update.
6. Billing history is visible to authorized users.

Acceptance: never trust a browser redirect as proof of payment.

## 7. Functional requirements
### Identity
- Register, login, logout, refresh session, current-user endpoint.
- Forgot/reset password with single-use expiring token.
- View and revoke active sessions (later enhancement).

### Organization and membership
- Create/list/update organization.
- List members, update role, deactivate/remove member.
- Invitations with expiry and revocation.
- Transfer ownership safely.
- Organization switcher.

### Workspaces and projects
- Create, list, update and archive workspaces.
- Create, list, update, archive and delete projects according to policy.
- Project membership and visibility.
- Search, filtering, pagination and sorting.

### Tasks
- Create/update/archive tasks.
- Status: TODO, IN_PROGRESS, IN_REVIEW, DONE.
- Priority: LOW, MEDIUM, HIGH, URGENT.
- Assignee, reporter, due date, description, labels and position.
- Comments, subtasks and attachments.
- Task activity timeline.

### Realtime and notifications
- In-app notifications for assignment, mention, comment and due-date events.
- Read/unread state.
- Live updates only to authorized users.
- Email reminders through background jobs.

### Billing
- Free, Pro and Business plans as configurable catalog entries.
- Member/project/storage limits.
- Checkout, webhook processing, cancellation and plan changes.
- Invoice/receipt references from provider.
- Grace-period and past-due behavior.

### Analytics and audit
- Project/task counts and completion trends.
- Overdue tasks and workload summaries.
- Audit events for sensitive changes.
- Filters by actor, date and action.

## 8. Non-functional requirements
- Security: deny by default; least privilege; tenant isolation.
- Reliability: transactional writes for multi-step operations.
- Performance: pagination, indexes, bounded payloads and selective caching.
- Maintainability: modular code and documented API contracts.
- Accessibility: semantic HTML, keyboard navigation and visible focus.
- Observability: structured logs, request IDs and error monitoring.
- Testability: unit, integration and end-to-end test coverage for critical flows.

## 9. Release stages
- MVP: identity, organization, memberships, projects and tasks.
- Collaboration: comments, notifications and realtime events.
- SaaS: billing and plan enforcement.
- Production hardening: audit, analytics, tests, deployment and monitoring.
