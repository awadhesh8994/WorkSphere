import axios from "axios";

/** One Axios instance. Cookies carry the session; the custom header is our CSRF guard. */
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "/api/v1",
  withCredentials: true,
  headers: { "X-Requested-With": "WorkSphere" },
});

let activeOrgId = null;
export const setActiveOrg = (id) => { activeOrgId = id; };
export const getActiveOrg = () => activeOrgId;

api.interceptors.request.use((config) => {
  if (activeOrgId && !config.headers["X-Organization-Id"]) config.headers["X-Organization-Id"] = activeOrgId;
  return config;
});

let refreshing = null;
let onAuthLost = () => {};
export const setAuthLostHandler = (fn) => { onAuthLost = fn; };

/** A single in-flight refresh serves every request that hit a 401 at the same time (no token races). */
function refreshSession() {
  if (!refreshing) {
    refreshing = api.post("/auth/refresh", null, { _skipRefresh: true }).finally(() => { refreshing = null; });
  }
  return refreshing;
}

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const { config, response } = error;
    const code = response?.data?.error?.code;
    // /auth/me must be allowed to refresh (page load with an expired access token); credential calls must not.
    const isAuthCall = /^\/auth\/(login|register|refresh|logout|forgot-password|reset-password)/.test(config?.url || "");
    if (response?.status === 401 && config && !config._retried && !config._skipRefresh && !isAuthCall) {
      config._retried = true;
      try { await refreshSession(); return api(config); } catch { onAuthLost(); }
    }
    if (response?.status === 401 && code === "REFRESH_RACE" && config && !config._raced) {
      config._raced = true;
      return api(config);
    }
    return Promise.reject(error);
  },
);

/** Turn any failure into a short, human message plus field errors for forms. */
export function parseError(error) {
  const data = error?.response?.data;
  if (!error?.response) return { message: "Cannot reach the server. Check your connection and try again.", code: "NETWORK", fields: {} };
  const fields = {};
  for (const d of data?.error?.details || []) if (d?.field) fields[d.field] = d.message;
  return { message: data?.message || "Something went wrong. Please try again.", code: data?.error?.code, fields, status: error.response.status, details: data?.error?.details };
}
export const errorMessage = (e) => parseError(e).message;

export const unwrap = (res) => res.data.data;
