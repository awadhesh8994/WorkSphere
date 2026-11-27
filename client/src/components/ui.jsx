import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { AlertTriangle, ChevronLeft, ChevronRight, ChevronRight as Crumb, Inbox, Loader2, ShieldAlert, X } from "lucide-react";
import { cn, initials, statusMeta, priorityMeta, dueState, roleLabel } from "../lib/format";

export function Spinner({ className = "size-4" }) { return <Loader2 className={cn("animate-spin-slow", className)} aria-hidden="true" />; }

const BUTTON = {
  primary: "bg-brand-500 text-white hover:bg-brand-600 shadow-sm disabled:bg-brand-200",
  secondary: "bg-surface text-ink border border-line-strong hover:bg-paper",
  ghost: "text-muted hover:bg-black/5 hover:text-ink",
  danger: "bg-danger text-white hover:bg-red-700",
  "danger-outline": "bg-surface text-danger border border-red-200 hover:bg-danger-50",
};
const SIZE = { sm: "h-8 px-3 text-sm gap-1.5", md: "h-10 px-4 text-sm gap-2", lg: "h-11 px-5 text-base gap-2" };

export function Button({ variant = "primary", size = "md", loading = false, icon: Icon, children, className, disabled, type = "button", as: As, ...props }) {
  const Comp = As || "button";
  return (
    <Comp type={As ? undefined : type} disabled={disabled || loading} aria-busy={loading || undefined}
      className={cn("inline-flex items-center justify-center rounded-control font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-70 whitespace-nowrap", BUTTON[variant], SIZE[size], className)} {...props}>
      {loading ? <Spinner /> : Icon ? <Icon className="size-4" aria-hidden="true" /> : null}
      {children}
    </Comp>
  );
}

export function IconButton({ label, icon: Icon, className, ...props }) {
  return (
    <button type="button" aria-label={label} title={label} className={cn("inline-grid size-9 place-items-center rounded-control text-muted transition-colors hover:bg-black/5 hover:text-ink", className)} {...props}>
      <Icon className="size-[18px]" aria-hidden="true" />
    </button>
  );
}

const fieldBase = "w-full rounded-control border bg-surface px-3 text-sm text-ink placeholder:text-faint transition-colors focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:bg-paper disabled:text-muted";

export function Field({ label, error, hint, children, id, required }) {
  return (
    <div className="space-y-1.5">
      {label && <label htmlFor={id} className="block text-sm font-semibold text-ink">{label}{required && <span className="text-danger" aria-hidden="true"> *</span>}</label>}
      {children}
      {error ? <p id={`${id}-err`} role="alert" className="text-sm text-danger">{error}</p> : hint ? <p className="text-sm text-muted">{hint}</p> : null}
    </div>
  );
}

export function Input({ label, error, hint, className, required, ref, ...props }) {
  const id = useId();
  return (
    <Field label={label} error={error} hint={hint} id={id} required={required}>
      <input id={id} ref={ref} aria-invalid={Boolean(error) || undefined} aria-describedby={error ? `${id}-err` : undefined}
        className={cn(fieldBase, "h-10", error ? "border-danger" : "border-line-strong", className)} {...props} />
    </Field>
  );
}
export function Textarea({ label, error, hint, className, rows = 4, ref, ...props }) {
  const id = useId();
  return (
    <Field label={label} error={error} hint={hint} id={id}>
      <textarea id={id} ref={ref} rows={rows} aria-invalid={Boolean(error) || undefined} className={cn(fieldBase, "py-2 leading-6", error ? "border-danger" : "border-line-strong", className)} {...props} />
    </Field>
  );
}
export function Select({ label, error, hint, className, children, ref, ...props }) {
  const id = useId();
  return (
    <Field label={label} error={error} hint={hint} id={id}>
      <select id={id} ref={ref} className={cn(fieldBase, "h-10 pr-8", error ? "border-danger" : "border-line-strong", className)} {...props}>{children}</select>
    </Field>
  );
}

export function Toggle({ checked, onChange, label, description }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4">
      <span><span className="block text-sm font-semibold">{label}</span>{description && <span className="block text-sm text-muted">{description}</span>}</span>
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
        className={cn("relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors", checked ? "bg-brand-500" : "bg-line-strong")}>
        <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", checked ? "left-[22px]" : "left-0.5")} />
      </button>
    </label>
  );
}

export function Card({ className, children, as: As = "div", ...props }) {
  return <As className={cn("rounded-card border border-line bg-surface shadow-card", className)} {...props}>{children}</As>;
}

export function Avatar({ name = "?", color = "#0f7b8a", size = 32, className }) {
  return (
    <span title={name} aria-label={name} className={cn("inline-grid shrink-0 place-items-center rounded-full font-semibold text-white", className)}
      style={{ width: size, height: size, background: color, fontSize: Math.max(10, size * 0.38) }}>{initials(name)}</span>
  );
}
export function AvatarStack({ people = [], max = 4, size = 28 }) {
  const shown = people.slice(0, max);
  return (
    <div className="flex -space-x-2">
      {shown.map((p) => <Avatar key={p.id || p.userId} name={p.name} color={p.avatarColor} size={size} className="ring-2 ring-surface" />)}
      {people.length > max && <span className="inline-grid place-items-center rounded-full bg-paper text-xs font-semibold text-muted ring-2 ring-surface" style={{ width: size, height: size }}>+{people.length - max}</span>}
    </div>
  );
}

export function Badge({ tone = "neutral", children, className }) {
  const tones = {
    neutral: "bg-paper text-muted border-line", brand: "bg-brand-50 text-brand-700 border-brand-100", ok: "bg-ok-50 text-done border-green-100",
    warn: "bg-warn-50 text-warn border-amber-100", danger: "bg-danger-50 text-danger border-red-100", info: "bg-blue-50 text-progress border-blue-100", violet: "bg-violet-50 text-review border-violet-100",
  };
  return <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold", tones[tone], className)}>{children}</span>;
}

export function StatusPill({ status }) {
  const m = statusMeta(status);
  return <span className="inline-flex items-center gap-1.5 text-sm font-medium text-ink"><span className="size-2 rounded-full" style={{ background: m.color }} aria-hidden="true" />{m.label}</span>;
}
export function PriorityBadge({ priority, compact }) {
  const m = priorityMeta(priority);
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold" style={{ color: m.color }}>
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="1" y="7" width="2.4" height="4" rx="1" fill={m.color} /><rect x="4.8" y="4" width="2.4" height="7" rx="1" fill={priority === "LOW" ? "#d0d5dd" : m.color} /><rect x="8.6" y="1" width="2.4" height="10" rx="1" fill={["HIGH", "URGENT"].includes(priority) ? m.color : "#d0d5dd"} /></svg>
      {!compact && m.label}
    </span>
  );
}
export function DueLabel({ dueAt, status }) {
  const d = dueState(dueAt, status);
  if (!d) return null;
  const tone = { danger: "text-danger", warn: "text-warn", muted: "text-muted" }[d.tone];
  return <span className={cn("text-xs font-medium", tone)}>{d.label}</span>;
}
export const RoleBadge = ({ role }) => <Badge tone={role === "OWNER" ? "brand" : role === "ADMIN" ? "violet" : role === "VIEWER" ? "neutral" : "info"}>{roleLabel(role)}</Badge>;

export function ProgressBar({ value = 0, color = "var(--color-brand-500)", className }) {
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-line", className)} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, value)}%`, background: color }} />
    </div>
  );
}

export function Skeleton({ className }) { return <div className={cn("animate-pulse rounded-control bg-line/70", className)} aria-hidden="true" />; }
export function PageSkeleton({ rows = 4 }) {
  return <div className="space-y-4" role="status" aria-label="Loading"><Skeleton className="h-8 w-56" />{Array.from({ length: rows }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)}</div>;
}

export function EmptyState({ icon: Icon = Inbox, title, description, action }) {
  return (
    <div className="flex flex-col items-center rounded-card border border-dashed border-line-strong bg-surface px-6 py-14 text-center">
      <span className="mb-4 grid size-12 place-items-center rounded-full bg-brand-50 text-brand-500"><Icon className="size-6" aria-hidden="true" /></span>
      <h3 className="text-lg font-semibold">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
export function ErrorState({ message = "We couldn't load this page.", onRetry }) {
  return (
    <div role="alert" className="flex flex-col items-center rounded-card border border-red-100 bg-danger-50 px-6 py-12 text-center">
      <AlertTriangle className="mb-3 size-8 text-danger" aria-hidden="true" />
      <h3 className="text-lg font-semibold">Something went wrong</h3>
      <p className="mt-1 max-w-md text-sm text-muted">{message}</p>
      {onRetry && <Button variant="secondary" className="mt-4" onClick={onRetry}>Try again</Button>}
    </div>
  );
}
export function NoAccess({ title = "You don't have access to this page", description = "Ask an organization owner or admin if you need it." }) {
  return (
    <div className="flex flex-col items-center rounded-card border border-line bg-surface px-6 py-14 text-center">
      <ShieldAlert className="mb-3 size-9 text-faint" aria-hidden="true" />
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-muted">{description}</p>
    </div>
  );
}

/** Wraps a react-query result with consistent loading and error states. */
export function QueryBoundary({ query, skeleton, children }) {
  if (query.isPending) return skeleton || <PageSkeleton />;
  if (query.isError) {
    const status = query.error?.response?.status;
    if (status === 403) return <NoAccess />;
    if (status === 404) return <NoAccess title="We couldn't find that" description="It may have been removed, or you may not have access." />;
    return <ErrorState message={query.error?.response?.data?.message} onRetry={() => query.refetch()} />;
  }
  return children(query.data);
}

export function Modal({ open, onClose, title, description, children, footer, size = "md" }) {
  const ref = useRef(null);
  const titleId = useId();
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.activeElement;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && ref.current) {
        const f = ref.current.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    setTimeout(() => ref.current?.querySelector("input,select,textarea")?.focus(), 30);
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; prev?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  const width = { sm: "max-w-sm", md: "max-w-lg", lg: "max-w-2xl" }[size];
  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto p-4">
      <div className="fixed inset-0 bg-ink/40 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} className={cn("animate-pop relative my-8 w-full rounded-dialog bg-surface shadow-pop", width)}>
        <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
          <div><h2 id={titleId} className="text-lg font-semibold">{title}</h2>{description && <p className="mt-0.5 text-sm text-muted">{description}</p>}</div>
          <IconButton label="Close" icon={X} onClick={onClose} className="-mr-2 -mt-1" />
        </div>
        <div className="px-6 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 rounded-b-dialog border-t border-line bg-paper/60 px-6 py-4">{footer}</div>}
      </div>
    </div>, document.body);
}

export function ConfirmDialog({ open, onClose, onConfirm, title, description, confirmLabel = "Confirm", danger, loading, children }) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant={danger ? "danger" : "primary"} loading={loading} onClick={onConfirm}>{confirmLabel}</Button></>}>
      <p className="text-sm text-muted">{description}</p>{children}
    </Modal>
  );
}

export function Menu({ trigger, children, align = "right", label = "Menu" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const key = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", down); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <span onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label={label}>{trigger}</span>
      {open && <div role="menu" onClick={() => setOpen(false)} className={cn("animate-pop absolute z-40 mt-2 min-w-48 rounded-card border border-line bg-surface p-1.5 shadow-pop", align === "right" ? "right-0" : "left-0")}>{children}</div>}
    </div>
  );
}
export function MenuItem({ icon: Icon, children, danger, ...props }) {
  return (
    <button type="button" role="menuitem" className={cn("flex w-full items-center gap-2.5 rounded-control px-3 py-2 text-left text-sm font-medium transition-colors hover:bg-paper", danger ? "text-danger hover:bg-danger-50" : "text-ink")} {...props}>
      {Icon && <Icon className="size-4 text-muted" aria-hidden="true" />}{children}
    </button>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div role="tablist" className="flex gap-1 border-b border-line overflow-x-auto scroll-thin">
      {tabs.map((t) => (
        <button key={t.value} role="tab" aria-selected={value === t.value} type="button" onClick={() => onChange(t.value)}
          className={cn("-mb-px flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors", value === t.value ? "border-brand-500 text-brand-700" : "border-transparent text-muted hover:text-ink")}>
          {t.icon && <t.icon className="size-4" aria-hidden="true" />}{t.label}{t.count != null && <span className="rounded-full bg-paper px-1.5 text-xs text-muted">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Pagination({ meta, onPage }) {
  if (!meta || meta.totalPages <= 1) return null;
  return (
    <nav className="flex items-center justify-between pt-4" aria-label="Pagination">
      <p className="text-sm text-muted">Page {meta.page} of {meta.totalPages} · {meta.total} results</p>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" icon={ChevronLeft} disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>Previous</Button>
        <Button size="sm" variant="secondary" disabled={meta.page >= meta.totalPages} onClick={() => onPage(meta.page + 1)}>Next<ChevronRight className="size-4" aria-hidden="true" /></Button>
      </div>
    </nav>
  );
}

export function PageHeader({ title, description, crumbs = [], actions }) {
  return (
    <header className="mb-6">
      {crumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-1 text-sm text-muted">
          {crumbs.map((c, i) => (
            <span key={i} className="flex items-center gap-1">
              {i > 0 && <Crumb className="size-3.5 text-faint" aria-hidden="true" />}
              {c.to ? <Link to={c.to} className="hover:text-ink hover:underline">{c.label}</Link> : <span className="text-ink" aria-current="page">{c.label}</span>}
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0"><h1 className="text-2xl font-semibold sm:text-[1.7rem]">{title}</h1>{description && <p className="mt-1 max-w-2xl text-muted">{description}</p>}</div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

export function Stat({ label, value, hint, tone }) {
  return (
    <Card className="p-4">
      <p className="text-sm font-medium text-muted">{label}</p>
      <p className={cn("mt-1 font-display text-3xl font-semibold", tone === "danger" && "text-danger", tone === "ok" && "text-done")}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </Card>
  );
}
