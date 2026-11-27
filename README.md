# WorkSphere

A multi-tenant work-management platform: organizations, workspaces, projects, a Kanban board, tasks with comments and files, live notifications, role-based access, plans and billing, audit history and analytics.

**Stack:** React 19 · Vite · Tailwind CSS 4 · TanStack Query · React Hook Form + Zod · Sonner (toast notifications) · Recharts · Socket.IO · Node.js 22 · Express 5 · **MongoDB 7+ with Mongoose** · optional Redis + BullMQ.

## Quick start

You need Node.js 22+ and MongoDB running as a **replica set** (transactions require it). Docker is the easiest way:

```bash
npm install
cp server/.env.example server/.env        # edit the four secrets for anything beyond local use
docker compose up -d                       # MongoDB (replica set) + Redis
npm run seed                               # demo organization and users
npm run dev                                # API on :5000, web app on :5173
```

Open http://localhost:5173 and sign in with any demo account (password `Password@123`):

| Role | Email | Can |
|---|---|---|
| Owner | owner@acme.test | everything, including billing and deletion |
| Admin | admin@acme.test | members, projects, settings, audit |
| Manager | manager@acme.test | plan work, analytics, project members |
| Employee | employee@acme.test | work on assigned/own tasks, comment |
| Viewer | viewer@acme.test | read-only |

No Docker? Install MongoDB locally, start it with `mongod --replSet rs0`, run `rs.initiate()` once in `mongosh`, and keep the default `MONGODB_URI`. Redis is optional: without `REDIS_URL`, background jobs run inside the API process.

**Development conveniences** (disabled in production): emails are shown at http://localhost:5173/dev/mailbox when no SMTP server is configured (invitations and password resets), and a payment simulator lets the owner try upgrades.

## Deploy to Render

The `render.yaml` Blueprint creates the API and web services. MongoDB is external:

1. Create a MongoDB Atlas cluster and database user, then copy its Node.js connection string for the `worksphere` database.
2. In Atlas Network Access, allow the Render service's outbound IP addresses. Keep database credentials private.
3. In Render, create a Blueprint from this repository's `main` branch and set the `MONGODB_URI` prompted for the API service.
4. The default web URL is `https://worksphere-web.onrender.com`. If Render assigns a different URL, or after adding a custom domain, update the API service's `CLIENT_URL` to that exact HTTPS origin.
5. Test `https://<your-web-host>/api/v1/health`, then register a new account. Do not run the demo seed in production.

The Blueprint uses Render's free web-service plan. Free services can sleep when idle, and their local filesystem is ephemeral; uploaded files will not persist across restarts. For persistent uploads, use a paid persistent disk mounted at `/data/uploads` or configure durable object storage. Configure SMTP environment variables on the API service to send password-reset and invitation emails. Billing remains simulated.

## What you get

- **Sign-in:** registration, login, refresh-token rotation with reuse detection, password reset, change password, device list.
- **Organizations:** create or join several, switch between them, roles per organization, invitations (single-use, 7 days), ownership transfer.
- **Projects:** workspaces, projects with private/organization visibility, project members, progress, CSV export.
- **Tasks:** drag-and-drop board, list view, filters, subtasks, labels, due dates, priorities, assignment rules, conflict detection when two people edit at once.
- **Collaboration:** comments with @mentions, file attachments, activity timeline.
- **Notifications:** toast popups, a bell with unread count, a full inbox, live updates over WebSockets, optional email, due-date reminders.
- **Admin:** plans with enforced limits, invoices, audit history with filters, analytics dashboard.
- **Quality:** responsive layout, keyboard-accessible menus and dialogs, loading/empty/error states everywhere, light theme.

## Scripts

| Command | Does |
|---|---|
| `npm run dev` | API + web with reload |
| `npm test` | 41 backend integration tests against a real MongoDB replica set |
| `npm run build` | Production frontend build |
| `npm run seed` | Demo data (skips if it already exists) |
| `npm run worker --workspace server` | Standalone job worker (needs Redis; run the API with `RUN_WORKERS=false`) |
| `docker compose --profile full up --build` | API + worker + web behind nginx on :8080 |

Tests use `TEST_MONGODB_URI` (default `mongodb://127.0.0.1:27017/worksphere_test?replicaSet=rs0&directConnection=true`) and drop that database.

## Project layout

```
server/src
  config/        validated env, database, redis, RBAC matrix, plan catalogue
  middleware/    authenticate, resolveTenant, project/task loaders, validate, security, errors
  models/        16 Mongoose models with the index plan
  modules/       auth, organizations (+members, invitations), workspaces, projects, tasks,
                 comments, attachments, notifications (+outbox), billing, analytics, audit, search
  realtime/      authenticated Socket.IO server and rooms
  jobs/          queue abstraction (BullMQ or in-process), email, workers
client/src
  components/    ui kit, app shell, notification bell, global search
  features/      auth, org context, data hooks, task and project forms, notifications
  pages/         one file per screen
docs/            specification set (updated for MongoDB) + 15-implementation-notes.md
```

## Security highlights
Argon2id passwords · HttpOnly SameSite cookies · hashed refresh/invite/reset tokens · CSRF header + origin check · Helmet, CORS allow-list, rate limits · Zod validation on every input · tenant resolved server-side from verified membership (non-members see 404) · every tenant query scoped by `organizationId` · signed, expiring file URLs with magic-byte validation · HMAC-verified, idempotent webhooks · append-only audit log · production refuses placeholder secrets.

## Honest notes
- **Billing is simulated.** The webhook path (signature, replay window, idempotency, transactional state change) is real; the payment provider is not.
- **Docker images, the CI workflow, the Redis/BullMQ path and the S3 driver were written but not run** in the environment this was built in (no Docker daemon or Redis available there). The database, API, realtime, file upload and UI were exercised against a real MongoDB 8 replica set.
- Browser flows were verified manually with Playwright (sign-in, role gating, drag-and-drop, live mention notification, file upload, mobile menu); those scripts are not part of the committed test suite.

See `docs/15-implementation-notes.md` for decisions, limits and next steps, and `docs/04-api-specification.md` for the API.
