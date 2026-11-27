import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { FolderKanban, ListChecks, Search, Users } from "lucide-react";
import { api, unwrap } from "../../lib/api";
import { useOrg } from "../../features/org/OrgContext";
import { Avatar, Spinner, StatusPill } from "../ui";

export default function GlobalSearch() {
  const { orgId, slug } = useOrg();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  const inputRef = useRef(null);
  const boxRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => { const t = setTimeout(() => setDebounced(q.trim()), 250); return () => clearTimeout(t); }, [q]);
  useEffect(() => {
    const onKey = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); inputRef.current?.focus(); } };
    const onDown = (e) => { if (!boxRef.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("keydown", onKey); document.addEventListener("mousedown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onDown); };
  }, []);

  const { data, isFetching } = useQuery({
    queryKey: [orgId, "search", debounced], enabled: debounced.length >= 2,
    queryFn: async () => unwrap(await api.get(`/organizations/${orgId}/search`, { params: { q: debounced } })),
  });
  const go = (path) => { setOpen(false); setQ(""); navigate(`/app/${slug}/${path}`); };
  const empty = data && !data.projects.length && !data.tasks.length && !data.members.length;

  return (
    <div ref={boxRef} className="relative w-full max-w-md">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden="true" />
      <input ref={inputRef} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
        onKeyDown={(e) => e.key === "Escape" && (setOpen(false), inputRef.current?.blur())} role="combobox" aria-expanded={open} aria-label="Search projects, tasks and people"
        placeholder="Search projects, tasks, people" className="h-10 w-full rounded-control border border-line bg-paper pl-9 pr-14 text-sm placeholder:text-faint focus:border-brand-500 focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand-100" />
      <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-line bg-surface px-1.5 text-[11px] font-semibold text-faint sm:block">Ctrl K</kbd>
      {open && debounced.length >= 2 && (
        <div className="animate-pop absolute z-40 mt-2 max-h-[28rem] w-full overflow-y-auto rounded-card border border-line bg-surface py-2 shadow-pop">
          {isFetching && !data ? <div className="flex items-center gap-2 px-4 py-3 text-sm text-muted"><Spinner /> Searching…</div>
            : empty ? <p className="px-4 py-6 text-center text-sm text-muted">No matches for "{debounced}". Try a project key like WEB or part of a task title.</p>
            : <>
              {data?.projects.length > 0 && <Group label="Projects">{data.projects.map((p) => <Row key={p.id} onClick={() => go(`projects/${p.id}`)} icon={<span className="grid size-7 place-items-center rounded-md text-[10px] font-bold text-white" style={{ background: p.color }}>{p.key.slice(0, 3)}</span>} title={p.name} meta={p.key} />)}</Group>}
              {data?.tasks.length > 0 && <Group label="Tasks">{data.tasks.map((t) => <Row key={t.id} onClick={() => go(`tasks/${t.id}`)} icon={<ListChecks className="size-5 text-muted" />} title={t.title} meta={<><span className="font-semibold">{t.key}</span> <StatusPill status={t.status} /></>} />)}</Group>}
              {data?.members.length > 0 && <Group label="People">{data.members.map((m) => <Row key={m.id} onClick={() => go("members")} icon={<Avatar name={m.name} color={m.avatarColor} size={28} />} title={m.name} meta={m.email} />)}</Group>}
            </>}
        </div>
      )}
    </div>
  );
}
const Group = ({ label, children }) => <div className="py-1"><p className="px-4 pb-1 pt-2 text-xs font-semibold text-faint">{label}</p>{children}</div>;
const Row = ({ icon, title, meta, onClick }) => (
  <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-paper">
    <span className="grid size-7 shrink-0 place-items-center">{icon}</span>
    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{title}</span><span className="flex items-center gap-2 text-xs text-muted">{meta}</span></span>
  </button>
);
void FolderKanban; void Users;
