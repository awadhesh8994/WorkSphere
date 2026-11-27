# 08 — Realtime and Background Jobs

## Socket.IO use cases
- Task assigned or reassigned.
- Task status changed.
- Comment added or mention created.
- Project activity update.
- Notification received.

## Connection security
- Authenticate socket handshake using the same trusted session mechanism as HTTP.
- Validate organization membership before joining organization rooms.
- Validate project access before joining project rooms.
- Never let a client join arbitrary room names without server authorization.
- Re-check permissions for sensitive event subscriptions.
- In multi-instance deployment, configure a compatible Socket.IO adapter (e.g. Redis adapter).

## Event naming
Examples:
- `task.created`
- `task.updated`
- `task.assigned`
- `comment.created`
- `notification.created`

Use versioned, documented event payloads. Do not broadcast secrets or unnecessary personal data.

## Background jobs with BullMQ
Queues:
- `email`: invitations, password recovery, notifications.
- `reminders`: due-date reminders.
- `exports`: reports and data exports.
- `billing`: provider reconciliation tasks where appropriate.

## Job reliability
- Jobs must be idempotent.
- Use bounded retries with exponential backoff.
- Send permanently failing jobs to a failed-job workflow.
- Track attempts and job IDs.
- Do not put secrets or full sensitive records in queue payloads.
- Store durable business state in MongoDB; Redis queue state is operational infrastructure.

## Transactional outbox
For important events, write the business update and outbox row in one MongoDB transaction. A worker publishes the event and marks it delivered. This reduces the chance of committing a task update but losing its notification because the process crashed.
