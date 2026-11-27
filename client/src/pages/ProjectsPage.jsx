import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FolderKanban, Lock, Plus, Search } from "lucide-react";
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, PageHeader, Pagination, ProgressBar, Select, Skeleton } from "../components/ui";
import ProjectFormModal from "../features/projects/ProjectForm";
import { useProjects, useWorkspaces } from "../features/data";
import { useOrg } from "../features/org/OrgContext";
import { PROJECT_STATUS_LABEL, fmtDateShort } from "../lib/format";

export function ProjectCard({ p, slug }) {
  return (
    <Link to={`/app/${slug}/projects/${p.id}`} className="group block">
      <Card className="h-full p-5 transition-shadow group-hover:shadow-md">
        <div className="flex items-start justify-between gap-3">
          <span className="grid size-10 place-items-center rounded-lg text-xs font-bold text-white" style={{ background: p.color }}>{p.key.slice(0, 3)}</span>
          <div className="flex items-center gap-1.5">{p.visibility === "PRIVATE" && <Lock className="size-3.5 text-faint" aria-label="Private project" />}{p.status !== "ACTIVE" && <Badge tone={p.status === "COMPLETED" ? "ok" : p.status === "ARCHIVED" ? "warn" : "info"}>{PROJECT_STATUS_LABEL[p.status]}</Badge>}</div>
        </div>
        <h3 className="mt-3 text-lg font-semibold group-hover:text-brand-600">{p.name}</h3>
        <p className="mt-1 line-clamp-2 min-h-10 text-sm text-muted">{p.description || "No description yet."}</p>
        <div className="mt-4"><div className="mb-1.5 flex justify-between text-xs"><span className="font-semibold">{p.progress}%</span><span className="text-muted">{p.doneCount}/{p.taskCount} tasks</span></div><ProgressBar value={p.progress} color={p.color} /></div>
        <div className="mt-4 flex items-center justify-between text-xs text-muted"><span>{p.workspace?.name}</span>{p.overdueCount > 0 ? <span className="font-semibold text-danger">{p.overdueCount} overdue</span> : p.dueDate ? <span>Target {fmtDateShort(p.dueDate)}</span> : <span>{p.memberCount} people</span>}</div>
      </Card>
    </Link>
  );
}

export default function ProjectsPage() {
  const { slug, can } = useOrg();
  const [params, setParams] = useSearchParams();
  const [creating, setCreating] = useState(false);
  const q = params.get("q") || "", workspaceId = params.get("workspace") || "", status = params.get("status") || "", page = Number(params.get("page") || 1);
  const set = (k, v) => setParams((p) => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); if (k !== "page") n.delete("page"); return n; }, { replace: true });
  const workspaces = useWorkspaces();
  const projects = useProjects({ q: q || undefined, workspaceId: workspaceId || undefined, status: status || undefined, page, limit: 12, sortBy: "updatedAt", order: "desc" });
  const hasFilters = q || workspaceId || status;
  return (
    <>
      <PageHeader title="Projects" description="Everything your team is building, with live progress." actions={can("project:create") && <Button icon={Plus} onClick={() => setCreating(true)}>New project</Button>} />
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <div className="relative min-w-56 flex-1 sm:max-w-xs"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden="true" /><input aria-label="Search projects" value={q} onChange={(e) => set("q", e.target.value)} placeholder="Search by name or key" className="h-10 w-full rounded-control border border-line-strong bg-surface pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100" /></div>
        <div className="w-48"><Select aria-label="Workspace" value={workspaceId} onChange={(e) => set("workspace", e.target.value)}><option value="">All workspaces</option>{(workspaces.data || []).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</Select></div>
        <div className="w-40"><Select aria-label="Status" value={status} onChange={(e) => set("status", e.target.value)}><option value="">Not archived</option>{Object.entries(PROJECT_STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></div>
      </div>
      {projects.isPending ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-52" />)}</div>
        : projects.isError ? <ErrorState onRetry={() => projects.refetch()} />
        : projects.data.items.length === 0 ? (hasFilters ? <EmptyState icon={Search} title="No projects match" description="Try a different search or clear the filters." action={<Button variant="secondary" onClick={() => setParams({}, { replace: true })}>Clear filters</Button>} />
          : <EmptyState icon={FolderKanban} title="Create your first project" description={can("project:create") ? "Projects group tasks, people and progress. Start with one for your current focus." : "No projects are available to you yet. Ask a manager to add you to one."} action={can("project:create") && <Button icon={Plus} onClick={() => setCreating(true)}>New project</Button>} />)
        : <><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{projects.data.items.map((p) => <ProjectCard key={p.id} p={p} slug={slug} />)}</div><Pagination meta={projects.data.meta} onPage={(n) => set("page", String(n))} /></>}
      <ProjectFormModal open={creating} onClose={() => setCreating(false)} defaultWorkspaceId={workspaceId} />
    </>
  );
}
void Avatar;
