import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Download, File as FileIcon, FileImage, History, MessageSquare, Paperclip, Pencil, Plus, Send, Trash2, X } from "lucide-react";
import { Avatar, Badge, Button, Card, ConfirmDialog, DueLabel, IconButton, ProgressBar, QueryBoundary, Select, Skeleton, Tabs } from "../components/ui";
import { useAssignableMembers } from "../features/tasks/TaskForm";
import { api, errorMessage, parseError, unwrap } from "../lib/api";
import { getSocket, joinProject } from "../lib/socket";
import { PRIORITIES, STATUSES, cn, fmtDate, fmtDateTime, fromInputDate, statusMeta, timeAgo, toInputDate } from "../lib/format";
import { canEditTask, canWriteInProject } from "../lib/permissions";
import { invalidateOrg, useAction, useMembers, useTask } from "../features/data";
import { useOrg } from "../features/org/OrgContext";

export default function TaskDetailPage() {
  const { taskId } = useParams();
  const task = useTask(taskId);
  return <QueryBoundary query={task} skeleton={<div className="grid gap-6 lg:grid-cols-[1fr_20rem]"><Skeleton className="h-96" /><Skeleton className="h-72" /></div>}>{(t) => <TaskView task={t} />}</QueryBoundary>;
}

function TaskView({ task }) {
  const { orgId, slug, role, can, user } = useOrg();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const assignees = useAssignableMembers(task.project);
  const [confirmDel, setConfirmDel] = useState(false);
  const [editTitle, setEditTitle] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [editDesc, setEditDesc] = useState(false);
  const [desc, setDesc] = useState(task.description || "");
  const [tab, setTab] = useState("comments");
  const projectArchived = task.project.status === "ARCHIVED";
  const writer = canWriteInProject(role, task.myAccessLevel) && !projectArchived;
  const canEdit = writer && canEditTask(role, task, user.id);

  useEffect(() => { setTitle(task.title); setDesc(task.description || ""); }, [task.id, task.version]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const leave = joinProject(orgId, task.projectId);
    const s = getSocket();
    const refresh = (p) => { if (p?.actorId !== user.id && (p?.task?.id === task.id || p?.taskId === task.id)) invalidateOrg(qc, orgId, ["task", task.id], ["comments", task.id], ["activity", task.id]); };
    const gone = (p) => { if (p?.taskId === task.id && p.actorId !== user.id) { toast.info("This task was deleted by a teammate."); navigate(`/app/${slug}/projects/${task.projectId}`); } };
    ["task.updated", "comment.created"].forEach((e) => s.on(e, refresh)); s.on("task.deleted", gone);
    return () => { ["task.updated", "comment.created"].forEach((e) => s.off(e, refresh)); s.off("task.deleted", gone); leave(); };
  }, [orgId, task.id, task.projectId, qc, user.id, navigate, slug]);

  const refreshAll = () => invalidateOrg(qc, orgId, ["task", task.id], ["tasks", task.projectId], ["activity", task.id], ["my-tasks"], ["project", task.projectId]);
  const patch = useAction((body) => api.patch(`/tasks/${task.id}`, { ...body, version: task.version }), { errorToast: false, onSuccess: refreshAll });
  const update = (body, okMsg) => patch.mutate(body, {
    onSuccess: () => okMsg && toast.success(okMsg),
    onError: (e) => { const p = parseError(e); toast.error(p.message); if (p.code === "STALE_VERSION") refreshAll(); },
  });
  const del = useAction(() => api.delete(`/tasks/${task.id}`), { success: "Task deleted", onSuccess: () => { invalidateOrg(qc, orgId, ["tasks", task.projectId], ["project", task.projectId], ["my-tasks"]); navigate(`/app/${slug}/projects/${task.projectId}`); } });

  const dueStatus = task.status;
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1 text-sm text-muted">
        <Link to={`/app/${slug}/projects`} className="hover:text-ink hover:underline">Projects</Link><span>/</span>
        <Link to={`/app/${slug}/projects/${task.projectId}`} className="hover:text-ink hover:underline">{task.project.name}</Link>
        {task.parent && <><span>/</span><Link to={`/app/${slug}/tasks/${task.parent.id}`} className="hover:text-ink hover:underline">{task.parent.key}</Link></>}
        <span>/</span><span className="font-semibold text-ink">{task.key}</span>
      </nav>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="space-y-6">
          <Card className="p-6">
            {projectArchived && <p className="mb-4 rounded-control bg-warn-50 px-3 py-2 text-sm text-warn">This project is archived, so its tasks are read-only. Restore the project to make changes.</p>}
            {editTitle ? (
              <div className="flex gap-2"><input autoFocus aria-label="Task title" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && title.trim().length >= 2) { update({ title: title.trim() }, "Title saved"); setEditTitle(false); } if (e.key === "Escape") { setTitle(task.title); setEditTitle(false); } }} className="h-11 flex-1 rounded-control border border-brand-500 px-3 font-display text-xl font-semibold focus:outline-none focus:ring-2 focus:ring-brand-100" />
                <Button onClick={() => { if (title.trim().length >= 2) { update({ title: title.trim() }, "Title saved"); setEditTitle(false); } }}>Save</Button><Button variant="secondary" onClick={() => { setTitle(task.title); setEditTitle(false); }}>Cancel</Button></div>
            ) : (
              <div className="flex items-start justify-between gap-3"><h1 className="text-2xl font-semibold leading-tight">{task.title}</h1>{canEdit && <IconButton label="Edit title" icon={Pencil} onClick={() => setEditTitle(true)} />}</div>
            )}

            <div className="mt-6">
              <div className="mb-2 flex items-center justify-between"><h2 className="font-sans text-sm font-semibold text-muted">Description</h2>{canEdit && !editDesc && <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setEditDesc(true)}>Edit</Button>}</div>
              {editDesc ? (
                <div className="space-y-2"><textarea autoFocus aria-label="Description" rows={6} value={desc} onChange={(e) => setDesc(e.target.value)} className="w-full rounded-control border border-brand-500 p-3 text-sm leading-6 focus:outline-none focus:ring-2 focus:ring-brand-100" />
                  <div className="flex gap-2"><Button size="sm" loading={patch.isPending} onClick={() => { update({ description: desc }, "Description saved"); setEditDesc(false); }}>Save</Button><Button size="sm" variant="secondary" onClick={() => { setDesc(task.description || ""); setEditDesc(false); }}>Cancel</Button></div></div>
              ) : task.description ? <p className="whitespace-pre-wrap text-[15px] leading-7">{task.description}</p>
                : <p className="text-sm text-faint">{canEdit ? "No description yet. Add context so teammates know what done looks like." : "No description."}</p>}
            </div>
          </Card>

          {!task.parentTaskId && <Subtasks task={task} canAdd={writer && can("task:create")} canEdit={writer} onChanged={refreshAll} />}
          <Attachments task={task} canUpload={writer && can("attachment:upload")} />

          <Card>
            <div className="px-5 pt-2"><Tabs value={tab} onChange={setTab} tabs={[{ value: "comments", label: "Comments", icon: MessageSquare, count: task.commentCount }, { value: "activity", label: "Activity", icon: History }]} /></div>
            <div className="p-5">{tab === "comments" ? <Comments task={task} canComment={writer && can("comment:create")} /> : <Activity task={task} />}</div>
          </Card>
        </div>

        <aside className="space-y-4">
          <Card className="space-y-4 p-5">
            <Select label="Status" value={task.status} disabled={!canEdit} onChange={(e) => update({ status: e.target.value }, `Moved to ${statusMeta(e.target.value).label}`)}>{STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</Select>
            <Select label="Priority" value={task.priority} disabled={!canEdit} onChange={(e) => update({ priority: e.target.value }, "Priority updated")}>{PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select>
            <Select label="Assignee" value={task.assigneeId || ""} disabled={!canEdit} onChange={(e) => update({ assigneeId: e.target.value || null }, e.target.value ? "Assignee updated" : "Task unassigned")}>
              <option value="">Unassigned</option>
              {task.assignee && !assignees.some((a) => a.userId === task.assigneeId) && <option value={task.assigneeId}>{task.assignee.name}</option>}
              {assignees.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}
            </Select>
            <div>
              <label htmlFor="due" className="mb-1.5 block text-sm font-semibold">Due date</label>
              <input id="due" type="date" disabled={!canEdit} value={toInputDate(task.dueAt)} onChange={(e) => update({ dueAt: fromInputDate(e.target.value) }, "Due date updated")} className="h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:bg-paper" />
              <div className="mt-1"><DueLabel dueAt={task.dueAt} status={dueStatus} /></div>
            </div>
            <LabelEditor task={task} canEdit={canEdit} onSave={(labels) => update({ labels }, "Labels updated")} />
          </Card>
          <Card className="space-y-3 p-5 text-sm">
            <Row label="Reporter">{task.reporter ? <span className="flex items-center gap-2"><Avatar name={task.reporter.name} color={task.reporter.avatarColor} size={22} />{task.reporter.name}</span> : "—"}</Row>
            <Row label="Created">{fmtDate(task.createdAt)}</Row>
            <Row label="Updated">{timeAgo(task.updatedAt)}</Row>
            {task.completedAt && <Row label="Completed">{fmtDate(task.completedAt)}</Row>}
          </Card>
          {can("task:delete") && !projectArchived && <Button variant="danger-outline" icon={Trash2} className="w-full" onClick={() => setConfirmDel(true)}>Delete task</Button>}
        </aside>
      </div>
      <ConfirmDialog open={confirmDel} onClose={() => setConfirmDel(false)} danger title={`Delete ${task.key}?`} description={`This removes the task${task.subtasks.length ? `, its ${task.subtasks.length} subtasks` : ""}, comments and files. This cannot be undone.`} confirmLabel="Delete task" loading={del.isPending} onConfirm={() => del.mutate()} />
    </>
  );
}
const Row = ({ label, children }) => <div className="flex items-center justify-between gap-3"><span className="text-muted">{label}</span><span className="font-medium">{children}</span></div>;

function LabelEditor({ task, canEdit, onSave }) {
  const [value, setValue] = useState(task.labels.join(", "));
  useEffect(() => setValue(task.labels.join(", ")), [task.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const commit = () => { const labels = value.split(",").map((l) => l.trim()).filter(Boolean).slice(0, 8); if (labels.join("|") !== task.labels.join("|")) onSave(labels); };
  return (
    <div>
      <label htmlFor="labels" className="mb-1.5 block text-sm font-semibold">Labels</label>
      <input id="labels" disabled={!canEdit} value={value} onChange={(e) => setValue(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} placeholder="design, bug" className="h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:bg-paper" />
      {task.labels.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{task.labels.map((l) => <Badge key={l} tone="brand">{l}</Badge>)}</div>}
    </div>
  );
}

function Subtasks({ task, canAdd, canEdit, onChanged }) {
  const [title, setTitle] = useState("");
  const { slug } = useOrg();
  const add = useAction(async () => unwrap(await api.post(`/projects/${task.projectId}/tasks`, { title: title.trim(), parentTaskId: task.id })), { success: "Subtask added", onSuccess: () => { setTitle(""); onChanged(); } });
  const toggle = useAction(({ s }) => api.patch(`/tasks/${s.id}`, { status: s.status === "DONE" ? "TODO" : "DONE", version: s.version }), { onSuccess: onChanged });
  const pct = task.subtasks.length ? Math.round((task.subtaskDone / task.subtasks.length) * 100) : 0;
  return (
    <Card className="p-5">
      <div className="mb-3 flex items-center justify-between"><h2 className="font-sans text-base font-semibold">Subtasks</h2>{task.subtasks.length > 0 && <span className="text-sm text-muted">{task.subtaskDone} of {task.subtasks.length} done</span>}</div>
      {task.subtasks.length > 0 && <ProgressBar value={pct} className="mb-3" />}
      <ul className="divide-y divide-line">
        {task.subtasks.map((s) => (
          <li key={s.id} className="flex items-center gap-3 py-2">
            <button type="button" disabled={!canEdit} onClick={() => toggle.mutate({ s })} aria-label={s.status === "DONE" ? `Mark ${s.title} as not done` : `Mark ${s.title} as done`} aria-pressed={s.status === "DONE"} className={cn("grid size-5 shrink-0 place-items-center rounded border transition-colors", s.status === "DONE" ? "border-done bg-done text-white" : "border-line-strong hover:border-brand-500")}>{s.status === "DONE" && <Check className="size-3.5" />}</button>
            <Link to={`/app/${slug}/tasks/${s.id}`} className={cn("flex-1 text-sm hover:text-brand-600", s.status === "DONE" && "text-muted line-through")}>{s.title}</Link>
            {s.assignee && <Avatar name={s.assignee.name} color={s.assignee.avatarColor} size={22} />}
          </li>))}
      </ul>
      {canAdd && (
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (title.trim().length >= 2) add.mutate(); }}>
          <input aria-label="New subtask title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a subtask" className="h-9 flex-1 rounded-control border border-line-strong px-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100" />
          <Button type="submit" size="sm" icon={Plus} loading={add.isPending} disabled={title.trim().length < 2}>Add</Button>
        </form>)}
      {!canAdd && task.subtasks.length === 0 && <p className="text-sm text-faint">No subtasks.</p>}
    </Card>
  );
}

const fmtSize = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

function Attachments({ task, canUpload }) {
  const { orgId, can, user } = useOrg();
  const qc = useQueryClient();
  const inputRef = useRef(null);
  const [progress, setProgress] = useState(null);
  const list = useQuery({ queryKey: [orgId, "attachments", task.id], queryFn: async () => unwrap(await api.get(`/tasks/${task.id}/attachments`)) });
  const refresh = () => { invalidateOrg(qc, orgId, ["attachments", task.id], ["task", task.id], ["tasks", task.projectId], ["activity", task.id], ["billing"]); };

  const upload = async (file) => {
    setProgress({ name: file.name, pct: 0 });
    try {
      const pre = unwrap(await api.post(`/tasks/${task.id}/attachments/presign`, { fileName: file.name, size: file.size }));
      await api.put(pre.upload.url, file, { baseURL: "", headers: { "Content-Type": "application/octet-stream" }, onUploadProgress: (e) => setProgress({ name: file.name, pct: Math.round((e.loaded / (e.total || file.size)) * 100) }) });
      await api.post(`/tasks/${task.id}/attachments/complete`, { attachmentId: pre.attachment.id });
      toast.success(`${file.name} attached`); refresh();
    } catch (e) { toast.error(errorMessage(e)); } finally { setProgress(null); if (inputRef.current) inputRef.current.value = ""; }
  };
  const open = async (a, inline) => {
    try { const link = unwrap(await api.get(`/tasks/${task.id}/attachments/${a.id}/link`, { params: inline ? { inline: 1 } : {} })); window.open(link.url, "_blank", "noopener"); }
    catch (e) { toast.error(errorMessage(e)); }
  };
  const remove = useAction((a) => api.delete(`/tasks/${task.id}/attachments/${a.id}`), { success: "File removed", onSuccess: refresh });

  return (
    <Card className="p-5">
      <div className="mb-3 flex items-center justify-between"><h2 className="font-sans text-base font-semibold">Files</h2>
        {canUpload && <><input ref={inputRef} type="file" className="sr-only" id="file-input" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} /><Button size="sm" variant="secondary" icon={Paperclip} disabled={Boolean(progress)} onClick={() => inputRef.current?.click()}>Attach file</Button></>}</div>
      {progress && <div className="mb-3 rounded-control bg-paper p-3 text-sm" role="status"><div className="mb-1.5 flex justify-between"><span className="truncate font-medium">{progress.name}</span><span>{progress.pct}%</span></div><ProgressBar value={progress.pct} /></div>}
      {list.isPending ? <Skeleton className="h-12" /> : list.data?.length === 0 ? <p className="text-sm text-faint">{canUpload ? "No files yet. Attach images, PDFs, documents or spreadsheets up to 10 MB." : "No files attached."}</p>
        : <ul className="divide-y divide-line">{list.data.map((a) => (
          <li key={a.id} className="flex items-center gap-3 py-2.5">
            <span className="grid size-9 place-items-center rounded-lg bg-paper text-muted">{a.isImage ? <FileImage className="size-5" /> : <FileIcon className="size-5" />}</span>
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{a.originalName}</p><p className="text-xs text-muted">{fmtSize(a.sizeBytes)} · {a.uploaderName} · {timeAgo(a.createdAt)}</p></div>
            {a.isImage && <Button size="sm" variant="ghost" onClick={() => open(a, true)}>Preview</Button>}
            <IconButton label={`Download ${a.originalName}`} icon={Download} onClick={() => open(a, false)} />
            {(a.uploaderId === user.id || can("attachment:delete")) && <IconButton label={`Remove ${a.originalName}`} icon={Trash2} onClick={() => remove.mutate(a)} />}
          </li>))}</ul>}
    </Card>
  );
}

function Comments({ task, canComment }) {
  const { orgId, user, can } = useOrg();
  const qc = useQueryClient();
  const members = useAssignableMembers(task.project);
  const allMembers = useMembers();
  const [text, setText] = useState("");
  const [mentions, setMentions] = useState({});
  const [picker, setPicker] = useState(null);
  const [editing, setEditing] = useState(null);
  const taRef = useRef(null);
  const q = useQuery({ queryKey: [orgId, "comments", task.id], queryFn: async () => unwrap(await api.get(`/tasks/${task.id}/comments`)) });
  const refresh = () => invalidateOrg(qc, orgId, ["comments", task.id], ["task", task.id], ["tasks", task.projectId], ["activity", task.id]);
  const post = useAction(async () => {
    const ids = Object.entries(mentions).filter(([name]) => text.includes(`@${name}`)).map(([, id]) => id);
    return unwrap(await api.post(`/tasks/${task.id}/comments`, { body: text.trim(), mentions: ids }));
  }, { onSuccess: () => { setText(""); setMentions({}); refresh(); } });
  const save = useAction(({ id, body }) => api.patch(`/comments/${id}`, { body }), { success: "Comment updated", onSuccess: () => { setEditing(null); refresh(); } });
  const remove = useAction((id) => api.delete(`/comments/${id}`), { success: "Comment deleted", onSuccess: refresh });

  const onChange = (e) => {
    const v = e.target.value; setText(v);
    const m = /(?:^|\s)@([\w ]{0,20})$/.exec(v.slice(0, e.target.selectionStart));
    setPicker(m ? m[1].toLowerCase() : null);
  };
  const pick = (m) => {
    const cursor = taRef.current.selectionStart;
    const before = text.slice(0, cursor).replace(/@[\w ]{0,20}$/, `@${m.name} `);
    setText(before + text.slice(cursor)); setMentions((x) => ({ ...x, [m.name]: m.userId })); setPicker(null); taRef.current.focus();
  };
  const matches = picker == null ? [] : members.filter((m) => m.userId !== user.id && m.name.toLowerCase().includes(picker)).slice(0, 5);
  const names = (allMembers.data?.items || []).map((m) => m.name);
  const render = (body) => {
    if (!names.length) return body;
    const rx = new RegExp(`(@(?:${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")}))`, "g");
    return body.split(rx).map((part, i) => (i % 2 ? <span key={i} className="rounded bg-brand-50 px-1 font-semibold text-brand-700">{part}</span> : part));
  };

  return (
    <div className="space-y-5">
      {q.isPending ? <Skeleton className="h-16" /> : q.data.length === 0 ? <p className="text-sm text-faint">No comments yet. Start the conversation.</p>
        : <ul className="space-y-5">{q.data.map((c) => (
          <li key={c.id} className="flex gap-3">
            <Avatar name={c.author?.name || "?"} color={c.author?.avatarColor} size={34} />
            <div className="min-w-0 flex-1">
              <p className="text-sm"><span className="font-semibold">{c.author?.name || "Former member"}</span> <span className="text-muted">· {timeAgo(c.createdAt)}{c.editedAt && " · edited"}</span></p>
              {editing?.id === c.id ? (
                <div className="mt-1 space-y-2"><textarea autoFocus rows={3} value={editing.body} onChange={(e) => setEditing({ ...editing, body: e.target.value })} className="w-full rounded-control border border-brand-500 p-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-100" aria-label="Edit comment" />
                  <div className="flex gap-2"><Button size="sm" loading={save.isPending} disabled={!editing.body.trim()} onClick={() => save.mutate(editing)}>Save</Button><Button size="sm" variant="secondary" onClick={() => setEditing(null)}>Cancel</Button></div></div>
              ) : <p className="mt-0.5 whitespace-pre-wrap text-[15px] leading-6">{render(c.body)}</p>}
              {editing?.id !== c.id && (c.author?.id === user.id || can("task:delete")) && (
                <div className="mt-1 flex gap-3 text-xs font-semibold text-muted">{c.author?.id === user.id && <button type="button" className="hover:text-ink" onClick={() => setEditing({ id: c.id, body: c.body })}>Edit</button>}<button type="button" className="hover:text-danger" onClick={() => remove.mutate(c.id)}>Delete</button></div>)}
            </div>
          </li>))}</ul>}
      {canComment ? (
        <form className="relative" onSubmit={(e) => { e.preventDefault(); if (text.trim()) post.mutate(); }}>
          <textarea ref={taRef} aria-label="Write a comment" rows={3} value={text} onChange={onChange} onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && text.trim()) post.mutate(); if (e.key === "Escape") setPicker(null); }} placeholder="Write a comment. Type @ to mention a teammate." className="w-full rounded-control border border-line-strong p-3 text-sm leading-6 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100" />
          {matches.length > 0 && <ul role="listbox" aria-label="Mention a teammate" className="animate-pop absolute bottom-full left-0 z-20 mb-1 w-64 rounded-card border border-line bg-surface p-1 shadow-pop">{matches.map((m) => <li key={m.userId}><button type="button" role="option" onMouseDown={(e) => { e.preventDefault(); pick(m); }} className="flex w-full items-center gap-2 rounded-control px-2 py-1.5 text-left text-sm hover:bg-paper"><Avatar name={m.name} color={m.avatarColor} size={24} />{m.name}</button></li>)}</ul>}
          <div className="mt-2 flex items-center justify-between"><span className="text-xs text-faint">Ctrl + Enter to send</span><Button type="submit" icon={Send} loading={post.isPending} disabled={!text.trim()}>Comment</Button></div>
        </form>
      ) : <p className="text-sm text-muted">You have view-only access, so you can read comments but not add them.</p>}
    </div>
  );
}

function Activity({ task }) {
  const { orgId } = useOrg();
  const q = useQuery({ queryKey: [orgId, "activity", task.id], queryFn: async () => unwrap(await api.get(`/tasks/${task.id}/activity`)) });
  if (q.isPending) return <Skeleton className="h-24" />;
  if (!q.data.length) return <p className="text-sm text-faint">No activity yet.</p>;
  return (
    <ol className="relative space-y-4 border-l border-line pl-5">
      {q.data.map((a) => (
        <li key={a.id} className="relative"><span className="absolute -left-[25px] top-1.5 size-2.5 rounded-full bg-brand-500 ring-4 ring-surface" aria-hidden="true" />
          <p className="text-sm"><span className="font-semibold">{a.actor?.name || "System"}</span> <span className="text-muted">{a.summary.replace(/^(Created|Moved|Assigned|Unassigned|Edited|Attached|Removed)/, (m) => m.toLowerCase())}</span></p>
          <p className="text-xs text-faint" title={fmtDateTime(a.createdAt)}>{timeAgo(a.createdAt)}</p></li>))}
    </ol>
  );
}
void X; void useMemo;
