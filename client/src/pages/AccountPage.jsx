import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Laptop } from "lucide-react";
import { Avatar, Badge, Button, Card, Input, PageHeader, Skeleton, Toggle } from "../components/ui";
import { api, parseError, unwrap } from "../lib/api";
import { ME_KEY } from "../features/auth/useAuth";
import { useAction } from "../features/data";
import { useOrg } from "../features/org/OrgContext";
import { timeAgo } from "../lib/format";

const pw = z.string().min(8, "Use at least 8 characters").regex(/[A-Za-z]/, "Include a letter").regex(/[0-9]/, "Include a number");

export default function AccountPage() {
  const { user } = useOrg();
  const qc = useQueryClient();
  const profile = useForm({ resolver: zodResolver(z.object({ name: z.string().trim().min(2, "Enter your name").max(80) })), defaultValues: { name: user.name } });
  const pass = useForm({ resolver: zodResolver(z.object({ currentPassword: z.string().min(1, "Enter your current password"), newPassword: pw })), defaultValues: { currentPassword: "", newPassword: "" } });
  const sessions = useQuery({ queryKey: ["sessions"], queryFn: async () => unwrap(await api.get("/auth/sessions")) });

  const saveProfile = useAction((body) => api.patch("/auth/me", body), { success: "Profile saved", onSuccess: () => qc.invalidateQueries({ queryKey: ME_KEY }) });
  const changePw = useAction((body) => api.post("/auth/change-password", body), { success: "Password changed. Other devices were signed out.", errorToast: false, onSuccess: () => { pass.reset(); qc.invalidateQueries({ queryKey: ["sessions"] }); } });
  const revoke = useAction((id) => api.delete(`/auth/sessions/${id}`), { success: "Device signed out", onSuccess: () => qc.invalidateQueries({ queryKey: ["sessions"] }) });

  return (
    <>
      <PageHeader title="Account settings" description="Your profile, password and signed-in devices." />
      <div className="max-w-2xl space-y-6">
        <Card className="p-6">
          <div className="mb-5 flex items-center gap-4"><Avatar name={user.name} color={user.avatarColor} size={56} /><div><p className="text-lg font-semibold">{user.name}</p><p className="text-muted">{user.email}</p></div></div>
          <form onSubmit={profile.handleSubmit((v) => saveProfile.mutate(v))} className="space-y-4" noValidate>
            <Input label="Full name" error={profile.formState.errors.name?.message} {...profile.register("name")} />
            <Button type="submit" loading={saveProfile.isPending} disabled={!profile.formState.isDirty}>Save profile</Button>
          </form>
          <div className="mt-6 border-t border-line pt-5"><Toggle checked={user.preferences?.emailNotifications !== false} onChange={(v) => saveProfile.mutate({ emailNotifications: v })} label="Email me about important activity" description="Assignments, mentions and due-date reminders. In-app notifications are always on." /></div>
        </Card>
        <Card className="p-6">
          <h2 className="mb-4 font-sans text-base font-semibold">Change password</h2>
          <form onSubmit={pass.handleSubmit((v) => changePw.mutate(v, { onError: (e) => { const p = parseError(e); pass.setError(p.code === "WRONG_PASSWORD" ? "currentPassword" : "root", { message: p.message }); } }))} className="space-y-4" noValidate>
            {pass.formState.errors.root && <p role="alert" className="text-sm text-danger">{pass.formState.errors.root.message}</p>}
            <Input label="Current password" type="password" autoComplete="current-password" error={pass.formState.errors.currentPassword?.message} {...pass.register("currentPassword")} />
            <Input label="New password" type="password" autoComplete="new-password" hint="At least 8 characters, with a letter and a number." error={pass.formState.errors.newPassword?.message} {...pass.register("newPassword")} />
            <Button type="submit" loading={changePw.isPending}>Update password</Button>
          </form>
        </Card>
        <Card className="p-6">
          <h2 className="mb-1 font-sans text-base font-semibold">Signed-in devices</h2>
          <p className="mb-4 text-sm text-muted">Sign out any device you don't recognize.</p>
          {sessions.isPending ? <Skeleton className="h-16" /> : (
            <ul className="divide-y divide-line">{sessions.data.map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-3"><Laptop className="size-5 text-muted" aria-hidden="true" />
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{(s.userAgent || "Unknown device").slice(0, 70)} {s.current && <Badge tone="brand">This device</Badge>}</p><p className="text-xs text-muted">Last active {timeAgo(s.lastUsedAt || s.createdAt)}</p></div>
                {!s.current && <Button size="sm" variant="secondary" onClick={() => revoke.mutate(s.id)}>Sign out</Button>}
              </li>))}</ul>)}
        </Card>
      </div>
    </>
  );
}
void toast;
