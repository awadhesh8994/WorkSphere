import { Link } from "react-router-dom";
import { useState } from "react";
import { CheckCircle2, ListChecks } from "lucide-react";
import { DueLabel, EmptyState, ErrorState, PageHeader, PriorityBadge, Skeleton, StatusPill, Card } from "../components/ui";
import { useMyTasks } from "../features/data";
import { useOrg } from "../features/org/OrgContext";

export default function MyTasksPage() {
  const { slug } = useOrg();
  const [showDone, setShowDone] = useState(false);
  const q = useMyTasks(showDone);
  const now = Date.now(), week = now + 7 * 86400000;
  const groups = [
    { id: "overdue", label: "Overdue", tone: "text-danger", items: (q.data || []).filter((t) => t.status !== "DONE" && t.dueAt && new Date(t.dueAt) < now) },
    { id: "week", label: "Due in the next 7 days", items: (q.data || []).filter((t) => t.status !== "DONE" && t.dueAt && new Date(t.dueAt) >= now && new Date(t.dueAt) <= week) },
    { id: "later", label: "Later", items: (q.data || []).filter((t) => t.status !== "DONE" && t.dueAt && new Date(t.dueAt) > week) },
    { id: "none", label: "No due date", items: (q.data || []).filter((t) => t.status !== "DONE" && !t.dueAt) },
    { id: "done", label: "Completed", items: (q.data || []).filter((t) => t.status === "DONE") },
  ].filter((g) => g.items.length);
  return (
    <>
      <PageHeader title="My tasks" description="Everything assigned to you across projects, soonest first." actions={<label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} className="size-4 accent-[var(--color-brand-500)]" />Show completed</label>} />
      {q.isPending ? <div className="space-y-3"><Skeleton className="h-16" /><Skeleton className="h-16" /><Skeleton className="h-16" /></div>
        : q.isError ? <ErrorState onRetry={() => q.refetch()} />
        : groups.length === 0 ? <EmptyState icon={CheckCircle2} title="Nothing assigned to you" description="When a teammate assigns you a task, it shows up here and you'll get a notification." />
        : <div className="space-y-6">{groups.map((g) => (
          <section key={g.id} aria-labelledby={`g-${g.id}`}>
            <h2 id={`g-${g.id}`} className={`mb-2 flex items-center gap-2 font-sans text-sm font-semibold ${g.tone || "text-muted"}`}><ListChecks className="size-4" aria-hidden="true" />{g.label} <span className="rounded-full bg-surface px-2 text-xs">{g.items.length}</span></h2>
            <Card className="divide-y divide-line">{g.items.map((t) => (
              <Link key={t.id} to={`/app/${slug}/tasks/${t.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-paper">
                <div className="min-w-0 flex-1"><p className="text-xs"><span className="font-semibold text-faint">{t.key}</span> <span className="text-muted">· {t.project?.name}</span></p><p className="truncate text-sm font-semibold">{t.title}</p></div>
                <StatusPill status={t.status} /><PriorityBadge priority={t.priority} compact /><span className="w-28 text-right"><DueLabel dueAt={t.dueAt} status={t.status} /></span>
              </Link>))}</Card>
          </section>))}</div>}
    </>
  );
}
