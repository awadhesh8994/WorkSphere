import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { History, Search } from "lucide-react";
import { Avatar, Badge, Card, EmptyState, ErrorState, Input, NoAccess, PageHeader, Pagination, Select, Skeleton } from "../components/ui";
import { api, unwrap } from "../lib/api";
import { fmtDateTime } from "../lib/format";
import { useMembers } from "../features/data";
import { useOrg } from "../features/org/OrgContext";

const GROUPS = [["", "All activity"], ["task", "Tasks"], ["project", "Projects"], ["member", "Members"], ["workspace", "Workspaces"], ["billing", "Billing"], ["organization", "Organization"], ["attachment", "Files"]];
const tone = (a) => (a.includes("deleted") || a.includes("removed") || a.includes("revoked") || a.includes("failed") ? "danger" : a.includes("created") || a.includes("joined") || a.includes("invited") ? "ok" : a.startsWith("billing") ? "violet" : "neutral");

export default function AuditPage() {
  const { orgId, can } = useOrg();
  const [f, setF] = useState({ action: "", actorId: "", from: "", to: "", q: "", page: 1 });
  const members = useMembers();
  const set = (k, v) => setF((p) => ({ ...p, [k]: v, page: k === "page" ? v : 1 }));
  const q = useQuery({
    queryKey: [orgId, "audit", f], enabled: can("audit:read"), placeholderData: (p) => p,
    queryFn: async () => { const params = Object.fromEntries(Object.entries({ ...f, limit: 25 }).filter(([, v]) => v !== "")); const r = await api.get(`/organizations/${orgId}/audit-logs`, { params }); return { items: r.data.data, meta: r.data.meta }; },
  });
  if (!can("audit:read")) return <><PageHeader title="Audit history" /><NoAccess description="Only owners and admins can see the audit history." /></>;
  return (
    <>
      <PageHeader title="Audit history" description="A permanent record of who changed what. Entries can't be edited or deleted." />
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Select aria-label="Type" value={f.action} onChange={(e) => set("action", e.target.value)}>{GROUPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
        <Select aria-label="Person" value={f.actorId} onChange={(e) => set("actorId", e.target.value)}><option value="">Everyone</option>{(members.data?.items || []).map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}</Select>
        <Input aria-label="From date" type="date" value={f.from} onChange={(e) => set("from", e.target.value)} />
        <Input aria-label="To date" type="date" value={f.to} onChange={(e) => set("to", e.target.value)} />
        <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden="true" /><input aria-label="Search activity" value={f.q} onChange={(e) => set("q", e.target.value)} placeholder="Search" className="h-10 w-full rounded-control border border-line-strong bg-surface pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100" /></div>
      </div>
      {q.isPending ? <Skeleton className="h-96" /> : q.isError ? <ErrorState onRetry={() => q.refetch()} />
        : q.data.items.length === 0 ? <EmptyState icon={History} title="No activity found" description="Try widening the date range or clearing filters." />
        : <><Card className="divide-y divide-line">{q.data.items.map((l) => (
          <div key={l.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            {l.actor ? <Avatar name={l.actor.name} color={l.actor.avatarColor} size={32} /> : <span className="grid size-8 place-items-center rounded-full bg-paper text-xs font-semibold text-muted">SYS</span>}
            <div className="min-w-0 flex-1"><p className="text-sm"><span className="font-semibold">{l.actor?.name || "System"}</span> <span className="text-muted">{l.summary}</span></p><p className="text-xs text-faint">{fmtDateTime(l.createdAt)}</p></div>
            <Badge tone={tone(l.action)}>{l.action}</Badge>
          </div>))}</Card><Pagination meta={q.data.meta} onPage={(n) => set("page", n)} /></>}
    </>
  );
}
