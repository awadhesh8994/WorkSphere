> **Superseded.** This early draft assumed PostgreSQL + Prisma. The implemented design is MongoDB + Mongoose: see `02-system-architecture.md`, `03-database-design.md`, `04-api-specification.md` and `15-implementation-notes.md`.

# Database design

Initial entities:
- User
- Organization
- Membership
- Invitation
- Workspace
- Project
- ProjectMembership (recommended when project access differs from organization access)
- Task
- Comment
- Attachment
- Subscription
- Notification
- AuditLog
- RefreshTokenSession

## Key relationships
- User has many Memberships.
- Organization has many Memberships and Workspaces.
- Workspace has many Projects.
- Project has many Tasks.
- Task has many Comments and Attachments.
- Organization has one current Subscription (subscription history can be modeled separately).
- Organization has many AuditLogs and Invitations.
- User has many Notifications and RefreshTokenSessions.

## ER diagram (Mermaid)

```mermaid
erDiagram
    USER ||--o{ MEMBERSHIP : joins
    ORGANIZATION ||--o{ MEMBERSHIP : contains
    ORGANIZATION ||--o{ INVITATION : sends
    ORGANIZATION ||--o{ WORKSPACE : owns
    WORKSPACE ||--o{ PROJECT : contains
    USER ||--o{ PROJECT : creates
    PROJECT ||--o{ TASK : contains
    USER ||--o{ TASK : assigned
    TASK ||--o{ COMMENT : has
    USER ||--o{ COMMENT : writes
    TASK ||--o{ ATTACHMENT : contains
    ORGANIZATION ||--o| SUBSCRIPTION : has
    ORGANIZATION ||--o{ AUDIT_LOG : records
    USER ||--o{ NOTIFICATION : receives
    USER ||--o{ REFRESH_TOKEN_SESSION : owns

    USER {
      uuid id PK
      string name
      string email UK
      string password_hash
      datetime created_at
    }
    ORGANIZATION {
      uuid id PK
      string name
      string slug UK
      datetime created_at
    }
    MEMBERSHIP {
      uuid id PK
      uuid organization_id FK
      uuid user_id FK
      string role
      string status
    }
    WORKSPACE {
      uuid id PK
      uuid organization_id FK
      string name
    }
    PROJECT {
      uuid id PK
      uuid organization_id FK
      uuid workspace_id FK
      uuid created_by FK
      string name
      string status
    }
    TASK {
      uuid id PK
      uuid organization_id FK
      uuid project_id FK
      uuid assignee_id FK
      string title
      string status
      string priority
      datetime due_date
    }
    COMMENT {
      uuid id PK
      uuid task_id FK
      uuid user_id FK
      string content
    }
    ATTACHMENT {
      uuid id PK
      uuid task_id FK
      string storage_key
    }
    SUBSCRIPTION {
      uuid id PK
      uuid organization_id FK
      string plan
      string status
    }
    AUDIT_LOG {
      uuid id PK
      uuid organization_id FK
      uuid actor_id FK
      string action
      string entity_type
    }
    NOTIFICATION {
      uuid id PK
      uuid user_id FK
      string type
      boolean is_read
    }
    INVITATION {
      uuid id PK
      uuid organization_id FK
      string email
      string token_hash
      string status
    }
    REFRESH_TOKEN_SESSION {
      uuid id PK
      uuid user_id FK
      string token_hash
      datetime expires_at
    }
```

## Design notes
- A user may belong to multiple organizations, so roles belong on Membership, not User.
- Tenant-owned rows should carry `organization_id`.
- Use composite uniqueness such as `(organization_id, user_id)` on Membership.
- Prefer composite foreign keys to ensure a task's project and organization agree.
- Index common filters: `(organization_id, created_at)`, `(organization_id, status)`, `(project_id, status)`, and membership lookup keys.
- Use transactions for multi-row operations such as creating an organization and its owner membership.
