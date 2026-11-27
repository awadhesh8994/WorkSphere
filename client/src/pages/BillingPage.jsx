import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, Check, CreditCard, FlaskConical, ShieldCheck } from "lucide-react";
import { Badge, Button, Card, ConfirmDialog, ErrorState, NoAccess, PageHeader, ProgressBar, QueryBoundary, Skeleton } from "../components/ui";
import { api, errorMessage, unwrap } from "../lib/api";
import { cn, fmtDate, fmtDateTime, money } from "../lib/format";
import { invalidateOrg, useAction } from "../features/data";
import { ME_KEY } from "../features/auth/useAuth";
import { useOrg } from "../features/org/OrgContext";

const useBilling = () => { const { orgId } = useOrg(); return useQuery({ queryKey: [orgId, "billing"], queryFn: async () => unwrap(await api.get(`/organizations/${orgId}/billing`)) }); };
const useHealth = () => useQuery({ queryKey: ["health"], queryFn: async () => unwrap(await api.get("/health")), staleTime: Infinity });

function Meter({ label, used, limit, unit = "" }) {
  const unlimited = limit === -1;
  const pct = unlimited ? 0 : Math.min(100, (used / limit) * 100);
  const over = !unlimited && used > limit;
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-sm"><span className="font-semibold">{label}</span><span className={cn(over ? "font-semibold text-danger" : "text-muted")}>{used}{unit} of {unlimited ? "unlimited" : `${limit}${unit}`}</span></div>
      <ProgressBar value={pct} color={over ? "var(--color-danger)" : pct > 80 ? "var(--color-warn)" : "var(--color-brand-500)"} />
    </div>
  );
}

export default function BillingPage() {
  const { orgId, slug, can, role, refreshMe } = useOrg();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const q = useBilling();
  const health = useHealth();
  const [cancel, setCancel] = useState(false);
  const owner = can("billing:manage");
  const checkout = useAction(async (planCode) => unwrap(await api.post(`/organizations/${orgId}/billing/checkout`, { planCode })), { onSuccess: (c) => navigate(c.checkoutUrl) });
  const after = (msg) => ({ success: msg, onSuccess: () => { invalidateOrg(qc, orgId, "billing"); qc.invalidateQueries({ queryKey: ME_KEY }); refreshMe(); setCancel(false); } });
  const doCancel = useAction(() => api.post(`/organizations/${orgId}/billing/cancel`), after("Subscription canceled. Your plan stays active until the period ends."));
  const doResume = useAction(() => api.post(`/organizations/${orgId}/billing/resume`), after("Subscription resumed"));
  const sim = useAction((type) => api.post(`/organizations/${orgId}/billing/simulate`, { type }), { success: "Test event processed", onSuccess: () => { invalidateOrg(qc, orgId, "billing", "invoices"); } });
  const invoices = useQuery({ queryKey: [orgId, "invoices"], enabled: can("billing:read"), queryFn: async () => unwrap(await api.get(`/organizations/${orgId}/billing/invoices`)) });

  if (!can("billing:read")) return <><PageHeader title="Billing" /><NoAccess description="Only owners and admins can view billing." /></>;
  void slug; void role;
  return (
    <>
      <PageHeader title="Billing and plan" description="Your plan, usage and invoices." />
      <QueryBoundary query={q} skeleton={<div className="space-y-4"><Skeleton className="h-40" /><Skeleton className="h-64" /></div>}>
        {(b) => {
          const sub = b.subscription;
          return (
            <div className="space-y-6">
              {sub.status === "PAST_DUE" && <Banner tone="warn" title="Your last payment failed">Paid limits stay active until {fmtDate(b.graceEndsAt)}. After that the organization moves to the Free plan.</Banner>}
              {sub.status === "CANCELED" && <Banner tone="info" title={`Canceled. ${b.plan.name} stays active until ${fmtDate(sub.currentPeriodEnd)}`}>{owner && <Button size="sm" variant="secondary" className="mt-2" loading={doResume.isPending} onClick={() => doResume.mutate()}>Resume subscription</Button>}</Banner>}
              {b.overLimit.length > 0 && <Banner tone="warn" title="You're over your plan's limits">You can keep working with what you have, but you can't add more {b.overLimit.map((k) => ({ members: "members", projects: "projects", storageMb: "files" })[k]).join(" or ")} until you upgrade or free up space.</Banner>}

              <Card className="grid gap-6 p-6 lg:grid-cols-[1fr_1.4fr]">
                <div>
                  <p className="text-sm font-semibold text-muted">Current plan</p>
                  <p className="mt-1 flex items-center gap-3 font-display text-3xl font-semibold">{b.plan.name}<Badge tone={sub.status === "ACTIVE" ? "ok" : sub.status === "PAST_DUE" ? "warn" : "neutral"}>{sub.status === "ACTIVE" ? "Active" : sub.status.replace("_", " ").toLowerCase()}</Badge></p>
                  <p className="mt-1 text-muted">{b.plan.priceMonthly ? `${money(b.plan.priceMonthly)} per month` : "Free forever"}{sub.currentPeriodEnd && b.plan.priceMonthly > 0 && sub.status === "ACTIVE" ? ` · renews ${fmtDate(sub.currentPeriodEnd)}` : ""}</p>
                  {owner && b.plan.code !== "free" && sub.status === "ACTIVE" && <Button variant="ghost" className="-ml-3 mt-3 text-danger" onClick={() => setCancel(true)}>Cancel subscription</Button>}
                </div>
                <div className="space-y-4"><Meter label="Members" used={b.usage.members} limit={b.plan.limits.members} /><Meter label="Active projects" used={b.usage.projects} limit={b.plan.limits.projects} /><Meter label="File storage" used={b.usage.storageMb} limit={b.plan.limits.storageMb} unit=" MB" /></div>
              </Card>

              <section aria-labelledby="plans">
                <h2 id="plans" className="mb-3 text-lg font-semibold">Plans</h2>
                {!owner && <p className="mb-3 text-sm text-muted">Only the organization owner can change the plan.</p>}
                <div className="grid gap-4 md:grid-cols-3">{b.plans.map((p) => {
                  const current = p.code === b.effectivePlanCode;
                  return (
                    <Card key={p.code} className={cn("flex flex-col p-6", current && "border-brand-500 ring-1 ring-brand-500")}>
                      <div className="flex items-center justify-between"><h3 className="text-xl font-semibold">{p.name}</h3>{current && <Badge tone="brand">Current</Badge>}</div>
                      <p className="mt-1 text-sm text-muted">{p.tagline}</p>
                      <p className="mt-4 font-display text-3xl font-semibold">{p.priceMonthly ? money(p.priceMonthly) : "₹0"}<span className="text-base font-normal text-muted"> / month</span></p>
                      <ul className="my-5 flex-1 space-y-2">{p.features.map((f) => <li key={f} className="flex items-start gap-2 text-sm"><Check className="mt-0.5 size-4 shrink-0 text-brand-500" aria-hidden="true" />{f}</li>)}</ul>
                      {p.code !== "free" && <Button disabled={!owner || current && sub.status === "ACTIVE" && !sub.cancelAtPeriodEnd} variant={current ? "secondary" : "primary"} loading={checkout.isPending && checkout.variables === p.code} onClick={() => checkout.mutate(p.code)}>{current ? "Current plan" : b.plan.priceMonthly > p.priceMonthly ? `Switch to ${p.name}` : `Upgrade to ${p.name}`}</Button>}
                    </Card>);
                })}</div>
              </section>

              <section aria-labelledby="inv">
                <h2 id="inv" className="mb-3 text-lg font-semibold">Invoices</h2>
                {invoices.isPending ? <Skeleton className="h-24" /> : invoices.isError ? <ErrorState onRetry={() => invoices.refetch()} />
                  : invoices.data.length === 0 ? <p className="rounded-card border border-dashed border-line-strong bg-surface p-6 text-center text-sm text-muted">No invoices yet. They appear here after your first payment.</p>
                  : <Card className="overflow-x-auto scroll-thin"><table className="w-full min-w-[32rem] text-sm"><thead className="border-b border-line bg-paper/60 text-left text-xs text-muted"><tr><th className="px-4 py-3 font-semibold">Invoice</th><th className="px-4 py-3 font-semibold">Date</th><th className="px-4 py-3 font-semibold">Plan</th><th className="px-4 py-3 text-right font-semibold">Amount</th></tr></thead>
                    <tbody className="divide-y divide-line">{invoices.data.map((i) => <tr key={i.id}><td className="px-4 py-3 font-semibold">{i.invoiceNumber}</td><td className="px-4 py-3 text-muted">{fmtDateTime(i.createdAt)}</td><td className="px-4 py-3 capitalize">{i.planCode}</td><td className="px-4 py-3 text-right font-semibold">{money(i.amount, i.currency)}</td></tr>)}</tbody></table></Card>}
              </section>

              {owner && health.data?.paymentSimulator && (
                <Card className="border-dashed border-line-strong bg-paper/60 p-5">
                  <h2 className="flex items-center gap-2 font-sans text-base font-semibold"><FlaskConical className="size-4" aria-hidden="true" />Payment simulator (development only)</h2>
                  <p className="mt-1 text-sm text-muted">There's no real payment provider in this build. These buttons send correctly signed test webhooks, the same way a provider would, so you can see how plan changes and grace periods behave.</p>
                  <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="secondary" loading={sim.isPending} onClick={() => sim.mutate("invoice.payment_failed")} disabled={b.plan.code === "free"}>Simulate failed payment</Button><Button size="sm" variant="secondary" onClick={() => sim.mutate("invoice.paid")} disabled={b.plan.code === "free"}>Simulate payment recovered</Button></div>
                </Card>)}
              <ConfirmDialog open={cancel} onClose={() => setCancel(false)} danger title="Cancel your subscription?" description={`${b.plan.name} stays active until ${fmtDate(sub.currentPeriodEnd)}. After that the organization moves to the Free plan. You keep all your data, but you won't be able to add more than the Free limits.`} confirmLabel="Cancel subscription" loading={doCancel.isPending} onConfirm={() => doCancel.mutate()} />
            </div>
          );
        }}
      </QueryBoundary>
    </>
  );
}

function Banner({ tone, title, children }) {
  const t = tone === "warn" ? "border-amber-200 bg-warn-50" : "border-blue-100 bg-blue-50";
  return <div role="status" className={cn("flex gap-3 rounded-card border p-4", t)}><AlertTriangle className={cn("mt-0.5 size-5 shrink-0", tone === "warn" ? "text-warn" : "text-progress")} aria-hidden="true" /><div><p className="font-semibold">{title}</p><div className="text-sm text-muted">{children}</div></div></div>;
}

/** Stand-in for a provider-hosted checkout page. Marked clearly as test mode. */
export function CheckoutPage() {
  const { sessionId } = useParams();
  const { orgId, slug, refreshMe } = useOrg();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [orgId, "checkout", sessionId], retry: false, queryFn: async () => unwrap(await api.get(`/organizations/${orgId}/billing/checkout/${sessionId}`)) });
  const [busy, setBusy] = useState(false);
  const pay = async (type) => {
    setBusy(true);
    try {
      await api.post(`/organizations/${orgId}/billing/simulate`, { type, sessionId });
      invalidateOrg(qc, orgId, "billing", "invoices"); qc.invalidateQueries({ queryKey: ME_KEY }); refreshMe();
      if (type === "checkout.session.completed") toast.success("Payment received. Your plan has been upgraded."); else toast.error("The payment failed. Your plan was not changed.");
      navigate(`/app/${slug}/billing`);
    } catch (e) { toast.error(errorMessage(e)); setBusy(false); }
  };
  return (
    <div className="mx-auto max-w-md pt-6">
      <QueryBoundary query={q}>{(c) => (
        <Card className="p-7">
          <Badge tone="warn" className="mb-4"><FlaskConical className="size-3" aria-hidden="true" />Test mode, no real payment</Badge>
          <h1 className="text-2xl font-semibold">Upgrade to {c.plan.name}</h1>
          <p className="mt-1 text-muted">{c.plan.tagline}</p>
          <div className="my-6 flex items-end justify-between border-y border-line py-4"><span className="text-muted">Total due today</span><span className="font-display text-3xl font-semibold">{money(c.amount, c.currency)}</span></div>
          <ul className="mb-6 space-y-2">{c.plan.features.map((f) => <li key={f} className="flex items-start gap-2 text-sm"><Check className="mt-0.5 size-4 text-brand-500" aria-hidden="true" />{f}</li>)}</ul>
          <Button size="lg" className="w-full" icon={CreditCard} loading={busy} onClick={() => pay("checkout.session.completed")}>Pay {money(c.amount, c.currency)} (test)</Button>
          <Button variant="ghost" className="mt-2 w-full" disabled={busy} onClick={() => pay("invoice.payment_failed")}>Simulate a failed payment</Button>
          <Button variant="ghost" className="mt-1 w-full" disabled={busy} onClick={() => navigate(`/app/${slug}/billing`)}>Back to billing</Button>
          <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-muted"><ShieldCheck className="size-3.5" aria-hidden="true" />Your plan only changes after the server verifies a signed payment event.</p>
        </Card>)}</QueryBoundary>
    </div>
  );
}
