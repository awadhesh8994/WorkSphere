import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck, MessageSquare, UserPlus, Clock, ArrowRightLeft, CreditCard, FolderPlus, AtSign } from "lucide-react";
import { useNotificationActions, useNotificationList } from "../../features/notifications/useNotifications";
import { Button, Skeleton } from "../ui";
import { cn, timeAgo } from "../../lib/format";

const ICONS = { "task.assigned": UserPlus, "task.status_changed": ArrowRightLeft, "comment.created": MessageSquare, "comment.mentioned": AtSign, "task.due_soon": Clock, "billing.updated": CreditCard, "project.added": FolderPlus };

export function NotificationItem({ n, onOpen }) {
  const Icon = ICONS[n.type] || Bell;
  return (
    <button type="button" onClick={() => onOpen(n)} className={cn("flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-paper", !n.readAt && "bg-brand-50/50")}>
      <span className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-full", n.readAt ? "bg-paper text-muted" : "bg-brand-100 text-brand-700")}><Icon className="size-4" aria-hidden="true" /></span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-sm", n.readAt ? "text-ink" : "font-semibold text-ink")}>{n.title}</span>
        {n.body && <span className="mt-0.5 line-clamp-2 block text-sm text-muted">{n.body}</span>}
        <span className="mt-1 block text-xs text-faint">{timeAgo(n.createdAt)}</span>
      </span>
      {!n.readAt && <span className="mt-2 size-2 shrink-0 rounded-full bg-brand-500" aria-label="Unread" />}
    </button>
  );
}

export default function NotificationBell({ slug }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();
  const { data, isPending } = useNotificationList({ limit: 8 });
  const { markRead, markAll } = useNotificationActions();
  const unread = data?.meta?.unread || 0;

  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const key = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", down); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [open]);

  const openItem = (n) => { if (!n.readAt) markRead.mutate(n.id); setOpen(false); if (n.link) navigate(n.link); };

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} aria-expanded={open}
        className="relative grid size-10 place-items-center rounded-control text-muted transition-colors hover:bg-black/5 hover:text-ink">
        <Bell className="size-5" aria-hidden="true" />
        {unread > 0 && <span className="absolute right-1.5 top-1.5 grid min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold leading-4 text-white">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <div className="animate-pop absolute right-0 z-40 mt-2 w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden rounded-card border border-line bg-surface shadow-pop">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="text-base font-semibold">Notifications</h2>
            <Button size="sm" variant="ghost" icon={CheckCheck} disabled={!unread} loading={markAll.isPending} onClick={() => markAll.mutate()}>Mark all read</Button>
          </div>
          <div className="max-h-[26rem] divide-y divide-line overflow-y-auto scroll-thin">
            {isPending ? <div className="space-y-3 p-4"><Skeleton className="h-12" /><Skeleton className="h-12" /></div>
              : data.items.length === 0 ? <p className="px-4 py-10 text-center text-sm text-muted">You're all caught up. New activity on your tasks will show up here.</p>
              : data.items.map((n) => <NotificationItem key={n.id} n={n} onOpen={openItem} />)}
          </div>
          <button type="button" onClick={() => { setOpen(false); navigate(`/app/${slug}/notifications`); }} className="w-full border-t border-line px-4 py-3 text-sm font-semibold text-brand-600 hover:bg-paper">View all notifications</button>
        </div>
      )}
    </div>
  );
}
