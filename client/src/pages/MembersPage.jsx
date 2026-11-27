import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, Crown, MailPlus, MoreHorizontal, RefreshCw, Search, UserMinus, UserX, UserCheck } from "lucide-react";
import { Avatar, Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Input, Menu, MenuItem, Modal, PageHeader, RoleBadge, Select, Skeleton } from "../components/ui";
import { api, parseError, unwrap } from "../lib/api";
import { ROLES, fmtDate, roleLabel, timeAgo } from "../lib/format";
import { assignableRoles } from "../lib/permissions";
import { useAction, useMembers } from "../features/data";
import { useOrg } from "../features/org/OrgContext";
import { useNavigate } from "react-router-dom";

const inviteSchema = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email address"), role: z.string() });

function InviteModal({ open, onClose, roles }) {
  const { orgId } = useOrg();
  const [result, setResult] = useState(null);
  const form = useForm({ resolver: zodResolver(inviteSchema), defaultValues: { email: "", role: "EMPLOYEE" } });
  const send = useAction(async (v) => unwrap(await api.post(`/organizations/${orgId}/invitations`, v)), { invalidate: ["invitations", "billing"], errorToast: false, onSuccess: (r) => { setResult(r); toast.success("Invitation sent"); form.reset({ email: "", role: form.getValues("role") }); } });
  const submit = form.handleSubmit((v) => send.mutate(v, { onError: (e) => form.setError("root", { message: parseError(e).message }) }));
  const close = () => { setResult(null); form.reset(); onClose(); };
  const role = form.watch("role");
  return (
    <Modal open={open} onClose={close} title="Invite a teammate" description="They'll get an email with a link that works for 7 days."
      footer={<><Button variant="secondary" onClick={close}>{result ? "Done" : "Cancel"}</Button><Button icon={MailPlus} loading={send.isPending} onClick={submit}>{result ? "Invite another" : "Send invitation"}</Button></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {form.formState.errors.root && <p role="alert" className="rounded-control bg-danger-50 px-3 py-2 text-sm text-danger">{form.formState.errors.root.message}</p>}
        {result?.devInviteUrl && (
          <div role="status" className="rounded-control border border-brand-100 bg-brand-50 p-3 text-sm">
            <p className="font-semibold">Invitation created for {result.invitation.email}</p>
            <p className="mt-1 text-muted">No email server is configured in development, so copy the link or open the dev mailbox.</p>
            <div className="mt-2 flex items-center gap-2"><code className="min-w-0 flex-1 truncate rounded bg-surface px-2 py-1 text-xs">{result.devInviteUrl}</code><Button size="sm" variant="secondary" icon={Copy} onClick={() => { navigator.clipboard.writeText(result.devInviteUrl); toast.success("Link copied"); }}>Copy</Button></div>
          </div>)}
        <Input label="Email address" type="email" autoFocus placeholder="teammate@company.com" error={form.formState.errors.email?.message} {...form.register("email")} />
        <Select label="Role" hint={ROLES.find((r) => r.value === role)?.hint} {...form.register("role")}>{roles.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}</Select>
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}

function TransferModal({ open, onClose, members, userId }) {
  const { orgId } = useOrg();
  const [target, setTarget] = useState(""); const [password, setPassword] = useState("");
  const go = useAction(() => api.post(`/organizations/${orgId}/transfer-ownership`, { userId: target, password }), { success: "Ownership transferred. You are now an admin.", invalidate: ["members"], onSuccess: () => { onClose(); window.location.reload(); } });
  return (
    <Modal open={open} onClose={onClose} title="Transfer ownership" description="The new owner gets full control, including billing. You'll become an admin."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="danger" disabled={!target || !password} loading={go.isPending} onClick={() => go.mutate()}>Transfer ownership</Button></>}>
      <div className="space-y-4"><Select label="New owner" value={target} onChange={(e) => setTarget(e.target.value)}><option value="">Choose a member</option>{members.filter((m) => m.status === "ACTIVE" && m.userId !== userId).map((m) => <option key={m.userId} value={m.userId}>{m.name} ({roleLabel(m.role)})</option>)}</Select>
        <Input label="Confirm with your password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
    </Modal>
  );
}

export default function MembersPage() {
  const { orgId, role, can, user } = useOrg();
  const navigate = useNavigate();
  const [q, setQ] = useState(""); const [roleFilter, setRoleFilter] = useState("");
  const [invite, setInvite] = useState(false); const [transfer, setTransfer] = useState(false); const [remove, setRemove] = useState(null);
  const members = useMembers({ q: q || undefined, role: roleFilter || undefined });
  const invites = useQuery({ queryKey: [orgId, "invitations"], enabled: can("member:invite"), queryFn: async () => unwrap(await api.get(`/organizations/${orgId}/invitations`)) });
  const roles = assignableRoles(role);
  const update = useAction(({ userId, ...body }) => api.patch(`/organizations/${orgId}/members/${userId}`, body), { success: "Member updated", invalidate: ["members"] });
  const kick = useAction((m) => api.delete(`/organizations/${orgId}/members/${m.userId}`), { success: (_d, m) => (m.userId === user.id ? "You left the organization" : `${m.name} was removed`), invalidate: ["members", "billing", "projects"], onSuccess: (_d, m) => { setRemove(null); if (m.userId === user.id) navigate("/app", { replace: true }); } });
  const revoke = useAction((id) => api.delete(`/organizations/${orgId}/invitations/${id}`), { success: "Invitation revoked", invalidate: ["invitations", "billing"] });
  const resend = useAction(async (id) => unwrap(await api.post(`/organizations/${orgId}/invitations/${id}/resend`)), { success: "Invitation sent again", invalidate: ["invitations"] });
  const canManage = (m) => can("member:update") && m.role !== "OWNER" && m.userId !== user.id && (role === "OWNER" || m.role !== "ADMIN");
  const all = members.data?.items || [];

  return (
    <>
      <PageHeader title="Members" description="People in this organization and what they can do." actions={<>{can("org:transfer") && <Button variant="secondary" icon={Crown} onClick={() => setTransfer(true)}>Transfer ownership</Button>}{can("member:invite") && <Button icon={MailPlus} onClick={() => setInvite(true)}>Invite people</Button>}</>} />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative min-w-56 flex-1 sm:max-w-xs"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden="true" /><input aria-label="Search members" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or email" className="h-10 w-full rounded-control border border-line-strong bg-surface pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100" /></div>
        <div className="w-44"><Select aria-label="Role" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}><option value="">All roles</option>{ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</Select></div>
      </div>

      {members.isPending ? <Skeleton className="h-72" /> : members.isError ? <ErrorState onRetry={() => members.refetch()} />
        : all.length === 0 ? <EmptyState title="No members match" description="Try a different search or role." />
        : <Card className="overflow-x-auto scroll-thin"><table className="w-full min-w-[40rem] text-sm">
          <thead className="border-b border-line bg-paper/60 text-left text-xs text-muted"><tr><th scope="col" className="px-4 py-3 font-semibold">Person</th><th scope="col" className="px-4 py-3 font-semibold">Role</th><th scope="col" className="px-4 py-3 font-semibold">Last active</th><th scope="col" className="px-4 py-3 font-semibold"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody className="divide-y divide-line">{all.map((m) => (
            <tr key={m.id}>
              <td className="px-4 py-3"><div className="flex items-center gap-3"><Avatar name={m.name} color={m.avatarColor} size={36} /><div><p className="font-semibold">{m.name}{m.userId === user.id && <span className="font-normal text-muted"> (you)</span>} {m.status === "SUSPENDED" && <Badge tone="warn">Suspended</Badge>}</p><p className="text-muted">{m.email}{m.jobTitle ? ` · ${m.jobTitle}` : ""}</p></div></div></td>
              <td className="px-4 py-3">{canManage(m) ? <select aria-label={`Role for ${m.name}`} value={m.role} onChange={(e) => update.mutate({ userId: m.userId, role: e.target.value })} className="h-9 rounded-control border border-line-strong bg-surface px-2 text-sm">{[...new Set([m.role, ...roles])].map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}</select> : <RoleBadge role={m.role} />}</td>
              <td className="px-4 py-3 text-muted">{m.lastLoginAt ? timeAgo(m.lastLoginAt) : "Never"}</td>
              <td className="px-4 py-3 text-right">
                {(canManage(m) || (m.userId === user.id && m.role !== "OWNER")) && (
                  <Menu label={`Actions for ${m.name}`} trigger={<span className="grid size-8 place-items-center rounded text-muted hover:bg-paper"><MoreHorizontal className="size-5" /></span>}>
                    {canManage(m) && (m.status === "ACTIVE" ? <MenuItem icon={UserX} onClick={() => update.mutate({ userId: m.userId, status: "SUSPENDED" })}>Suspend access</MenuItem> : <MenuItem icon={UserCheck} onClick={() => update.mutate({ userId: m.userId, status: "ACTIVE" })}>Restore access</MenuItem>)}
                    <MenuItem icon={UserMinus} danger onClick={() => setRemove(m)}>{m.userId === user.id ? "Leave organization" : "Remove from organization"}</MenuItem>
                  </Menu>)}
              </td>
            </tr>))}</tbody></table></Card>}

      {can("member:invite") && (
        <section className="mt-10" aria-labelledby="pending">
          <h2 id="pending" className="mb-3 text-lg font-semibold">Pending invitations</h2>
          {invites.isPending ? <Skeleton className="h-20" /> : invites.data?.length === 0 ? <p className="rounded-card border border-dashed border-line-strong bg-surface p-6 text-center text-sm text-muted">No pending invitations. Invite people to give them access.</p>
            : <Card className="divide-y divide-line">{invites.data.map((i) => (
              <div key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1"><p className="font-semibold">{i.email}</p><p className="text-sm text-muted">{roleLabel(i.role)} · invited by {i.invitedBy?.name || "someone"} · expires {fmtDate(i.expiresAt)}</p></div>
                <Button size="sm" variant="secondary" icon={RefreshCw} loading={resend.isPending && resend.variables === i.id} onClick={() => resend.mutate(i.id)}>Resend</Button>
                <Button size="sm" variant="ghost" onClick={() => revoke.mutate(i.id)}>Revoke</Button>
              </div>))}</Card>}
        </section>)}

      <InviteModal open={invite} onClose={() => setInvite(false)} roles={roles} />
      <TransferModal open={transfer} onClose={() => setTransfer(false)} members={all} userId={user.id} />
      <ConfirmDialog open={Boolean(remove)} onClose={() => setRemove(null)} danger title={remove?.userId === user.id ? "Leave this organization?" : `Remove ${remove?.name}?`} description={remove?.userId === user.id ? "You'll lose access to its projects. An admin can invite you again." : "They lose access immediately and their open tasks become unassigned. Their past comments and history stay."} confirmLabel={remove?.userId === user.id ? "Leave" : "Remove"} loading={kick.isPending} onConfirm={() => kick.mutate(remove)} />
    </>
  );
}
