import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck } from "lucide-react";
import { Button, Card, EmptyState, ErrorState, PageHeader, Pagination, Skeleton, Tabs } from "../components/ui";
import { NotificationItem } from "../components/layout/NotificationBell";
import { useNotificationActions, useNotificationList } from "../features/notifications/useNotifications";

export default function NotificationsPage() {
  const [tab, setTab] = useState("all");
  const [page, setPage] = useState(1);
  const navigate = useNavigate();
  const q = useNotificationList({ page, limit: 20, ...(tab === "unread" ? { unread: true } : {}) });
  const { markRead, markAll } = useNotificationActions();
  const open = (n) => { if (!n.readAt) markRead.mutate(n.id); if (n.link) navigate(n.link); };
  return (
    <>
      <PageHeader title="Notifications" description="Assignments, mentions, comments and reminders across your organizations."
        actions={<Button variant="secondary" icon={CheckCheck} loading={markAll.isPending} disabled={!q.data?.meta?.unread} onClick={() => markAll.mutate()}>Mark all as read</Button>} />
      <Tabs value={tab} onChange={(v) => { setTab(v); setPage(1); }} tabs={[{ value: "all", label: "All" }, { value: "unread", label: "Unread", count: q.data?.meta?.unread }]} />
      <div className="mt-4">
        {q.isPending ? <Skeleton className="h-64" /> : q.isError ? <ErrorState onRetry={() => q.refetch()} />
          : q.data.items.length === 0 ? <EmptyState icon={Bell} title={tab === "unread" ? "No unread notifications" : "No notifications yet"} description="You'll be notified when someone assigns you a task, mentions you, or a deadline is close." />
          : <><Card className="divide-y divide-line overflow-hidden">{q.data.items.map((n) => <NotificationItem key={n.id} n={n} onOpen={open} />)}</Card><Pagination meta={q.data.meta} onPage={setPage} /></>}
      </div>
    </>
  );
}
