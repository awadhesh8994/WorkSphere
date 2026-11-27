# 09 — Billing, Plans, Audit and Analytics

## Example plan catalogue (illustrative only)
| Plan | Example monthly price | Example limits |
|---|---:|---|
| Free | ₹0 | 5 members, 3 active projects |
| Pro | ₹999 | 25 members, 50 active projects |
| Business | ₹2,999 | 100 members, higher limits |

Prices and limits are configuration examples, not a commercial offer. Store plan definitions in configuration/database rather than scattering numeric limits throughout code.

## Billing lifecycle
1. Owner selects a plan.
2. Backend creates provider checkout session.
3. Browser redirects to provider-hosted checkout.
4. Provider sends webhook.
5. Backend verifies signature against raw request body.
6. Deduplicate provider event ID.
7. Apply subscription state transition transactionally.
8. Reconcile periodically against provider state.

Never mark a subscription paid because the browser returned to a success URL. Webhook signature verification and idempotency are mandatory.

## Subscription states
Examples: `INCOMPLETE`, `TRIALING`, `ACTIVE`, `PAST_DUE`, `CANCELED`, `UNPAID`, `EXPIRED`. Map provider-specific states to an internal state model.

## Plan enforcement
Check limits server-side when creating members, projects or storage. UI may display limits but cannot enforce them securely. Define behavior when a plan is downgraded below current usage.

## Audit events
Record events such as:
- organization settings changed
- member invited/removed/role changed
- project created/archived/deleted
- task assigned/status changed/deleted
- subscription changed

Audit records should be append-only for normal application roles. Store minimal metadata and never store credentials or payment secrets.

## Analytics
Initial dashboard metrics:
- total active projects
- tasks by status
- tasks completed over time
- overdue tasks
- workload by assignee
- project completion percentage

Define metric semantics carefully. Use tenant-scoped SQL aggregation and indexes. Cache only if measurements justify it; invalidate or expire cached aggregates after relevant writes.
