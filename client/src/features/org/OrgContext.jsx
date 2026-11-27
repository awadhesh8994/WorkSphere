import { createContext, useContext, useEffect, useMemo } from "react";
import { Navigate, Outlet, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { setActiveOrg } from "../../lib/api";
import { can as canDo } from "../../lib/permissions";
import { useMe, ME_KEY } from "../auth/useAuth";

const OrgContext = createContext(null);
export const useOrg = () => useContext(OrgContext);

/** Resolves :orgSlug against the caller's memberships and exposes a trusted-looking (server-verified) role. */
export function OrgProvider() {
  const { orgSlug } = useParams();
  const { data } = useMe();
  const qc = useQueryClient();
  const org = data?.organizations.find((o) => o.slug === orgSlug);

  // Must happen during render: child queries fire before parent effects, and they need the org header.
  setActiveOrg(org?.id || null);
  // Re-assert in an effect too (StrictMode/re-renders), but never clear on cleanup: that raced with child queries.
  useEffect(() => { setActiveOrg(org?.id || null); if (org) localStorage.setItem("ws:lastOrg", org.slug); }, [org]);

  const value = useMemo(() => org && ({
    org, orgId: org.id, slug: org.slug, role: org.role, user: data.user,
    can: (permission) => canDo(org.role, permission),
    refreshMe: () => qc.invalidateQueries({ queryKey: ME_KEY }),
  }), [org, data, qc]);

  if (!org) return <Navigate to="/app" replace />;
  return <OrgContext.Provider value={value}><Outlet /></OrgContext.Provider>;
}
