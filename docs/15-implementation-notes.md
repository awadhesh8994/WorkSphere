# 15 — Implementation Notes

This document records what was built, behaviors the specification left open, and honest limits.

## Scope delivered
Authentication with refresh rotation · organizations and tenancy · RBAC and invitations · workspaces and projects (private/org visibility, project members) · tasks (board, list, subtasks, labels, due dates, optimistic locking) · comments with @mentions · attachments · realtime · notifications (in-app, live toasts, email) · background jobs and reminders · simulated billing with plan enforcement · audit log · analytics · global search · CSV export · seed data · Docker, CI, tests.

## Decisions on behaviors the spec left open
| Topic | Decision |
|---|---|
| Employee task editing | Employees edit tasks they reported or are assigned to; Managers and above edit any |
| Assignees | Active, non-viewer members who can see the project |
| Private projects | Visible only to Owners/Admins and explicit project members; others get 404 |
| Downgrade below usage | Existing data is kept and stays editable; adding more members/projects/files is blocked (HTTP 402) |
| Failed payment | `PAST_DUE` keeps paid limits for 7 days, then limits fall back to Free |
| Cancel | Plan stays active until the period ends, then expires to Free (maintenance job) |
| Invitation | Single use, 7 days, bound to the invited email, token stored only as a hash |
| Project key | 2–6 characters, unique per organization, immutable after creation |
| Concurrent task edits | Version check; the loser gets 409 `STALE_VERSION` and the UI refreshes |
| Subtasks | One level only |

## What is simulated or optional
- **Payments:** there is no real provider. The server verifies HMAC-signed webhooks, deduplicates by event id, and applies state transactionally, exactly as it would for a real provider. A development-only endpoint plays the provider's role. Replacing it means adding a provider's checkout creation and its signature scheme in `billing.service.js`.
- **Redis/BullMQ:** optional. Without `REDIS_URL` jobs run in-process with the same retry/backoff behavior. With Redis, BullMQ queues and a separate worker (`npm run worker`) are used. Multi-instance Socket.IO would additionally need the Redis adapter (not included).
- **Email:** without SMTP the API captures emails in memory and shows them at `/dev/mailbox` (development only).
- **S3 storage:** a driver exists behind the storage interface but is **untested**. Local disk is the tested default; uploads proxy through the API and use short-lived signed URLs.

## Known limitations and next steps
- No email verification step on registration.
- Attachments are scanned only by type/size/signature, not by antivirus.
- Notification preferences are a single email on/off switch.
- Analytics are computed live; add caching only if measurements justify it.
- Browser end-to-end tests were run manually with Playwright; they are not committed as a CI suite.
