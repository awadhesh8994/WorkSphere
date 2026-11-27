import { lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Spinner } from "./components/ui";
import { setAuthLostHandler } from "./lib/api";
import { ME_KEY, useMe } from "./features/auth/useAuth";
import { OrgProvider } from "./features/org/OrgContext";
import AppShell from "./components/layout/AppShell";
import { AcceptInvitePage, ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage } from "./pages/auth/AuthPages";
import OnboardingPage from "./pages/auth/OnboardingPage";
import DevMailboxPage from "./pages/auth/DevMailboxPage";
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const MyTasksPage = lazy(() => import("./pages/MyTasksPage"));
const WorkspacesPage = lazy(() => import("./pages/WorkspacesPage"));
const ProjectsPage = lazy(() => import("./pages/ProjectsPage"));
const ProjectDetailPage = lazy(() => import("./pages/ProjectDetailPage"));
const TaskDetailPage = lazy(() => import("./pages/TaskDetailPage"));
const MembersPage = lazy(() => import("./pages/MembersPage"));
const NotificationsPage = lazy(() => import("./pages/NotificationsPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const AccountPage = lazy(() => import("./pages/AccountPage"));
const BillingPage = lazy(() => import("./pages/BillingPage"));
const CheckoutPage = lazy(() => import("./pages/BillingPage").then((m) => ({ default: m.CheckoutPage })));
const AuditPage = lazy(() => import("./pages/AuditPage"));

function FullPageSpinner() {
  return <div className="grid min-h-screen place-items-center" role="status" aria-label="Loading"><Spinner className="size-7 text-brand-500" /></div>;
}

function RequireAuth({ children }) {
  const { data, isPending } = useMe();
  const location = useLocation();
  if (isPending) return <FullPageSpinner />;
  if (!data) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  return children;
}

function AppIndex() {
  const { data } = useMe();
  if (!data.organizations.length) return <Navigate to="/app/new" replace />;
  const last = localStorage.getItem("ws:lastOrg");
  const target = data.organizations.find((o) => o.slug === last) || data.organizations[0];
  return <Navigate to={`/app/${target.slug}`} replace />;
}

function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center px-4 text-center">
      <div><p className="font-display text-6xl font-semibold text-brand-500">404</p><h1 className="mt-2 text-2xl font-semibold">That page doesn't exist</h1><p className="mt-1 text-muted">Check the address, or head back to your workspace.</p>
        <a href="/app" className="mt-5 inline-block rounded-control bg-brand-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-600">Go to WorkSphere</a></div>
    </div>
  );
}

export default function App() {
  const qc = useQueryClient();
  useEffect(() => { setAuthLostHandler(() => qc.invalidateQueries({ queryKey: ME_KEY })); }, [qc]);
  return (
    <Suspense fallback={<FullPageSpinner />}>
    <Routes>
      <Route path="/" element={<Navigate to="/app" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/invite" element={<AcceptInvitePage />} />
      <Route path="/dev/mailbox" element={<DevMailboxPage />} />

      <Route path="/app" element={<RequireAuth><AppIndex /></RequireAuth>} />
      <Route path="/app/new" element={<RequireAuth><OnboardingPage /></RequireAuth>} />
      <Route path="/app/:orgSlug" element={<RequireAuth><OrgProvider /></RequireAuth>}>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="my-tasks" element={<MyTasksPage />} />
          <Route path="workspaces" element={<WorkspacesPage />} />
          <Route path="projects" element={<ProjectsPage />} />
          <Route path="projects/:projectId" element={<ProjectDetailPage />} />
          <Route path="tasks/:taskId" element={<TaskDetailPage />} />
          <Route path="members" element={<MembersPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="account" element={<AccountPage />} />
          <Route path="billing" element={<BillingPage />} />
          <Route path="billing/checkout/:sessionId" element={<CheckoutPage />} />
          <Route path="audit" element={<AuditPage />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
    </Suspense>
  );
}
