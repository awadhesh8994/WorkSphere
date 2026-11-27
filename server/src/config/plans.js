/** Plan catalogue. Edit here — limits are never hard-coded elsewhere. -1 means unlimited. */
export const PLANS = {
  free: {
    code: "free", name: "Free", priceMonthly: 0, currency: "INR",
    tagline: "For small teams getting started",
    limits: { members: 5, projects: 3, storageMb: 100 },
    features: ["Up to 5 members", "3 active projects", "100 MB file storage", "Kanban boards and comments"],
  },
  pro: {
    code: "pro", name: "Pro", priceMonthly: 999, currency: "INR",
    tagline: "For growing teams that ship every week",
    limits: { members: 25, projects: 50, storageMb: 5120 },
    features: ["Up to 25 members", "50 active projects", "5 GB file storage", "Analytics dashboard", "Audit history"],
  },
  business: {
    code: "business", name: "Business", priceMonthly: 2999, currency: "INR",
    tagline: "For organizations that need more room",
    limits: { members: 100, projects: -1, storageMb: 51200 },
    features: ["Up to 100 members", "Unlimited projects", "50 GB file storage", "Everything in Pro", "Priority support"],
  },
};
export const PLAN_LIST = Object.values(PLANS);
export const getPlan = (code) => PLANS[code] || PLANS.free;
export const withinLimit = (limit, used) => limit === -1 || used < limit;
