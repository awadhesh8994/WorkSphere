import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, errorMessage, unwrap } from "../lib/api";
import { useOrg } from "./org/OrgContext";

/** Query hooks. Every key starts with the organization id so switching orgs never shows stale data. */
export function useMembers(params = {}) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: [orgId, "members", params],
    queryFn: async () => { const r = await api.get(`/organizations/${orgId}/members`, { params: { limit: 100, ...params } }); return { items: r.data.data, meta: r.data.meta }; },
  });
}
export function useWorkspaces(includeArchived = false) {
  const { orgId } = useOrg();
  return useQuery({ queryKey: [orgId, "workspaces", includeArchived], queryFn: async () => unwrap(await api.get(`/organizations/${orgId}/workspaces`, { params: { archived: includeArchived } })) });
}
export function useProjects(params = {}) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: [orgId, "projects", params], placeholderData: (prev) => prev,
    queryFn: async () => { const r = await api.get(`/organizations/${orgId}/projects`, { params }); return { items: r.data.data, meta: r.data.meta }; },
  });
}
export function useProject(projectId) {
  const { orgId } = useOrg();
  return useQuery({ queryKey: [orgId, "project", projectId], queryFn: async () => unwrap(await api.get(`/projects/${projectId}`)) });
}
export function useProjectMembers(projectId) {
  const { orgId } = useOrg();
  return useQuery({ queryKey: [orgId, "project-members", projectId], enabled: Boolean(projectId), queryFn: async () => unwrap(await api.get(`/projects/${projectId}/members`)) });
}
export function useProjectTasks(projectId, params = {}) {
  const { orgId } = useOrg();
  return useQuery({ queryKey: [orgId, "tasks", projectId, params], queryFn: async () => unwrap(await api.get(`/projects/${projectId}/tasks`, { params })) });
}
export function useTask(taskId) {
  const { orgId } = useOrg();
  return useQuery({ queryKey: [orgId, "task", taskId], queryFn: async () => unwrap(await api.get(`/tasks/${taskId}`)) });
}
export function useMyTasks(includeDone = false) {
  const { orgId } = useOrg();
  return useQuery({ queryKey: [orgId, "my-tasks", includeDone], queryFn: async () => unwrap(await api.get("/tasks", { params: { includeDone } })) });
}

/** Run a mutation with consistent toasts and cache invalidation. */
export function useAction(fn, { success, invalidate = [], onSuccess, errorToast = true } = {}) {
  const qc = useQueryClient();
  const { orgId } = useOrg();
  return useMutation({
    mutationFn: fn,
    onSuccess: (data, vars) => {
      if (success) toast.success(typeof success === "function" ? success(data, vars) : success);
      for (const key of invalidate) qc.invalidateQueries({ queryKey: [orgId, ...(Array.isArray(key) ? key : [key])] });
      onSuccess?.(data, vars);
    },
    onError: (e) => { if (errorToast) toast.error(errorMessage(e)); },
  });
}

export const invalidateOrg = (qc, orgId, ...keys) => keys.forEach((k) => qc.invalidateQueries({ queryKey: [orgId, ...(Array.isArray(k) ? k : [k])] }));
