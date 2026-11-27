import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "../../lib/api";
import { disconnectSocket } from "../../lib/socket";

export const ME_KEY = ["me"];

/** Current user + organizations. A 401 here means "signed out". */
export function useMe() {
  return useQuery({
    queryKey: ME_KEY,
    queryFn: async () => unwrap(await api.get("/auth/me")),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useAuthMutations() {
  const qc = useQueryClient();
  const setMe = (data) => qc.setQueryData(ME_KEY, data);
  return {
    login: useMutation({ mutationFn: async (body) => unwrap(await api.post("/auth/login", body)), onSuccess: setMe }),
    register: useMutation({ mutationFn: async (body) => unwrap(await api.post("/auth/register", body)), onSuccess: setMe }),
    logout: useMutation({
      mutationFn: () => api.post("/auth/logout"),
      onSettled: () => { disconnectSocket(); qc.clear(); },
    }),
  };
}
