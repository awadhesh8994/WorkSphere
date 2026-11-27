export const STATUSES = [
  { value: "TODO", label: "To do", color: "var(--color-todo)" },
  { value: "IN_PROGRESS", label: "In progress", color: "var(--color-progress)" },
  { value: "IN_REVIEW", label: "In review", color: "var(--color-review)" },
  { value: "DONE", label: "Done", color: "var(--color-done)" },
];
export const PRIORITIES = [
  { value: "LOW", label: "Low", color: "#98a2b3" },
  { value: "MEDIUM", label: "Medium", color: "#3b6fd8" },
  { value: "HIGH", label: "High", color: "#d97706" },
  { value: "URGENT", label: "Urgent", color: "#d92d20" },
];
export const ROLES = [
  { value: "OWNER", label: "Owner", hint: "Full control, including billing and deletion" },
  { value: "ADMIN", label: "Admin", hint: "Manages members, projects and settings" },
  { value: "MANAGER", label: "Manager", hint: "Plans work, assigns tasks, sees analytics" },
  { value: "EMPLOYEE", label: "Employee", hint: "Works on tasks and collaborates" },
  { value: "VIEWER", label: "Viewer", hint: "Read-only access" },
];
export const statusMeta = (v) => STATUSES.find((s) => s.value === v) || STATUSES[0];
export const priorityMeta = (v) => PRIORITIES.find((p) => p.value === v) || PRIORITIES[1];
export const roleLabel = (v) => ROLES.find((r) => r.value === v)?.label || v;
export const PROJECT_STATUS_LABEL = { ACTIVE: "Active", ON_HOLD: "On hold", COMPLETED: "Completed", ARCHIVED: "Archived" };

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });
const dateShort = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });
const timeFmt = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" });
export const fmtDate = (d) => (d ? dateFmt.format(new Date(d)) : "—");
export const fmtDateShort = (d) => (d ? dateShort.format(new Date(d)) : "—");
export const fmtDateTime = (d) => (d ? `${dateFmt.format(new Date(d))}, ${timeFmt.format(new Date(d))}` : "—");

export function timeAgo(d) {
  const s = Math.floor((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 45) return "just now";
  const units = [[60, "minute"], [3600, "hour"], [86400, "day"], [604800, "week"]];
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 604800) return `${Math.round(s / 86400)} d ago`;
  void units;
  return fmtDate(d);
}

/** Due-date state used for colour and wording. */
export function dueState(dueAt, status) {
  if (!dueAt) return null;
  if (status === "DONE") return { tone: "muted", label: fmtDateShort(dueAt) };
  const diff = new Date(dueAt).getTime() - Date.now();
  if (diff < 0) return { tone: "danger", label: `Overdue · ${fmtDateShort(dueAt)}`.replace(" · ", ", ") };
  if (diff < 86400000) return { tone: "warn", label: "Due today" };
  if (diff < 2 * 86400000) return { tone: "warn", label: "Due tomorrow" };
  return { tone: "muted", label: fmtDateShort(dueAt) };
}

export const toInputDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");
/** Date input (YYYY-MM-DD) → ISO at 6 pm local time, so "due today" stays sensible across time zones. */
export const fromInputDate = (v) => (v ? new Date(`${v}T18:00:00`).toISOString() : null);
export const money = (n, currency = "INR") => new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(n);
export const cn = (...parts) => parts.filter(Boolean).join(" ");
export const initials = (name = "") => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?";
export const keyFromName = (name = "") => {
  const words = name.replace(/[^A-Za-z0-9 ]/g, "").trim().split(/\s+/).filter(Boolean);
  const k = words.length > 1 ? words.slice(0, 3).map((w) => w[0]).join("") : (words[0] || "").slice(0, 3);
  return k.toUpperCase();
};
