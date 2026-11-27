import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Archive, ArchiveRestore, Layers, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Input, Menu, MenuItem, Modal, PageHeader, Skeleton, Textarea } from "../components/ui";
import { api, parseError, unwrap } from "../lib/api";
import { useAction, useWorkspaces } from "../features/data";
import { useOrg } from "../features/org/OrgContext";

const COLORS = ["#0f7b8a", "#3b6fd8", "#7a5af8", "#c2410c", "#0e9f6e", "#b5179e"];
const schema = z.object({ name: z.string().trim().min(2, "Enter a workspace name").max(80), description: z.string().max(300).optional(), color: z.string() });

function WorkspaceModal({ open, onClose, workspace }) {
  const { orgId } = useOrg();
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { name: "", description: "", color: COLORS[0] } });
  useEffect(() => { if (open) form.reset({ name: workspace?.name || "", description: workspace?.description || "", color: workspace?.color || COLORS[0] }); }, [open, workspace]); // eslint-disable-line react-hooks/exhaustive-deps
  const color = form.watch("color");
  const save = useAction(async (v) => (workspace ? unwrap(await api.patch(`/workspaces/${workspace.id}`, v)) : unwrap(await api.post(`/organizations/${orgId}/workspaces`, v))), { success: workspace ? "Workspace saved" : "Workspace created", invalidate: ["workspaces"], errorToast: false, onSuccess: onClose });
  const submit = form.handleSubmit((v) => save.mutate(v, { onError: (e) => form.setError("root", { message: parseError(e).message }) }));
  return (
    <Modal open={open} onClose={onClose} title={workspace ? "Edit workspace" : "New workspace"} description="Workspaces group related projects, like a team or a product line."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={save.isPending} onClick={submit}>{workspace ? "Save changes" : "Create workspace"}</Button></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {form.formState.errors.root && <p role="alert" className="rounded-control bg-danger-50 px-3 py-2 text-sm text-danger">{form.formState.errors.root.message}</p>}
        <Input label="Name" required autoFocus placeholder="Product" error={form.formState.errors.name?.message} {...form.register("name")} />
        <Textarea label="Description" rows={3} {...form.register("description")} />
        <fieldset><legend className="mb-1.5 text-sm font-semibold">Color</legend><div className="flex gap-2">{COLORS.map((c) => <button key={c} type="button" aria-label={`Color ${c}`} aria-pressed={color === c} onClick={() => form.setValue("color", c)} className="size-8 rounded-full" style={{ background: c, boxShadow: color === c ? `0 0 0 2px #fff, 0 0 0 4px ${c}` : "none" }} />)}</div></fieldset>
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}

export default function WorkspacesPage() {
  const { slug, can } = useOrg();
  const [showArchived, setShowArchived] = useState(false);
  const [modal, setModal] = useState(null);
  const [del, setDel] = useState(null);
  const q = useWorkspaces(showArchived);
  const archive = useAction(({ ws, archived }) => api.patch(`/workspaces/${ws.id}`, { archived }), { success: (_d, v) => (v.archived ? "Workspace archived" : "Workspace restored"), invalidate: ["workspaces"] });
  const remove = useAction((ws) => api.delete(`/workspaces/${ws.id}`), { success: "Workspace deleted", invalidate: ["workspaces"], onSuccess: () => setDel(null), errorToast: true });
  return (
    <>
      <PageHeader title="Workspaces" description="Group projects by team, product or client."
        actions={<><label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} className="size-4 accent-[var(--color-brand-500)]" />Show archived</label>{can("workspace:create") && <Button icon={Plus} onClick={() => setModal({})}>New workspace</Button>}</>} />
      {q.isPending ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-36" />)}</div>
        : q.isError ? <ErrorState onRetry={() => q.refetch()} />
        : q.data.length === 0 ? <EmptyState icon={Layers} title="No workspaces yet" description="Create a workspace, then add projects to it." action={can("workspace:create") && <Button icon={Plus} onClick={() => setModal({})}>New workspace</Button>} />
        : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {q.data.map((w) => (
            <Card key={w.id} className="p-5">
              <div className="flex items-start justify-between">
                <span className="grid size-10 place-items-center rounded-lg text-white" style={{ background: w.color }}><Layers className="size-5" aria-hidden="true" /></span>
                {(can("workspace:update") || can("workspace:delete")) && (
                  <Menu label={`Actions for ${w.name}`} trigger={<span className="grid size-8 place-items-center rounded text-muted hover:bg-paper"><MoreHorizontal className="size-5" /></span>}>
                    {can("workspace:update") && <MenuItem icon={Pencil} onClick={() => setModal(w)}>Edit</MenuItem>}
                    {can("workspace:update") && (w.archivedAt ? <MenuItem icon={ArchiveRestore} onClick={() => archive.mutate({ ws: w, archived: false })}>Restore</MenuItem> : <MenuItem icon={Archive} onClick={() => archive.mutate({ ws: w, archived: true })}>Archive</MenuItem>)}
                    {can("workspace:delete") && <MenuItem icon={Trash2} danger onClick={() => setDel(w)}>Delete</MenuItem>}
                  </Menu>)}
              </div>
              <h3 className="mt-3 text-lg font-semibold">{w.name} {w.archivedAt && <Badge tone="warn">Archived</Badge>}</h3>
              <p className="mt-1 line-clamp-2 min-h-10 text-sm text-muted">{w.description || "No description yet."}</p>
              <Link to={`/app/${slug}/projects?workspace=${w.id}`} className="mt-4 inline-block text-sm font-semibold text-brand-600 hover:underline">{w.projectCount} {w.projectCount === 1 ? "project" : "projects"}</Link>
            </Card>))}
        </div>}
      <WorkspaceModal open={Boolean(modal)} workspace={modal?.id ? modal : null} onClose={() => setModal(null)} />
      <ConfirmDialog open={Boolean(del)} onClose={() => setDel(null)} danger title={`Delete ${del?.name}?`} description="Workspaces that still contain projects can't be deleted. Archive it instead if you want to keep the history." confirmLabel="Delete workspace" loading={remove.isPending} onConfirm={() => remove.mutate(del)} />
    </>
  );
}
