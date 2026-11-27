import { Link } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";

export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_28rem] xl:grid-cols-[1fr_34rem]">
      <main className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-md">
          <Link to="/login" className="mb-8 flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-lg bg-brand-500 text-white" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 32 32"><circle cx="16" cy="16" r="9" fill="none" stroke="currentColor" strokeWidth="3.5" /><circle cx="16" cy="16" r="3" fill="#f2a93b" /></svg></span>
            <span className="font-display text-xl font-semibold">WorkSphere</span>
          </Link>
          <h1 className="text-3xl font-semibold">{title}</h1>
          {subtitle && <p className="mt-2 text-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
        </div>
      </main>
      <aside className="hidden border-l border-line bg-brand-50 lg:flex lg:flex-col lg:justify-center lg:px-12" aria-hidden="true">
        <h2 className="max-w-sm text-2xl font-semibold leading-snug text-brand-700">Keep every project, task and teammate in one calm place.</h2>
        <ul className="mt-8 space-y-4">
          {["See what needs attention the moment you sign in", "Move work across a simple board and track progress", "Get notified when something changes on your tasks", "Invite your team and control who can see what"].map((t) => (
            <li key={t} className="flex items-start gap-3 text-brand-700/90"><CheckCircle2 className="mt-0.5 size-5 shrink-0 text-brand-500" />{t}</li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
