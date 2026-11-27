import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Mail } from "lucide-react";
import { Card, EmptyState, ErrorState, PageSkeleton } from "../../components/ui";
import { api, unwrap } from "../../lib/api";
import { fmtDateTime } from "../../lib/format";

/** Development helper: no SMTP is configured, so emails (invites, password resets) land here instead. */
export default function DevMailboxPage() {
  const q = useQuery({ queryKey: ["dev-mailbox"], queryFn: async () => unwrap(await api.get("/dev/mailbox")), refetchInterval: 4000, retry: false });
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Link to="/login" className="text-sm font-semibold text-brand-600 hover:underline">Back to the app</Link>
      <h1 className="mt-3 text-2xl font-semibold">Development mailbox</h1>
      <p className="mt-1 text-muted">Emails the app would send appear here while no SMTP server is configured. This page only exists in development.</p>
      <div className="mt-6 space-y-4">
        {q.isPending ? <PageSkeleton /> : q.isError ? <ErrorState message="The mailbox is not available. Production and SMTP-enabled setups hide it on purpose." />
          : q.data.length === 0 ? <EmptyState icon={Mail} title="No emails yet" description="Invite a teammate or request a password reset and the message will show up here." />
          : q.data.map((m) => (
            <Card key={m.id} className="p-5">
              <div className="flex flex-wrap justify-between gap-2 text-sm text-muted"><span>To <b className="text-ink">{m.to}</b></span><span>{fmtDateTime(m.at)}</span></div>
              <h2 className="mt-1 text-lg font-semibold">{m.subject}</h2>
              <pre className="mt-3 whitespace-pre-wrap break-words rounded-control bg-paper p-3 font-sans text-sm">{m.text.replace(/(https?:\/\/\S+)/g, "$1")}</pre>
              {(m.text.match(/https?:\/\/\S+/g) || []).map((u) => <a key={u} href={u} className="mt-3 block break-all text-sm font-semibold text-brand-600 hover:underline">{u}</a>)}
            </Card>))}
      </div>
    </div>
  );
}
