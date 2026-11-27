# 06 — Frontend Specification

## Design goals
- Professional, responsive SaaS interface.
- Clear organization context at all times.
- Accessible navigation, forms and dialogs.
- Reusable components without over-generalizing early.
- Server state and client UI state kept separate.

## Application routes
| Route | Page |
|---|---|
| `/login` | Sign in |
| `/register` | Create account |
| `/forgot-password` | Recovery |
| `/app` | Redirect to selected organization/dashboard |
| `/app/:organizationSlug` | Organization overview |
| `/app/:organizationSlug/workspaces` | Workspace list |
| `/app/:organizationSlug/projects` | Project list |
| `/app/:organizationSlug/projects/:projectId` | Project detail / board |
| `/app/:organizationSlug/tasks/:taskId` | Task detail |
| `/app/:organizationSlug/members` | Member management |
| `/app/:organizationSlug/settings` | Organization settings |
| `/app/:organizationSlug/billing` | Subscription and billing |
| `/app/:organizationSlug/audit` | Audit history |

## Main layout
- Sidebar: organization switcher, navigation, workspace/project shortcuts.
- Top bar: breadcrumbs, search, create action, notifications and profile.
- Main content: page title, filters, content and contextual actions.
- Responsive mobile navigation.

## Feature folder pattern
```text
src/features/projects/
  api/
    projectApi.js
  components/
    ProjectCard.jsx
    ProjectForm.jsx
    ProjectFilters.jsx
  hooks/
    useProjects.js
  pages/
    ProjectsPage.jsx
    ProjectDetailsPage.jsx
  schemas/
    projectSchema.js
```

## State management
- TanStack Query: organizations, projects, tasks, members and server data.
- Zustand: sidebar state, theme, transient client-only preferences.
- Do not duplicate API data in Zustand.
- Invalidate/refetch relevant queries after mutations.
- Use optimistic updates only where rollback behavior is clear.

## API client
Create one Axios instance with a base URL from `VITE_API_BASE_URL`. Configure credentials only for the intended API origin. Centralize error mapping and refresh behavior; prevent multiple simultaneous refresh requests from causing token races.

## UI components
Buttons, inputs, selects, dialogs, dropdowns, tables, badges, avatars, skeletons, empty states, toasts, confirmation dialogs and pagination should be reusable and accessible.

## UX states
Every data page must handle loading, empty, error, success and permission-denied states. Forms must show field-level validation and prevent duplicate submission. Destructive actions require confirmation and clear feedback.

## Suggested implementation order
1. App shell and navigation.
2. Authentication forms.
3. Organization switcher and dashboard.
4. Members/invitations.
5. Project list and detail.
6. Kanban/task board.
7. Task detail/comments.
8. Notifications.
9. Billing and analytics.
