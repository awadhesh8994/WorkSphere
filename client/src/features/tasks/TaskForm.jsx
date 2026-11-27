import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { Button, Input, Modal, Select, Textarea } from "../../components/ui";
import { api, parseError, unwrap } from "../../lib/api";
import { PRIORITIES, STATUSES, fromInputDate, toInputDate } from "../../lib/format";
import { invalidateOrg, useAction, useMembers, useProjectMembers } from "../data";
import { useOrg } from "../org/OrgContext";

const schema = z.object({
  title: z.string().trim().min(2, "Give the task a title").max(200),
  description: z.string().max(10000).optional(),
  status: z.string(), priority: z.string(), assigneeId: z.string().optional(),
  dueDate: z.string().optional(), labels: z.string().optional(),
});

/** Eligible assignees mirror the server rule: active, non-viewer members who can see the project. */
export function useAssignableMembers(project) {
  const members = useMembers();
  const projectMembers = useProjectMembers(project?.visibility === "PRIVATE" ? project.id : undefined);
  const all = (members.data?.items || []).filter((m) => m.role !== "VIEWER" && m.status === "ACTIVE");
  if (project?.visibility === "PRIVATE") {
    const ids = new Set((projectMembers.data || []).map((p) => p.userId));
    const admins = all.filter((m) => ["OWNER", "ADMIN"].includes(m.role));
    return [...new Map([...all.filter((m) => ids.has(m.userId)), ...admins].map((m) => [m.userId, m])).values()];
  }
  return all;
}

export default function TaskFormModal({ open, onClose, project, defaultStatus = "TODO", parentTaskId = null, task = null, onSaved }) {
  const { orgId } = useOrg();
  const qc = useQueryClient();
  const assignees = useAssignableMembers(project);
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { title: "", description: "", status: defaultStatus, priority: "MEDIUM", assigneeId: "", dueDate: "", labels: "" } });
  useEffect(() => {
    if (open) form.reset({ title: task?.title || "", description: task?.description || "", status: task?.status || defaultStatus, priority: task?.priority || "MEDIUM", assigneeId: task?.assigneeId || "", dueDate: toInputDate(task?.dueAt), labels: (task?.labels || []).join(", ") });
  }, [open, task, defaultStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = useAction(async (v) => {
    const body = {
      title: v.title, description: v.description || "", status: v.status, priority: v.priority,
      assigneeId: v.assigneeId || null, dueAt: fromInputDate(v.dueDate),
      labels: (v.labels || "").split(",").map((l) => l.trim()).filter(Boolean).slice(0, 8),
    };
    if (task) return unwrap(await api.patch(`/tasks/${task.id}`, { ...body, version: task.version }));
    return unwrap(await api.post(`/projects/${project.id}/tasks`, { ...body, ...(parentTaskId ? { parentTaskId } : {}) }));
  }, {
    success: task ? "Task saved" : "Task created", errorToast: false,
    onSuccess: (t) => { invalidateOrg(qc, orgId, ["tasks", project.id], ["task"], ["projects"], ["project"], ["my-tasks"]); onSaved?.(t); onClose(); },
  });
  const onError = (e) => { const p = parseError(e); form.setError("root", { message: p.message }); for (const [k, m] of Object.entries(p.fields)) if (k in form.getValues()) form.setError(k, { message: m }); };
  const errors = form.formState.errors;

  return (
    <Modal open={open} onClose={onClose} size="lg" title={task ? `Edit ${task.key}` : parentTaskId ? "New subtask" : "New task"} description={project?.name}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={save.isPending} onClick={form.handleSubmit((v) => save.mutate(v, { onError }))}>{task ? "Save changes" : "Create task"}</Button></>}>
      <form onSubmit={form.handleSubmit((v) => save.mutate(v, { onError }))} className="space-y-4" noValidate>
        {errors.root && <p role="alert" className="rounded-control bg-danger-50 px-3 py-2 text-sm text-danger">{errors.root.message}</p>}
        <Input label="Title" required autoFocus placeholder="What needs to be done?" error={errors.title?.message} {...form.register("title")} />
        <Textarea label="Description" rows={4} placeholder="Add context, acceptance criteria or links" {...form.register("description")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Status" {...form.register("status")}>{STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</Select>
          <Select label="Priority" {...form.register("priority")}>{PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select>
          <Select label="Assignee" {...form.register("assigneeId")}><option value="">Unassigned</option>{assignees.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}</Select>
          <Input label="Due date" type="date" {...form.register("dueDate")} />
        </div>
        <Input label="Labels" placeholder="design, bug, frontend" hint="Separate labels with commas. Up to 8." {...form.register("labels")} />
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
