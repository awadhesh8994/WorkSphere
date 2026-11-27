import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Building2 } from "lucide-react";
import { Button, Card, Input, Textarea } from "../../components/ui";
import { api, errorMessage, unwrap } from "../../lib/api";
import { ME_KEY, useMe } from "../../features/auth/useAuth";

export default function OnboardingPage() {
  const { data } = useMe();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const first = data.organizations.length === 0;
  const form = useForm({ resolver: zodResolver(z.object({ name: z.string().trim().min(2, "Enter an organization name"), description: z.string().max(300).optional() })), defaultValues: { name: "", description: "" } });
  const create = useMutation({
    mutationFn: async (v) => unwrap(await api.post("/organizations", v)),
    onSuccess: async (org) => { await qc.invalidateQueries({ queryKey: ME_KEY }); toast.success(`${org.name} is ready`); navigate(`/app/${org.slug}`); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <div className="grid min-h-screen place-items-center px-4 py-10">
      <Card className="w-full max-w-lg p-8">
        <span className="mb-5 grid size-12 place-items-center rounded-xl bg-brand-50 text-brand-500"><Building2 className="size-6" aria-hidden="true" /></span>
        <h1 className="text-2xl font-semibold">{first ? `Welcome, ${data.user.name.split(" ")[0]}. Let's set up your organization` : "Create a new organization"}</h1>
        <p className="mt-2 text-muted">An organization holds your team, workspaces and projects. You'll be its owner. You can also ask a teammate to invite you to an existing one.</p>
        <form onSubmit={form.handleSubmit((v) => create.mutate(v))} className="mt-6 space-y-5" noValidate>
          <Input label="Organization name" autoFocus placeholder="Acme Studio" error={form.formState.errors.name?.message} {...form.register("name")} />
          <Textarea label="What does your team do? (optional)" rows={3} {...form.register("description")} />
          <div className="flex gap-3">
            {!first && <Button variant="secondary" onClick={() => navigate(-1)}>Cancel</Button>}
            <Button type="submit" className="flex-1" size="lg" loading={create.isPending}>Create organization</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
