import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis, Area, AreaChart } from "recharts";
import { ArrowRight, FolderKanban, Plus, Sparkles } from "lucide-react";
import { Avatar, Button, Card, DueLabel, EmptyState, ErrorState, PageHeader, PriorityBadge, ProgressBar, Skeleton, Stat } from "../components/ui";
import { api, unwrap } from "../lib/api";
import { STATUSES, fmtDateShort } from "../lib/format";
import { useMyTasks, useProjects, useWorkspaces } from "../features/data";
import { useOrg } from "../features/org/OrgContext";
import { ProjectCard } from "./ProjectsPage";

const greeting = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };

export default function DashboardPage() {
  const { orgId, slug, user, can, org } = useOrg();
  const mine = useMyTasks();
  const projects = useProjects({ limit: 6, sortBy: "updatedAt", order: "desc" });
  const workspaces = useWorkspaces();
  const analytics = useQuery({ queryKey: [orgId, "analytics", 30], enabled: can("analytics:read"), queryFn: async () => unwrap(await api.get(`/organizations/${orgId}/analytics/overview`, { params: { days: 30 } })) });

  const focus = (mine.data || []).slice(0, 5);
  const overdue = (mine.data || []).filter((t) => t.dueAt && new Date(t.dueAt) < new Date()).length;
  const empty = workspaces.data && workspaces.data.length === 0 && projects.data?.items.length === 0;

  return (
    <>
      <PageHeader title={`${greeting()}, ${user.name.split(" ")[0]}`} description={mine.data ? (focus.length ? `You have ${mine.data.length} open ${mine.data.length === 1 ? "task" : "tasks"}${overdue ? `, ${overdue} overdue` : ""}.` : "You're all caught up. Nothing is assigned to you right now.") : undefined} />

      {empty && (
        <Card className="mb-6 flex flex-wrap items-center gap-4 border-brand-100 bg-brand-50 p-5">
          <Sparkles className="size-8 text-brand-500" aria-hidden="true" />
          <div className="min-w-60 flex-1"><h2 className="font-sans text-base font-semibold">Set up {org.name} in two steps</h2><p className="text-sm text-muted">Create a workspace for your team, then add a project and invite people to work in it.</p></div>
          <Link to={`/app/${slug}/workspaces`}><Button icon={Plus}>Create a workspace</Button></Link>
        </Card>)}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="space-y-6">
          {can("analytics:read") && (
            analytics.isPending ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-24" />)}</div>
              : analytics.isError ? <ErrorState message="We couldn't load analytics." onRetry={() => analytics.refetch()} />
              : <Analytics data={analytics.data} />)}

          <section aria-labelledby="recent-projects">
            <div className="mb-3 flex items-center justify-between"><h2 id="recent-projects" className="text-lg font-semibold">Recent projects</h2><Link to={`/app/${slug}/projects`} className="flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline">All projects<ArrowRight className="size-4" aria-hidden="true" /></Link></div>
            {projects.isPending ? <div className="grid gap-4 sm:grid-cols-2"><Skeleton className="h-48" /><Skeleton className="h-48" /></div>
              : projects.data.items.length === 0 ? <EmptyState icon={FolderKanban} title="No projects yet" description="Projects you can access will show up here." />
              : <div className="grid gap-4 sm:grid-cols-2">{projects.data.items.slice(0, 4).map((p) => <ProjectCard key={p.id} p={p} slug={slug} />)}</div>}
          </section>
        </div>

        <aside aria-labelledby="focus" className="space-y-3">
          <div className="flex items-center justify-between"><h2 id="focus" className="text-lg font-semibold">Your focus</h2><Link to={`/app/${slug}/my-tasks`} className="text-sm font-semibold text-brand-600 hover:underline">See all</Link></div>
          <Card className="divide-y divide-line">
            {mine.isPending ? <div className="space-y-3 p-4"><Skeleton className="h-12" /><Skeleton className="h-12" /></div>
              : focus.length === 0 ? <p className="p-6 text-center text-sm text-muted">Tasks assigned to you will appear here, ordered by due date.</p>
              : focus.map((t) => (
                <Link key={t.id} to={`/app/${slug}/tasks/${t.id}`} className="block px-4 py-3 hover:bg-paper">
                  <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-faint">{t.key}</span><PriorityBadge priority={t.priority} compact /></div>
                  <p className="mt-0.5 text-sm font-semibold">{t.title}</p>
                  <div className="mt-1 flex items-center justify-between"><span className="text-xs text-muted">{t.project?.name}</span><DueLabel dueAt={t.dueAt} status={t.status} /></div>
                </Link>))}
          </Card>
        </aside>
      </div>
    </>
  );
}

function Analytics({ data }) {
  const { totals, tasksByStatus, completedOverTime, workload, projectProgress } = data;
  const statusData = STATUSES.map((s) => ({ name: s.label, value: tasksByStatus[s.value], color: s.color }));
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Active projects" value={totals.activeProjects} />
        <Stat label="Open tasks" value={totals.open} hint={`${totals.tasks} in total`} />
        <Stat label="Overdue" value={totals.overdue} tone={totals.overdue ? "danger" : undefined} hint={totals.overdue ? "Needs attention" : "Nothing late"} />
        <Stat label="Completion rate" value={`${totals.completionRate}%`} tone="ok" hint={`${totals.completed} tasks done`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="font-sans text-base font-semibold">Tasks completed, last 30 days</h3>
          <div className="mt-4 h-56" role="img" aria-label="Area chart of tasks completed per day over the last 30 days">
            <ResponsiveContainer><AreaChart data={completedOverTime} margin={{ left: -20, right: 4, top: 4 }}>
              <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#0f7b8a" stopOpacity={0.25} /><stop offset="100%" stopColor="#0f7b8a" stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid stroke="#e4e7ee" vertical={false} /><XAxis dataKey="date" tickFormatter={(d) => fmtDateShort(d)} tick={{ fontSize: 11, fill: "#667085" }} interval={6} tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#667085" }} tickLine={false} axisLine={false} />
              <Tooltip labelFormatter={(d) => fmtDateShort(d)} formatter={(v) => [v, "Completed"]} contentStyle={{ borderRadius: 8, border: "1px solid #e4e7ee" }} />
              <Area type="monotone" dataKey="completed" stroke="#0f7b8a" strokeWidth={2} fill="url(#g)" />
            </AreaChart></ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-5">
          <h3 className="font-sans text-base font-semibold">Tasks by status</h3>
          <div className="mt-4 h-56" role="img" aria-label={`Bar chart of tasks by status: ${statusData.map((s) => `${s.name} ${s.value}`).join(", ")}`}>
            <ResponsiveContainer><BarChart data={statusData} layout="vertical" margin={{ left: 12, right: 16 }}>
              <CartesianGrid stroke="#e4e7ee" horizontal={false} /><XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "#667085" }} tickLine={false} axisLine={false} />
              <YAxis type="category" dataKey="name" width={88} tick={{ fontSize: 12, fill: "#172033" }} tickLine={false} axisLine={false} />
              <Tooltip cursor={{ fill: "#f6f7fb" }} contentStyle={{ borderRadius: 8, border: "1px solid #e4e7ee" }} />
              <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={22}>{statusData.map((s) => <Cell key={s.name} fill={s.color} />)}</Bar>
            </BarChart></ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-5">
          <h3 className="font-sans text-base font-semibold">Workload by person</h3>
          <p className="text-sm text-muted">Open tasks, with overdue ones highlighted.</p>
          <ul className="mt-4 space-y-3">{workload.length === 0 ? <li className="text-sm text-muted">No open tasks.</li> : workload.slice(0, 6).map((w) => {
            const max = Math.max(...workload.map((x) => x.open));
            return <li key={w.userId || "none"} className="flex items-center gap-3"><Avatar name={w.name} color={w.avatarColor || "#98a2b3"} size={28} /><div className="min-w-0 flex-1"><div className="mb-1 flex justify-between text-sm"><span className="truncate font-medium">{w.name}</span><span className="text-muted">{w.open} open{w.overdue > 0 && <span className="font-semibold text-danger"> · {w.overdue} late</span>}</span></div><ProgressBar value={(w.open / max) * 100} color={w.overdue ? "var(--color-warn)" : "var(--color-brand-500)"} /></div></li>;
          })}</ul>
        </Card>
        <Card className="p-5">
          <h3 className="font-sans text-base font-semibold">Project progress</h3>
          <ul className="mt-4 space-y-3">{projectProgress.length === 0 ? <li className="text-sm text-muted">No projects with tasks yet.</li> : projectProgress.slice(0, 6).map((p) => (
            <li key={p.projectId}><div className="mb-1 flex justify-between text-sm"><span className="font-medium">{p.name}</span><span className="text-muted">{p.percent}% · {p.done}/{p.total}</span></div><ProgressBar value={p.percent} color={p.color} /></li>))}</ul>
        </Card>
      </div>
    </div>
  );
}
