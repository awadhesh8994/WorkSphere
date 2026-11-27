# 07 — Backend Specification

## Module structure
```text
src/
  config/
    env.js
    database.js
    redis.js
  middleware/
    authenticate.js
    resolveTenant.js
    authorize.js
    validate.js
    errorHandler.js
    requestId.js
  modules/
    auth/
    users/
    organizations/
    memberships/
    invitations/
    workspaces/
    projects/
    tasks/
    comments/
    attachments/
    notifications/
    billing/
    analytics/
    audit/
  realtime/
    socketServer.js
    rooms.js
  jobs/
    queues.js
    workers/
  utils/
    ApiError.js
    asyncHandler.js
    pagination.js
  app.js
  server.js
```

## Module file pattern
```text
tasks/
  task.routes.js
  task.controller.js
  task.service.js
  task.repository.js
  task.validation.js
  task.permissions.js
```

## Responsibilities
- Routes: HTTP paths and middleware composition.
- Controller: translate HTTP request to service call and response.
- Service: business rules, permissions and transaction orchestration.
- Repository: persistence queries, always tenant-scoped.
- Validation: Zod schemas for params/query/body.
- Permissions: reusable action checks and policy helpers.

## Error handling
Use a centralized error class with safe public message, stable code and HTTP status. Log unexpected errors with request ID; return no stack trace to clients in production.

## Database access
- One Prisma client per process.
- Explicit transaction boundaries.
- Avoid N+1 queries; select only needed fields.
- Paginate list endpoints.
- Add indexes based on measured query patterns.
- Do not cache authorization decisions indefinitely.

## Configuration
Validate environment variables at process startup. Fail fast if required secrets or URLs are missing. Keep `.env` out of version control.
