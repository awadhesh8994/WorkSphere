import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, MailCheck, XCircle } from "lucide-react";
import AuthLayout from "./AuthLayout";
import { Button, Input, Spinner } from "../../components/ui";
import { api, errorMessage, parseError, unwrap } from "../../lib/api";
import { useAuthMutations, useMe, ME_KEY } from "../../features/auth/useAuth";
import { roleLabel } from "../../lib/format";

const email = z.string().trim().min(1, "Enter your email").email("Enter a valid email address");
const password = z.string().min(8, "Use at least 8 characters").regex(/[A-Za-z]/, "Include at least one letter").regex(/[0-9]/, "Include at least one number");

/** After auth: go to the invite being accepted, else the app. */
const nextPath = (params) => params.get("next") || "/app";

function useServerErrors(form) {
  return (error) => {
    const { message, fields } = parseError(error);
    let matched = false;
    for (const [name, msg] of Object.entries(fields)) { if (name in form.getValues()) { form.setError(name, { message: msg }); matched = true; } }
    if (!matched) toast.error(message);
  };
}

export function LoginPage() {
  const { data: me } = useMe();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { login } = useAuthMutations();
  const form = useForm({ resolver: zodResolver(z.object({ email, password: z.string().min(1, "Enter your password") })), defaultValues: { email: "", password: "" } });
  const onError = useServerErrors(form);
  if (me) return <Navigate to={nextPath(params)} replace />;
  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to see what your team is working on." footer={<>New to WorkSphere? <Link className="font-semibold text-brand-600 hover:underline" to={`/register${params.get("next") ? `?next=${encodeURIComponent(params.get("next"))}` : ""}`}>Create an account</Link></>}>
      <form onSubmit={form.handleSubmit((v) => login.mutate(v, { onSuccess: () => navigate(nextPath(params)), onError }))} className="space-y-5" noValidate>
        <Input label="Email" type="email" autoComplete="email" autoFocus placeholder="you@company.com" error={form.formState.errors.email?.message} {...form.register("email")} />
        <div>
          <Input label="Password" type="password" autoComplete="current-password" error={form.formState.errors.password?.message} {...form.register("password")} />
          <div className="mt-2 text-right"><Link to="/forgot-password" className="text-sm font-semibold text-brand-600 hover:underline">Forgot your password?</Link></div>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={login.isPending}>Sign in</Button>
      </form>
    </AuthLayout>
  );
}

export function RegisterPage() {
  const { data: me } = useMe();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { register: registerUser } = useAuthMutations();
  const form = useForm({ resolver: zodResolver(z.object({ name: z.string().trim().min(2, "Enter your full name"), email, password })), defaultValues: { name: "", email: params.get("email") || "", password: "" } });
  const onError = useServerErrors(form);
  if (me) return <Navigate to={nextPath(params)} replace />;
  return (
    <AuthLayout title="Create your account" subtitle="It takes less than a minute. You can create or join an organization next." footer={<>Already have an account? <Link className="font-semibold text-brand-600 hover:underline" to={`/login${params.get("next") ? `?next=${encodeURIComponent(params.get("next"))}` : ""}`}>Sign in</Link></>}>
      <form onSubmit={form.handleSubmit((v) => registerUser.mutate(v, { onSuccess: () => { toast.success("Account created. Welcome to WorkSphere!"); navigate(nextPath(params)); }, onError }))} className="space-y-5" noValidate>
        <Input label="Full name" autoComplete="name" autoFocus error={form.formState.errors.name?.message} {...form.register("name")} />
        <Input label="Work email" type="email" autoComplete="email" error={form.formState.errors.email?.message} {...form.register("email")} />
        <Input label="Password" type="password" autoComplete="new-password" hint="At least 8 characters, with a letter and a number." error={form.formState.errors.password?.message} {...form.register("password")} />
        <Button type="submit" size="lg" className="w-full" loading={registerUser.isPending}>Create account</Button>
      </form>
    </AuthLayout>
  );
}

export function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const form = useForm({ resolver: zodResolver(z.object({ email })), defaultValues: { email: "" } });
  const send = useMutation({ mutationFn: (b) => api.post("/auth/forgot-password", b), onSuccess: () => setSent(true), onError: (e) => toast.error(errorMessage(e)) });
  return (
    <AuthLayout title="Reset your password" subtitle="Enter your email and we'll send you a link to choose a new password." footer={<Link className="font-semibold text-brand-600 hover:underline" to="/login">Back to sign in</Link>}>
      {sent ? (
        <div role="status" className="rounded-card border border-brand-100 bg-brand-50 p-5">
          <MailCheck className="mb-2 size-6 text-brand-500" aria-hidden="true" />
          <p className="font-semibold">Check your inbox</p>
          <p className="mt-1 text-sm text-muted">If an account exists for that email, a reset link is on its way. It expires in 30 minutes.</p>
        </div>
      ) : (
        <form onSubmit={form.handleSubmit((v) => send.mutate(v))} className="space-y-5" noValidate>
          <Input label="Email" type="email" autoFocus autoComplete="email" error={form.formState.errors.email?.message} {...form.register("email")} />
          <Button type="submit" size="lg" className="w-full" loading={send.isPending}>Send reset link</Button>
        </form>
      )}
    </AuthLayout>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get("token") || "";
  const form = useForm({ resolver: zodResolver(z.object({ password, confirm: z.string() }).refine((v) => v.password === v.confirm, { message: "Passwords do not match", path: ["confirm"] })), defaultValues: { password: "", confirm: "" } });
  const reset = useMutation({ mutationFn: (v) => api.post("/auth/reset-password", { token, password: v.password }), onSuccess: () => { toast.success("Password updated. Sign in with your new password."); navigate("/login"); }, onError: (e) => toast.error(errorMessage(e)) });
  if (!token) return <AuthLayout title="Link not valid" subtitle="This reset link is missing its token. Request a new one."><Link to="/forgot-password"><Button className="w-full" size="lg">Request a new link</Button></Link></AuthLayout>;
  return (
    <AuthLayout title="Choose a new password" subtitle="You'll be signed out on all devices.">
      <form onSubmit={form.handleSubmit((v) => reset.mutate(v))} className="space-y-5" noValidate>
        <Input label="New password" type="password" autoComplete="new-password" autoFocus error={form.formState.errors.password?.message} {...form.register("password")} />
        <Input label="Confirm new password" type="password" autoComplete="new-password" error={form.formState.errors.confirm?.message} {...form.register("confirm")} />
        <Button type="submit" size="lg" className="w-full" loading={reset.isPending}>Update password</Button>
      </form>
    </AuthLayout>
  );
}

export function AcceptInvitePage() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: me, isPending: meLoading } = useMe();
  const preview = useQuery({ queryKey: ["invite", token], enabled: Boolean(token), retry: false, queryFn: async () => unwrap(await api.get("/invitations/preview", { params: { token } })) });
  const accept = useMutation({
    mutationFn: async () => unwrap(await api.post("/invitations/accept", { token })),
    onSuccess: async (org) => { await qc.invalidateQueries({ queryKey: ME_KEY }); toast.success(`You joined ${org.name}`); navigate(`/app/${org.slug}`); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const here = `/invite?token=${token}`;
  useEffect(() => { document.title = "Join organization · WorkSphere"; }, []);

  if (!token || preview.isError) return <AuthLayout title="This invitation isn't valid" subtitle="The link may be incomplete. Ask the person who invited you to send it again."><Link to="/login"><Button variant="secondary" className="w-full" size="lg">Go to sign in</Button></Link></AuthLayout>;
  if (preview.isPending || meLoading) return <AuthLayout title="Loading invitation…"><div className="flex justify-center py-8"><Spinner className="size-6 text-brand-500" /></div></AuthLayout>;
  const inv = preview.data;
  const wrongAccount = me && me.user.email !== inv.email;
  const unusable = inv.status !== "PENDING";

  return (
    <AuthLayout title={unusable ? "This invitation can't be used" : `Join ${inv.organizationName}`}
      subtitle={unusable ? `It has ${inv.status === "ACCEPTED" ? "already been used" : inv.status === "REVOKED" ? "been revoked" : "expired"}. Ask ${inv.inviterName || "an admin"} to send a new one.` : `${inv.inviterName || "A teammate"} invited you to join as ${roleLabel(inv.role)}.`}>
      {unusable ? <XCircle className="size-10 text-faint" aria-hidden="true" /> : me ? (
        wrongAccount ? (
          <div className="space-y-4">
            <p role="alert" className="rounded-card border border-amber-100 bg-warn-50 p-4 text-sm">This invitation was sent to <b>{inv.email}</b>, but you're signed in as <b>{me.user.email}</b>. Sign out and sign in with the invited email to continue.</p>
          </div>
        ) : <Button size="lg" className="w-full" icon={CheckCircle2} loading={accept.isPending} onClick={() => accept.mutate()}>Accept and join {inv.organizationName}</Button>
      ) : (
        <div className="space-y-3">
          <p className="rounded-card border border-line bg-surface p-4 text-sm text-muted">Invitation for <b className="text-ink">{inv.email}</b></p>
          <Link to={`/${inv.hasAccount ? "login" : "register"}?next=${encodeURIComponent(here)}&email=${encodeURIComponent(inv.email)}`}><Button size="lg" className="w-full">{inv.hasAccount ? "Sign in to accept" : "Create an account to accept"}</Button></Link>
          <Link to={`/${inv.hasAccount ? "register" : "login"}?next=${encodeURIComponent(here)}`} className="block text-center text-sm font-semibold text-brand-600 hover:underline">{inv.hasAccount ? "Use a different account" : "I already have an account"}</Link>
        </div>
      )}
    </AuthLayout>
  );
}
