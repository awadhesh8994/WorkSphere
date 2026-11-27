import { useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Bell, Building2, Check, ChevronsUpDown, CreditCard, FolderKanban, History, LayoutDashboard, ListChecks, LogOut, Menu as MenuIcon, Plus, Settings, UserCircle, Users, X, Layers } from "lucide-react";
import { useOrg } from "../../features/org/OrgContext";
import { useAuthMutations } from "../../features/auth/useAuth";
import { useRealtimeNotifications } from "../../features/notifications/useNotifications";
import { useMe } from "../../features/auth/useAuth";
import { api, unwrap } from "../../lib/api";
import { Avatar, Badge, IconButton, Menu, MenuItem } from "../ui";
import { cn, roleLabel } from "../../lib/format";
import GlobalSearch from "./GlobalSearch";
import NotificationBell from "./NotificationBell";

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-8 place-items-center rounded-lg bg-brand-500 text-white" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 32 32"><circle cx="16" cy="16" r="9" fill="none" stroke="currentColor" strokeWidth="3.5" /><circle cx="16" cy="16" r="3" fill="#f2a93b" /></svg>
      </span>
      <span className="font-display text-lg font-semibold">WorkSphere</span>
    </div>
  );
}

function OrgSwitcher({ close }) {
  const { org, slug } = useOrg();
  const { data } = useMe();
  const navigate = useNavigate();
  return (
    <Menu align="left" label="Switch organization" trigger={
      <button type="button" className="flex w-full items-center gap-3 rounded-card border border-line bg-surface px-3 py-2.5 text-left transition-colors hover:border-line-strong">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-50 font-display text-sm font-semibold text-brand-700">{org.name.slice(0, 2).toUpperCase()}</span>
        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{org.name}</span><span className="block text-xs text-muted">{roleLabel(org.role)}</span></span>
        <ChevronsUpDown className="size-4 text-faint" aria-hidden="true" />
      </button>}>
      <p className="px-3 pb-1 pt-2 text-xs font-semibold text-faint">Your organizations</p>
      {data.organizations.map((o) => (
        <MenuItem key={o.id} icon={o.slug === slug ? Check : Building2} onClick={() => { close?.(); navigate(`/app/${o.slug}`); }}>
          <span className="flex-1 truncate">{o.name}</span><span className="text-xs text-muted">{roleLabel(o.role)}</span>
        </MenuItem>
      ))}
      <div className="my-1 border-t border-line" />
      <MenuItem icon={Plus} onClick={() => { close?.(); navigate("/app/new"); }}>Create organization</MenuItem>
    </Menu>
  );
}

function NavItem({ to, icon: Icon, children, end, onClick, badge }) {
  return (
    <NavLink to={to} end={end} onClick={onClick}
      className={({ isActive }) => cn("flex items-center gap-3 rounded-control px-3 py-2 text-sm font-semibold transition-colors", isActive ? "bg-brand-50 text-brand-700" : "text-muted hover:bg-black/5 hover:text-ink")}>
      <Icon className="size-[18px]" aria-hidden="true" /><span className="flex-1">{children}</span>{badge}
    </NavLink>
  );
}

function Sidebar({ onNavigate }) {
  const { slug, orgId, can, org } = useOrg();
  const base = `/app/${slug}`;
  const projects = useQuery({
    queryKey: [orgId, "projects", "sidebar"],
    queryFn: async () => unwrap(await api.get(`/organizations/${orgId}/projects`, { params: { limit: 6, sortBy: "updatedAt", order: "desc" } })),
  });
  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto p-4 scroll-thin">
      <div className="hidden px-1 pt-1 lg:block"><Brand /></div>
      <OrgSwitcher close={onNavigate} />
      <nav aria-label="Main" className="space-y-1">
        <NavItem to={base} end icon={LayoutDashboard} onClick={onNavigate}>Overview</NavItem>
        <NavItem to={`${base}/my-tasks`} icon={ListChecks} onClick={onNavigate}>My tasks</NavItem>
        <NavItem to={`${base}/projects`} icon={FolderKanban} onClick={onNavigate}>Projects</NavItem>
        <NavItem to={`${base}/workspaces`} icon={Layers} onClick={onNavigate}>Workspaces</NavItem>
        <NavItem to={`${base}/members`} icon={Users} onClick={onNavigate}>Members</NavItem>
        <NavItem to={`${base}/notifications`} icon={Bell} onClick={onNavigate}>Notifications</NavItem>
      </nav>
      {projects.data?.length > 0 && (
        <div>
          <p className="px-3 pb-1 text-xs font-semibold text-faint">Recent projects</p>
          <div className="space-y-0.5">
            {projects.data.map((p) => (
              <NavLink key={p.id} to={`${base}/projects/${p.id}`} onClick={onNavigate} className={({ isActive }) => cn("flex items-center gap-2.5 rounded-control px-3 py-1.5 text-sm transition-colors", isActive ? "bg-brand-50 font-semibold text-brand-700" : "text-muted hover:bg-black/5 hover:text-ink")}>
                <span className="size-2.5 shrink-0 rounded-sm" style={{ background: p.color }} aria-hidden="true" /><span className="truncate">{p.name}</span>
              </NavLink>
            ))}
          </div>
        </div>
      )}
      {(can("audit:read") || can("billing:read") || can("org:update")) && (
        <nav aria-label="Administration" className="space-y-1">
          <p className="px-3 pb-1 text-xs font-semibold text-faint">Administration</p>
          {can("audit:read") && <NavItem to={`${base}/audit`} icon={History} onClick={onNavigate}>Audit history</NavItem>}
          {can("billing:read") && <NavItem to={`${base}/billing`} icon={CreditCard} onClick={onNavigate} badge={<Badge tone={org.planCode === "free" ? "neutral" : "brand"} className="capitalize">{org.planCode || "free"}</Badge>}>Billing</NavItem>}
          <NavItem to={`${base}/settings`} icon={Settings} onClick={onNavigate}>Settings</NavItem>
        </nav>
      )}
    </div>
  );
}

export default function AppShell() {
  const [drawer, setDrawer] = useState(false);
  const { slug, user } = useOrg();
  const { data: me } = useMe();
  const navigate = useNavigate();
  const location = useLocation();
  const { logout } = useAuthMutations();
  useRealtimeNotifications(navigate, me.organizations);

  return (
    <div className="min-h-screen bg-paper">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-control focus:bg-surface focus:px-3 focus:py-2 focus:shadow-pop">Skip to content</a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-line bg-surface lg:block"><Sidebar /></aside>

      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setDrawer(false)} aria-hidden="true" />
          <aside className="animate-pop absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-surface shadow-pop" aria-label="Navigation">
            <div className="flex items-center justify-between border-b border-line px-4 py-3"><Brand /><IconButton label="Close menu" icon={X} onClick={() => setDrawer(false)} /></div>
            <div className="h-[calc(100%-3.5rem)]"><Sidebar onNavigate={() => setDrawer(false)} /></div>
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur sm:px-6">
          <IconButton label="Open menu" icon={MenuIcon} onClick={() => setDrawer(true)} className="lg:hidden" />
          <GlobalSearch />
          <div className="ml-auto flex items-center gap-1">
            <NotificationBell slug={slug} />
            <Menu label="Account menu" trigger={<button type="button" className="ml-1 flex items-center gap-2 rounded-full p-0.5 pr-2 hover:bg-black/5"><Avatar name={user.name} color={user.avatarColor} size={34} /><span className="hidden text-sm font-semibold md:block">{user.name.split(" ")[0]}</span></button>}>
              <div className="border-b border-line px-3 py-2"><p className="text-sm font-semibold">{user.name}</p><p className="text-xs text-muted">{user.email}</p></div>
              <MenuItem icon={UserCircle} onClick={() => navigate(`/app/${slug}/account`)}>Account settings</MenuItem>
              <MenuItem icon={LogOut} onClick={() => logout.mutate(undefined, { onSettled: () => navigate("/login") })}>Sign out</MenuItem>
            </Menu>
          </div>
        </header>
        <main id="main" key={location.pathname.split("/").slice(0, 4).join("/")} className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8"><Outlet /></main>
      </div>
    </div>
  );
}
