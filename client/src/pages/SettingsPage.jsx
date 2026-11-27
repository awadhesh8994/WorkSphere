import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button, Card, Input, NoAccess, PageHeader, Select, Textarea, Toggle } from "../components/ui";
import { api, errorMessage, unwrap } from "../lib/api";
import { useOrg } from "../features/org/OrgContext";
import { useAction } from "../features/data";
import { PRIORITIES } from "../lib/format";

export default function SettingsPage() {
  const { orgId, org, can, refreshMe } = useOrg();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [full, setFull] = useState(null);
  const [confirmName, setConfirmName] = useState("");
  const form = useForm({ resolver: zodResolver(z.object({ name: z.string().trim().min(2, "Enter an organization name").max(80), description: z.string().max(300).optional() })), defaultValues: { name: org.name, description: "" } });
  useEffect(() => { api.get(`/organizations/${orgId}`).then((r) => { const d = unwrap(r); setFull(d); form.reset({ name: d.name, description: d.description || "" }); }); }, [orgId]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = useAction(async (body) => unwrap(await api.patch(`/organizations/${orgId}`, body)), { success: "Settings saved", onSuccess: (d) => { setFull((f) => ({ ...f, ...d })); refreshMe(); } });
  const del = useAction(() => api.delete(`/organizations/${orgId}`, { data: { confirmName } }), { success: "Organization deleted", onSuccess: async () => { qc.clear(); navigate("/app", { replace: true }); window.location.reload(); } });

  if (!can("org:update") && !can("org:delete")) return <><PageHeader title="Settings" /><NoAccess description="Only owners and admins can change organization settings." /></>;
  return (
    <>
      <PageHeader title="Organization settings" description="Name, defaults and who can create projects." />
      <div className="max-w-2xl space-y-6">
        <Card className="p-6">
          <h2 className="mb-4 font-sans text-base font-semibold">General</h2>
          <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="space-y-4" noValidate>
            <Input label="Organization name" error={form.formState.errors.name?.message} {...form.register("name")} />
            <Textarea label="Description" rows={3} {...form.register("description")} />
            <Button type="submit" loading={save.isPending} disabled={!form.formState.isDirty}>Save changes</Button>
          </form>
        </Card>
        {full && (
          <Card className="space-y-5 p-6">
            <h2 className="font-sans text-base font-semibold">Defaults</h2>
            <Select label="Default priority for new tasks" value={full.settings?.defaultTaskPriority || "MEDIUM"} onChange={(e) => save.mutate({ settings: { defaultTaskPriority: e.target.value } })}>{PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select>
            <Toggle checked={Boolean(full.settings?.allowMemberProjectCreation)} onChange={(v) => save.mutate({ settings: { allowMemberProjectCreation: v } })} label="Let employees create projects" description="Managers, admins and owners can always create projects." />
          </Card>)}
        {can("org:delete") && (
          <Card className="border-red-200 p-6">
            <h2 className="font-sans text-base font-semibold text-danger">Delete organization</h2>
            <p className="mt-1 text-sm text-muted">This removes {org.name} for every member. It can't be undone from the app.</p>
            <div className="mt-4 flex flex-wrap items-end gap-3"><div className="min-w-60 flex-1"><Input label={`Type "${org.name}" to confirm`} value={confirmName} onChange={(e) => setConfirmName(e.target.value)} /></div><Button variant="danger" disabled={confirmName !== org.name} loading={del.isPending} onClick={() => del.mutate()}>Delete organization</Button></div>
          </Card>)}
      </div>
    </>
  );
}
void toast; void errorMessage;
