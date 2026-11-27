import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, unwrap } from "../../lib/api";
import { connectSocket } from "../../lib/socket";

export const NOTIF_KEY = ["notifications"];

export function useNotificationList(params = {}) {
  return useQuery({
    queryKey: [...NOTIF_KEY, params],
    queryFn: async () => { const r = await api.get("/notifications", { params }); return { items: r.data.data, meta: r.data.meta }; },
    refetchInterval: 120_000,
  });
}

export function useNotificationActions() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: NOTIF_KEY });
  return {
    markRead: useMutation({ mutationFn: (id) => api.patch(`/notifications/${id}/read`), onSuccess: refresh }),
    markAll: useMutation({ mutationFn: () => api.post("/notifications/read-all"), onSuccess: refresh }),
  };
}

/** Live notifications: toast on arrival, refresh the inbox. Mounted once in the app shell. */
export function useRealtimeNotifications(navigate, orgs) {
  const qc = useQueryClient();
  useEffect(() => {
    const socket = connectSocket();
    const onNotification = (n) => {
      qc.invalidateQueries({ queryKey: NOTIF_KEY });
      const org = orgs.find((o) => o.id === String(n.organizationId));
      toast(n.title, {
        description: n.body || (org ? org.name : undefined),
        action: n.link ? { label: "Open", onClick: () => navigate(n.link) } : undefined,
        duration: 6000,
      });
    };
    socket.on("notification.created", onNotification);
    return () => { socket.off("notification.created", onNotification); };
  }, [qc, navigate, orgs]);
}
