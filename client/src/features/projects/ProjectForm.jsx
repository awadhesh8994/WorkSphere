import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Button, Input, Modal, Select, Textarea } from "../../components/ui";
import { api, parseError, unwrap } from "../../lib/api";
import { fromInputDate, keyFromName, toInputDate } from "../../lib/format";
import { invalidateOrg, useAction, useWorkspaces } from "../data";
import { useOrg } from "../org/OrgContext";

const COLORS = ["#0f7b8a", "#3b6fd8", "#7a5af8", "#c2410c", "#0e9f6e", "#b5179e", "#a16207", "#be123c"];
const schema = z.object({
  name: z.string().trim().min(2, "Enter a project name").max(80),
  key: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9]{1,5}$/, "Use 2–6 letters or numbers, starting with a letter"),
  workspaceId: z.string().min(1, "Choose a workspace"), description: z.string().max(1000).optional(),
  visibility: z.string(), color: z.string(), dueDate: z.string().optional(), status: z.string().optional(),
});

export default function ProjectFormModal({ open, onClose, project = null, defaultWorkspaceId = "" }) {
  const { orgId, slug } = useOrg();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const workspaces = useWorkspaces();
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { name: "", key: "", workspaceId: "", description: "", visibility: "ORGANIZATION", color: COLORS[0], dueDate: "", status: "ACTIVE" } });
  const keyTouched = form.formState.dirtyFields.key;
  const name = form.watch("name");
  const color = form.watch("color");

  useEffect(() => {
    if (!open) return;
    form.reset({ name: project?.name || "", key: project?.key || "", workspaceId: project?.workspaceId || defaultWorkspaceId || workspaces.data?.[0]?.id || "", description: project?.description || "", visibility: project?.visibility || "ORGANIZATION", color: project?.color || COLORS[0], dueDate: toInputDate(project?.dueDate), status: project?.status || "ACTIVE" });
  }, [open, project, defaultWorkspaceId, workspaces.data]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!project && !keyTouched) form.setValue("key", keyFromName(name)); }, [name, project, keyTouched]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = useAction(async (v) => {
    const body = { name: v.name, description: v.description || "", workspaceId: v.workspaceId, visibility: v.visibility, color: v.color, dueDate: fromInputDate(v.dueDate) };
    if (project) return unwrap(await api.patch(`/projects/${project.id}`, { ...body, status: v.status }));
    return unwrap(await api.post(`/organizations/${orgId}/projects`, { ...body, key: v.key }));
  }, {
    success: project ? "Project saved" : "Project created", errorToast: false,
    onSuccess: (p) => { invalidateOrg(qc, orgId, "projects", "project", "workspaces"); onClose(); if (!project) navigate(`/app/${slug}/projects/${p.id}`); },
  });
  const onError = (e) => { const p = parseError(e); form.setError("root", { message: p.message }); if (p.code === "KEY_TAKEN") form.setError("key", { message: p.message }); if (p.code === "PLAN_LIMIT_REACHED") form.setError("root", { message: p.message }); };
  const errors = form.formState.errors;

  return (
    <Modal open={open} onClose={onClose} size="lg" title={project ? "Edit project" : "New project"} description={project ? project.key : "Projects hold the tasks your team works on."}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={save.isPending} onClick={form.handleSubmit((v) => save.mutate(v, { onError }))}>{project ? "Save changes" : "Create project"}</Button></>}>
      <form onSubmit={form.handleSubmit((v) => save.mutate(v, { onError }))} className="space-y-4" noValidate>
        {errors.root && <p role="alert" className="rounded-control bg-danger-50 px-3 py-2 text-sm text-danger">{errors.root.message}</p>}
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
          <Input label="Project name" required autoFocus placeholder="Website Revamp" error={errors.name?.message} {...form.register("name")} />
          <Input label="Key" required disabled={Boolean(project)} placeholder="WEB" hint={project ? undefined : "Prefix for task IDs"} error={errors.key?.message} {...form.register("key")} />
        </div>
        <Textarea label="Description" rows={3} {...form.register("description")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Workspace" error={errors.workspaceId?.message} {...form.register("workspaceId")}>{(workspaces.data || []).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</Select>
          <Select label="Who can see it" {...form.register("visibility")}><option value="ORGANIZATION">Everyone in the organization</option><option value="PRIVATE">Only people I add</option></Select>
          {project && <Select label="Status" {...form.register("status")}><option value="ACTIVE">Active</option><option value="ON_HOLD">On hold</option><option value="COMPLETED">Completed</option><option value="ARCHIVED">Archived</option></Select>}
          <Input label="Target date" type="date" {...form.register("dueDate")} />
        </div>
        <fieldset><legend className="mb-1.5 text-sm font-semibold">Color</legend>
          <div className="flex flex-wrap gap-2">{COLORS.map((c) => <button key={c} type="button" onClick={() => form.setValue("color", c, { shouldDirty: true })} aria-label={`Color ${c}`} aria-pressed={color === c} className="grid size-8 place-items-center rounded-full ring-offset-2 transition-shadow" style={{ background: c, boxShadow: color === c ? `0 0 0 2px #fff, 0 0 0 4px ${c}` : "none" }} />)}</div>
        </fieldset>
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
