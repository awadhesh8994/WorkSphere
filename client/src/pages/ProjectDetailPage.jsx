import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Archive, ArchiveRestore, Download, KanbanSquare, List, MoreHorizontal, Pencil, Plus, Search, Trash2, UserPlus, Users, X } from "lucide-react";
import { Avatar, AvatarStack, Badge, Button, ConfirmDialog, DueLabel, EmptyState, Menu, MenuItem, PageHeader, PriorityBadge, ProgressBar, QueryBoundary, Select, Skeleton, StatusPill, Tabs, Input } from "../components/ui";
import TaskCard from "../features/tasks/TaskCard";
import TaskFormModal from "../features/tasks/TaskForm";
import ProjectFormModal from "../features/projects/ProjectForm";
import { api, errorMessage, parseError, unwrap } from "../lib/api";
import { joinProject, getSocket } from "../lib/socket";
import { PRIORITIES, PROJECT_STATUS_LABEL, STATUSES, cn } from "../lib/format";
import { canWriteInProject } from "../lib/permissions";
import { invalidateOrg, useAction, useMembers, useProject, useProjectMembers, useProjectTasks } from "../features/data";
import { useOrg } from "../features/org/OrgContext";

export default function ProjectDetailPage() {
  const { projectId } = useParams();
  const project = useProject(projectId);
  return <QueryBoundary query={project} skeleton={<div className="space-y-4"><Skeleton className="h-10 w-72" /><div className="grid gap-4 md:grid-cols-4"><Skeleton className="h-64" /><Skeleton className="h-64" /><Skeleton className="h-64" /><Skeleton className="h-64" /></div></div>}>{(p) => <ProjectView project={p} />}</QueryBoundary>;
}

function ProjectView({ project }) {
  const { orgId, slug, role, can, user } = useOrg();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [tab, setTab] = useState("board");
  const [taskModal, setTaskModal] = useState(null);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [filters, setFilters] = useState({ q: "", assignee: "", priority: "" });
  const tasks = useProjectTasks(project.id);
  const members = useProjectMembers(project.id);
  const canWrite = can("task:create") && canWriteInProject(role, project.myAccessLevel) && !project.archivedAt;

  // Realtime: join the project room (server re-checks access) and refresh when teammates change things.
  useEffect(() => {
    const leave = joinProject(orgId, project.id);
    const s = getSocket();
    const refresh = (p) => {
      if (p?.actorId === user.id) return;
      invalidateOrg(qc, orgId, ["tasks", project.id], ["project", project.id], ["task"]);
    };
    const events = ["task.created", "task.updated", "task.deleted", "comment.created"];
    events.forEach((e) => s.on(e, refresh));
    return () => { events.forEach((e) => s.off(e, refresh)); leave(); };
  }, [orgId, project.id, qc, user.id]);

  const filtered = useMemo(() => (tasks.data || []).filter((t) =>
    (!filters.q || `${t.key} ${t.title}`.toLowerCase().includes(filters.q.toLowerCase())) &&
    (!filters.assignee || (filters.assignee === "unassigned" ? !t.assigneeId : t.assigneeId === filters.assignee)) &&
    (!filters.priority || t.priority === filters.priority)), [tasks.data, filters]);

  const del = useAction(() => api.delete(`/projects/${project.id}`), { success: "Project deleted", invalidate: ["projects", "workspaces"], onSuccess: () => navigate(`/app/${slug}/projects`) });
  const setStatus = useAction((status) => api.patch(`/projects/${project.id}`, { status }), { success: (_d, s) => (s === "ARCHIVED" ? "Project archived" : "Project updated"), invalidate: ["projects", "project"], onSuccess: () => setConfirm(null) });

  const exportCsv = async () => {
    try {
      const res = await api.get(`/projects/${project.id}/export.csv`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a"); a.href = url; a.download = `${project.key}-tasks.csv`; a.click(); URL.revokeObjectURL(url);
    } catch (e) { toast.error(errorMessage(e)); }
  };

  const projectMembers = members.data || [];
  return (
    <>
      <PageHeader crumbs={[{ label: "Projects", to: `/app/${slug}/projects` }, { label: project.name }]}
        title={<span className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-lg text-xs font-bold text-white" style={{ background: project.color }}>{project.key.slice(0, 3)}</span>{project.name}</span>}
        description={project.description || undefined}
        actions={<>
          <AvatarStack people={projectMembers} />
          {project.archivedAt ? <Badge tone="warn">Archived</Badge> : project.status !== "ACTIVE" && <Badge tone="info">{PROJECT_STATUS_LABEL[project.status]}</Badge>}
          {canWrite && <Button icon={Plus} onClick={() => setTaskModal({ status: "TODO" })}>New task</Button>}
          {(can("project:update") || can("analytics:read") || can("project:delete")) && (
            <Menu label="Project actions" trigger={<span className="grid size-10 place-items-center rounded-control border border-line-strong bg-surface text-muted hover:bg-paper"><MoreHorizontal className="size-5" /></span>}>
              {can("project:update") && <MenuItem icon={Pencil} onClick={() => setEditing(true)}>Edit project</MenuItem>}
              {can("analytics:read") && <MenuItem icon={Download} onClick={exportCsv}>Export tasks (CSV)</MenuItem>}
              {can("project:update") && (project.archivedAt ? <MenuItem icon={ArchiveRestore} onClick={() => setStatus.mutate("ACTIVE")}>Restore project</MenuItem> : <MenuItem icon={Archive} onClick={() => setConfirm("archive")}>Archive project</MenuItem>)}
              {can("project:delete") && <MenuItem icon={Trash2} danger onClick={() => setConfirm("delete")}>Delete project</MenuItem>}
            </Menu>)}
        </>} />

      <div className="mb-5 flex items-center gap-4 rounded-card border border-line bg-surface p-4 shadow-card">
        <div className="flex-1"><div className="mb-1.5 flex justify-between text-sm"><span className="font-semibold">{project.progress}% complete</span><span className="text-muted">{project.doneCount} of {project.taskCount} tasks done{project.overdueCount > 0 && <span className="font-semibold text-danger"> · {project.overdueCount} overdue</span>}</span></div><ProgressBar value={project.progress} color={project.color} /></div>
      </div>

      <Tabs value={tab} onChange={setTab} tabs={[{ value: "board", label: "Board", icon: KanbanSquare }, { value: "list", label: "List", icon: List }, { value: "members", label: "People", icon: Users, count: projectMembers.length }]} />

      {tab !== "members" && (
        <div className="my-4 flex flex-wrap items-end gap-3">
          <div className="relative min-w-52 flex-1 sm:max-w-xs"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden="true" /><input aria-label="Filter tasks" value={filters.q} onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))} placeholder="Filter tasks" className="h-10 w-full rounded-control border border-line-strong bg-surface pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100" /></div>
          <div className="w-44"><Select aria-label="Assignee" value={filters.assignee} onChange={(e) => setFilters((f) => ({ ...f, assignee: e.target.value }))}><option value="">All assignees</option><option value="unassigned">Unassigned</option>{projectMembers.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}</Select></div>
          <div className="w-40"><Select aria-label="Priority" value={filters.priority} onChange={(e) => setFilters((f) => ({ ...f, priority: e.target.value }))}><option value="">All priorities</option>{PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select></div>
          {(filters.q || filters.assignee || filters.priority) && <Button variant="ghost" icon={X} onClick={() => setFilters({ q: "", assignee: "", priority: "" })}>Clear</Button>}
        </div>
      )}

      <div className="mt-4">
        {tab === "members" ? <ProjectMembersPanel project={project} members={projectMembers} canManage={can("project:members")} />
          : <QueryBoundary query={tasks} skeleton={<div className="grid gap-4 md:grid-cols-4"><Skeleton className="h-64" /><Skeleton className="h-64" /><Skeleton className="h-64" /><Skeleton className="h-64" /></div>}>
            {() => (tab === "board"
              ? <Board project={project} tasks={filtered} all={tasks.data} canWrite={canWrite} slug={slug} onAdd={(status) => setTaskModal({ status })} />
              : <TaskTable tasks={filtered} slug={slug} canWrite={canWrite} onAdd={() => setTaskModal({ status: "TODO" })} />)}
          </QueryBoundary>}
      </div>

      <TaskFormModal open={Boolean(taskModal)} onClose={() => setTaskModal(null)} project={project} defaultStatus={taskModal?.status} />
      <ProjectFormModal open={editing} onClose={() => setEditing(false)} project={project} />
      <ConfirmDialog open={confirm === "archive"} onClose={() => setConfirm(null)} title="Archive this project?" description="It will be hidden from lists and stop counting toward your plan's project limit. You can restore it later." confirmLabel="Archive project" loading={setStatus.isPending} onConfirm={() => setStatus.mutate("ARCHIVED")} />
      <ConfirmDialog open={confirm === "delete"} onClose={() => setConfirm(null)} danger title="Delete this project permanently?" description={`This permanently deletes ${project.name} with all ${project.taskCount} tasks, comments and files. This cannot be undone.`} confirmLabel="Delete forever" loading={del.isPending} onConfirm={() => del.mutate()} />
    </>
  );
}

function Board({ project, tasks, all, canWrite, slug, onAdd }) {
  const { orgId } = useOrg();
  const qc = useQueryClient();
  const [dragging, setDragging] = useState(null);
  const [over, setOver] = useState(null);
  const key = [orgId, "tasks", project.id, {}];

  const move = useAction(async ({ task, status, position }) => unwrap(await api.patch(`/tasks/${task.id}/move`, { status, position, version: task.version })), {
    errorToast: false, invalidate: [["project", project.id]],
  });
  const doMove = (task, status, position) => {
    const prev = qc.getQueryData(key);
    qc.setQueryData(key, (old) => old?.map((t) => (t.id === task.id ? { ...t, status, position } : t))); // optimistic
    move.mutate({ task, status, position }, {
      onError: (e) => { qc.setQueryData(key, prev); toast.error(parseError(e).code === "STALE_VERSION" ? "Someone else changed this task. The board was refreshed." : errorMessage(e)); qc.invalidateQueries({ queryKey: key }); },
      onSuccess: () => qc.invalidateQueries({ queryKey: key }),
    });
  };
  const dropOn = (status, beforeId) => {
    if (!dragging) return;
    const column = (all || []).filter((t) => t.status === status && t.id !== dragging.id).sort((a, b) => a.position - b.position);
    const idx = beforeId ? column.findIndex((t) => t.id === beforeId) : column.length;
    const prev = column[idx - 1], next = column[idx];
    const position = prev && next ? (prev.position + next.position) / 2 : prev ? prev.position + 1000 : next ? next.position - 1000 : 1000;
    if (dragging.status === status && ((prev?.id === undefined && next?.id === dragging.id))) return;
    doMove(dragging, status, position);
    setDragging(null); setOver(null);
  };
  const quickMove = (task, status) => {
    const col = (all || []).filter((t) => t.status === status);
    doMove(task, status, (col.length ? Math.max(...col.map((t) => t.position)) : 0) + 1000);
  };

  if (!all.length) return <EmptyState icon={KanbanSquare} title="No tasks yet" description="Add the first task to start planning this project." action={canWrite && <Button icon={Plus} onClick={() => onAdd("TODO")}>Add a task</Button>} />;
  return (
    <div className="grid gap-4 overflow-x-auto pb-4 scroll-thin md:grid-cols-2 xl:grid-cols-4">
      {STATUSES.map((s) => {
        const col = tasks.filter((t) => t.status === s.value).sort((a, b) => a.position - b.position);
        return (
          <section key={s.value} aria-label={s.label} onDragOver={(e) => { if (canWrite) { e.preventDefault(); setOver(s.value); } }} onDragLeave={() => setOver((o) => (o === s.value ? null : o))} onDrop={(e) => { e.preventDefault(); dropOn(s.value); }}
            className={cn("flex min-h-64 min-w-64 flex-col rounded-card border bg-paper/70 p-2.5 transition-colors", over === s.value ? "border-brand-500 bg-brand-50/60" : "border-line")}>
            <header className="mb-2.5 flex items-center justify-between px-1.5 pt-1">
              <h3 className="flex items-center gap-2 font-sans text-sm font-semibold"><span className="size-2.5 rounded-full" style={{ background: s.color }} aria-hidden="true" />{s.label}<span className="rounded-full bg-surface px-2 text-xs font-semibold text-muted">{col.length}</span></h3>
              {canWrite && <button type="button" onClick={() => onAdd(s.value)} aria-label={`Add task to ${s.label}`} className="grid size-7 place-items-center rounded text-muted hover:bg-surface hover:text-ink"><Plus className="size-4" /></button>}
            </header>
            <div className="flex flex-1 flex-col gap-2.5">
              {col.map((t) => (
                <div key={t.id} onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }} onDrop={(e) => { e.preventDefault(); e.stopPropagation(); dropOn(s.value, t.id); }}>
                  <TaskCard task={t} to={`/app/${slug}/tasks/${t.id}`} canMove={canWrite} onMove={quickMove} onDragStart={setDragging} onDragEnd={() => { setDragging(null); setOver(null); }} dragging={dragging?.id === t.id} />
                </div>))}
              {col.length === 0 && <p className="rounded-control border border-dashed border-line-strong px-3 py-6 text-center text-sm text-faint">{canWrite ? "Drop a task here" : "Nothing here"}</p>}
            </div>
          </section>);
      })}
    </div>
  );
}

function TaskTable({ tasks, slug, canWrite, onAdd }) {
  const [sort, setSort] = useState({ by: "key", dir: 1 });
  const sorted = useMemo(() => [...tasks].sort((a, b) => {
    const va = sort.by === "due" ? a.dueAt || "9" : sort.by === "priority" ? PRIORITIES.findIndex((p) => p.value === b.priority) : sort.by === "status" ? STATUSES.findIndex((s) => s.value === a.status) : sort.by === "assignee" ? a.assignee?.name || "~" : a.number;
    const vb = sort.by === "due" ? b.dueAt || "9" : sort.by === "priority" ? PRIORITIES.findIndex((p) => p.value === a.priority) : sort.by === "status" ? STATUSES.findIndex((s) => s.value === b.status) : sort.by === "assignee" ? b.assignee?.name || "~" : b.number;
    return (va > vb ? 1 : va < vb ? -1 : 0) * sort.dir;
  }), [tasks, sort]);
  if (!tasks.length) return <EmptyState icon={List} title="No tasks match" description="Try clearing the filters, or add a new task." action={canWrite && <Button icon={Plus} onClick={onAdd}>Add a task</Button>} />;
  const th = (by, label) => <th scope="col" className="px-4 py-3 text-left"><button type="button" onClick={() => setSort((s) => ({ by, dir: s.by === by ? -s.dir : 1 }))} className="font-semibold text-muted hover:text-ink">{label}{sort.by === by ? (sort.dir === 1 ? " ↑" : " ↓") : ""}</button></th>;
  return (
    <div className="overflow-x-auto rounded-card border border-line bg-surface shadow-card scroll-thin">
      <table className="w-full min-w-[44rem] text-sm">
        <thead className="border-b border-line bg-paper/60 text-xs"><tr>{th("key", "Task")}{th("status", "Status")}{th("priority", "Priority")}{th("assignee", "Assignee")}{th("due", "Due")}</tr></thead>
        <tbody className="divide-y divide-line">
          {sorted.map((t) => (
            <tr key={t.id} className="hover:bg-paper/60">
              <td className="px-4 py-3"><Link to={`/app/${slug}/tasks/${t.id}`} className="group"><span className="text-xs font-semibold text-faint">{t.key}</span><span className="block font-semibold group-hover:text-brand-600">{t.title}</span></Link></td>
              <td className="px-4 py-3"><StatusPill status={t.status} /></td>
              <td className="px-4 py-3"><PriorityBadge priority={t.priority} /></td>
              <td className="px-4 py-3">{t.assignee ? <span className="flex items-center gap-2"><Avatar name={t.assignee.name} color={t.assignee.avatarColor} size={24} />{t.assignee.name}</span> : <span className="text-faint">Unassigned</span>}</td>
              <td className="px-4 py-3">{t.dueAt ? <DueLabel dueAt={t.dueAt} status={t.status} /> : <span className="text-faint">—</span>}</td>
            </tr>))}
        </tbody>
      </table>
    </div>
  );
}

function ProjectMembersPanel({ project, members, canManage }) {
  const orgMembers = useMembers();
  const [userId, setUserId] = useState("");
  const [access, setAccess] = useState("MEMBER");
  const add = useAction(() => api.post(`/projects/${project.id}/members`, { userId, accessLevel: access }), { success: "Added to project", invalidate: [["project-members", project.id], ["projects"]], onSuccess: () => setUserId("") });
  const remove = useAction((uid) => api.delete(`/projects/${project.id}/members/${uid}`), { success: "Removed from project", invalidate: [["project-members", project.id], ["tasks", project.id]] });
  const candidates = (orgMembers.data?.items || []).filter((m) => m.status === "ACTIVE" && !members.some((pm) => pm.userId === m.userId));
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="divide-y divide-line rounded-card border border-line bg-surface shadow-card">
        {members.length === 0 ? <p className="p-6 text-sm text-muted">No one has been added yet. {project.visibility === "ORGANIZATION" ? "Everyone in the organization can still see this project." : "Only people added here can see it."}</p>
          : members.map((m) => (
            <div key={m.userId} className="flex items-center gap-3 px-4 py-3">
              <Avatar name={m.name} color={m.avatarColor} /><div className="min-w-0 flex-1"><p className="truncate font-semibold">{m.name}</p><p className="truncate text-sm text-muted">{m.email}</p></div>
              <Badge tone={m.accessLevel === "MANAGER" ? "brand" : "neutral"} className="capitalize">{m.accessLevel.toLowerCase()}</Badge>
              {canManage && <Button size="sm" variant="ghost" onClick={() => remove.mutate(m.userId)} aria-label={`Remove ${m.name}`}>Remove</Button>}
            </div>))}
      </div>
      {canManage && (
        <div className="h-fit space-y-4 rounded-card border border-line bg-surface p-5 shadow-card">
          <h3 className="flex items-center gap-2 font-sans text-base font-semibold"><UserPlus className="size-4" aria-hidden="true" />Add a person</h3>
          <Select label="Person" value={userId} onChange={(e) => setUserId(e.target.value)}><option value="">Choose a member</option>{candidates.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}</Select>
          <Select label="Access" value={access} onChange={(e) => setAccess(e.target.value)}><option value="MANAGER">Manager: manages the project</option><option value="MEMBER">Member: works on tasks</option><option value="VIEWER">Viewer: read-only</option></Select>
          <Button className="w-full" disabled={!userId} loading={add.isPending} onClick={() => add.mutate()}>Add to project</Button>
        </div>)}
    </div>
  );
}
void Input;
