import { Link } from "react-router-dom";
import { ListChecks, MessageSquare, MoreHorizontal, Paperclip } from "lucide-react";
import { Avatar, DueLabel, Menu, MenuItem, PriorityBadge } from "../../components/ui";
import { STATUSES, cn } from "../../lib/format";

export default function TaskCard({ task, to, canMove, onMove, onDragStart, onDragEnd, dragging }) {
  return (
    <article draggable={Boolean(canMove)} onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", task.id); onDragStart?.(task); }} onDragEnd={onDragEnd}
      className={cn("group rounded-card border border-line bg-surface p-3 shadow-card transition-shadow hover:shadow-md", canMove && "cursor-grab active:cursor-grabbing", dragging && "opacity-40")}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold text-faint">{task.key}</span>
        {canMove && (
          <Menu label={`Move ${task.key}`} trigger={<span className="grid size-6 place-items-center rounded text-faint opacity-0 hover:bg-paper hover:text-ink focus-within:opacity-100 group-hover:opacity-100"><MoreHorizontal className="size-4" /></span>}>
            <p className="px-3 pb-1 pt-1.5 text-xs font-semibold text-faint">Move to</p>
            {STATUSES.filter((s) => s.value !== task.status).map((s) => <MenuItem key={s.value} onClick={() => onMove(task, s.value)}><span className="size-2 rounded-full" style={{ background: s.color }} />{s.label}</MenuItem>)}
          </Menu>
        )}
      </div>
      <Link to={to} draggable={false} className="mt-1 block text-sm font-semibold leading-snug text-ink hover:text-brand-600">{task.title}</Link>
      {task.labels?.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{task.labels.slice(0, 3).map((l) => <span key={l} className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">{l}</span>)}</div>}
      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <PriorityBadge priority={task.priority} compact />
          <DueLabel dueAt={task.dueAt} status={task.status} />
          {task.subtaskCount > 0 && <span className="inline-flex items-center gap-1 text-xs text-muted"><ListChecks className="size-3.5" aria-hidden="true" />{task.subtaskDone}/{task.subtaskCount}</span>}
          {task.commentCount > 0 && <span className="inline-flex items-center gap-1 text-xs text-muted" aria-label={`${task.commentCount} comments`}><MessageSquare className="size-3.5" aria-hidden="true" />{task.commentCount}</span>}
          {task.attachmentCount > 0 && <span className="inline-flex items-center gap-1 text-xs text-muted" aria-label={`${task.attachmentCount} files`}><Paperclip className="size-3.5" aria-hidden="true" />{task.attachmentCount}</span>}
        </div>
        {task.assignee ? <Avatar name={task.assignee.name} color={task.assignee.avatarColor} size={26} /> : <span className="size-[26px] rounded-full border border-dashed border-line-strong" title="Unassigned" aria-label="Unassigned" />}
      </div>
    </article>
  );
}
