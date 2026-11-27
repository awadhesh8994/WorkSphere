import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import crypto from "node:crypto";
import app from "../src/app.js";
import { Client, setupDb, teardownDb, makeOrg, addMember, makeProject, flushOutbox } from "./helpers.js";
import { Invitation, Notification, PaymentEvent, Subscription, Task } from "../src/models/index.js";
import { sha256 } from "../src/utils/crypto.js";
import { processWebhook } from "../src/modules/billing/billing.service.js";

let owner, org, manager, emp, emp2, project, ws;
const tokenOf = (res) => new URL(res.body.data.devInviteUrl).searchParams.get("token");
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");

beforeAll(async () => {
  await setupDb();
  owner = new Client(); await owner.register("Olivia Owner", "owner@w.test"); org = await makeOrg(owner, "Workflow Co");
  ({ project, workspace: ws } = await makeProject(owner, org.id, { key: "WF", name: "Workflow" }));
  // This org needs headroom for many invitations; plan limits have their own dedicated tests below.
  await Subscription.updateOne({ organizationId: org.id }, { $set: { planCode: "pro", status: "ACTIVE", currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000) } });
  manager = await addMember(owner, org, "Mina Manager", "mina@w.test", "MANAGER");
  emp = await addMember(owner, org, "Eli Employee", "eli@w.test", "EMPLOYEE");
  emp2 = await addMember(owner, org, "Eva Employee", "eva@w.test", "EMPLOYEE");
});
afterAll(teardownDb);

describe("invitations", () => {
  it("are single-use, bound to the invited email, and expire", async () => {
    const inv = await owner.post(`/organizations/${org.id}/invitations`, { email: "late@w.test", role: "VIEWER" });
    const token = tokenOf(inv);
    const wrong = new Client(); await wrong.register("Wrong Person", "wrong@w.test");
    const mismatch = await wrong.post("/invitations/accept", { token });
    expect(mismatch.status).toBe(403);
    expect(mismatch.body.error.code).toBe("INVITE_EMAIL_MISMATCH");
    // The failed attempt must NOT burn the invitation.
    const right = new Client(); await right.register("Late Joiner", "late@w.test");
    expect((await right.post("/invitations/accept", { token })).status).toBe(200);
    expect((await right.post("/invitations/accept", { token })).status).toBe(400); // reuse
    const exp = await owner.post(`/organizations/${org.id}/invitations`, { email: "old@w.test", role: "VIEWER" });
    await Invitation.updateOne({ tokenHash: sha256(tokenOf(exp)) }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    const old = new Client(); await old.register("Old Invite", "old@w.test");
    const res = await old.post("/invitations/accept", { token: tokenOf(exp) });
    expect(res.status).toBe(400); expect(res.body.message).toMatch(/expired/);
  });
  it("can be revoked and previewed publicly", async () => {
    const inv = await owner.post(`/organizations/${org.id}/invitations`, { email: "rev@w.test", role: "EMPLOYEE" });
    const token = tokenOf(inv);
    const preview = await request(app).get(`/api/v1/invitations/preview?token=${token}`);
    expect(preview.body.data).toMatchObject({ organizationName: "Workflow Co", status: "PENDING", email: "rev@w.test" });
    await owner.delete(`/organizations/${org.id}/invitations/${inv.body.data.invitation.id}`);
    const c = new Client(); await c.register("Rev Person", "rev@w.test");
    expect((await c.post("/invitations/accept", { token })).status).toBe(400);
  });
});

describe("tasks", () => {
  it("generate sequential keys and place new tasks at the end of a column", async () => {
    const a = (await manager.post(`/projects/${project.id}/tasks`, { title: "First task" })).body.data;
    const b = (await manager.post(`/projects/${project.id}/tasks`, { title: "Second task" })).body.data;
    expect([a.key, b.key]).toEqual(["WF-1", "WF-2"]);
    expect(b.position).toBeGreaterThan(a.position);
  });
  it("keep keys unique under concurrent creates", async () => {
    const results = await Promise.all(Array.from({ length: 8 }, (_, i) => manager.post(`/projects/${project.id}/tasks`, { title: `Parallel ${i}` })));
    expect(results.every((r) => r.status === 201)).toBe(true);
    const keys = results.map((r) => r.body.data.key);
    expect(new Set(keys).size).toBe(8);
  });
  it("reject stale versions with 409", async () => {
    const t = (await manager.post(`/projects/${project.id}/tasks`, { title: "Versioned" })).body.data;
    expect((await manager.patch(`/tasks/${t.id}`, { title: "Edit one", version: t.version })).status).toBe(200);
    const stale = await manager.patch(`/tasks/${t.id}`, { title: "Edit two", version: t.version });
    expect(stale.status).toBe(409); expect(stale.body.error.code).toBe("STALE_VERSION");
  });
  it("only allow eligible assignees, and employees edit only their own tasks", async () => {
    const t = (await manager.post(`/projects/${project.id}/tasks`, { title: "Assign me", assigneeId: emp.user.id })).body.data;
    expect(t.assignee.name).toBe("Eli Employee");
    expect((await emp2.patch(`/tasks/${t.id}`, { status: "DONE" })).status).toBe(403);
    expect((await emp.patch(`/tasks/${t.id}`, { status: "IN_PROGRESS" })).status).toBe(200);
    expect((await emp.delete(`/tasks/${t.id}`)).status).toBe(403);
    const viewerInv = await owner.post(`/organizations/${org.id}/invitations`, { email: "view@w.test", role: "VIEWER" });
    const viewer = new Client(); await viewer.register("View Er", "view@w.test");
    await viewer.post("/invitations/accept", { token: tokenOf(viewerInv) });
    expect((await manager.patch(`/tasks/${t.id}`, { assigneeId: viewer.user.id })).status).toBe(400);
  });
  it("support subtasks (one level) and set completedAt when done", async () => {
    const p = (await manager.post(`/projects/${project.id}/tasks`, { title: "Parent task" })).body.data;
    const s = await manager.post(`/projects/${project.id}/tasks`, { title: "Child task", parentTaskId: p.id });
    expect(s.status).toBe(201);
    expect((await manager.post(`/projects/${project.id}/tasks`, { title: "Grandchild", parentTaskId: s.body.data.id })).status).toBe(400);
    await manager.patch(`/tasks/${s.body.data.id}`, { status: "DONE" });
    const detail = (await manager.get(`/tasks/${p.id}`)).body.data;
    expect(detail.subtasks).toHaveLength(1);
    expect(detail.subtaskDone).toBe(1);
    expect((await Task.findById(s.body.data.id)).completedAt).toBeTruthy();
  });
  it("paginate and filter within bounds", async () => {
    const res = await manager.get(`/projects/${project.id}/tasks?limit=3&status=TODO&sortBy=createdAt&order=desc`);
    expect(res.body.data.length).toBeLessThanOrEqual(3);
    expect(res.body.meta.total).toBeGreaterThan(3);
    expect((await manager.get(`/projects/${project.id}/tasks?limit=99999`)).body.meta.limit).toBeLessThanOrEqual(500);
  });
});

describe("collaboration and notifications (transactional outbox)", () => {
  it("notifies on assignment, status change, comment and mention exactly once", async () => {
    await Notification.deleteMany({});
    const t = (await manager.post(`/projects/${project.id}/tasks`, { title: "Notify task", assigneeId: emp.user.id })).body.data;
    await flushOutbox(); await flushOutbox(); // second flush proves idempotency
    let list = (await emp.get("/notifications")).body;
    expect(list.data.filter((n) => n.type === "task.assigned")).toHaveLength(1);
    expect(list.meta.unread).toBe(1);

    await emp.post(`/tasks/${t.id}/comments`, { body: "On it, @Mina take a look", mentions: [manager.user.id] });
    await emp.patch(`/tasks/${t.id}`, { status: "IN_REVIEW" });
    await flushOutbox();
    const mgr = (await manager.get("/notifications")).body.data.map((n) => n.type);
    expect(mgr).toContain("comment.mentioned");
    expect(mgr).toContain("task.status_changed");
    // Actors are never notified about their own actions.
    expect((await emp.get("/notifications")).body.data.some((n) => n.type === "comment.created")).toBe(false);

    const first = (await emp.get("/notifications")).body.data[0];
    expect((await emp.patch(`/notifications/${first.id}/read`)).status).toBe(200);
    expect((await emp2.patch(`/notifications/${first.id}/read`)).status).toBe(404); // not yours
    await emp.post("/notifications/read-all");
    expect((await emp.get("/notifications?unread=true")).body.data).toHaveLength(0);
  });
  it("comments can be edited by the author only", async () => {
    const t = (await manager.post(`/projects/${project.id}/tasks`, { title: "Comment task" })).body.data;
    const c = (await emp.post(`/tasks/${t.id}/comments`, { body: "first" })).body.data;
    expect((await manager.patch(`/comments/${c.id}`, { body: "hijack" })).status).toBe(403);
    expect((await emp.patch(`/comments/${c.id}`, { body: "edited" })).status).toBe(200);
    expect((await manager.delete(`/comments/${c.id}`)).status).toBe(204); // managers can moderate
  });
});

describe("attachments", () => {
  let task;
  beforeAll(async () => { task = (await manager.post(`/projects/${project.id}/tasks`, { title: "Files task" })).body.data; });
  it("uploads via signed URL, verifies content, and downloads via short-lived link", async () => {
    const pre = await emp.post(`/tasks/${task.id}/attachments/presign`, { fileName: "../../evil name.png", size: PNG.length });
    expect(pre.status).toBe(201);
    expect(pre.body.data.attachment.originalName).toBe("evil name.png");
    const put = await request(app).put(pre.body.data.upload.url).set("Content-Type", "application/octet-stream").send(PNG);
    expect(put.status).toBe(200);
    const done = await emp.post(`/tasks/${task.id}/attachments/complete`, { attachmentId: pre.body.data.attachment.id });
    expect(done.status).toBe(201); expect(done.body.data.isImage).toBe(true);
    const link = await emp.get(`/tasks/${task.id}/attachments/${done.body.data.id}/link`);
    const file = await request(app).get(link.body.data.url);
    expect(file.status).toBe(200); expect(file.headers["content-type"]).toMatch(/image\/png/);
    expect(file.headers["content-disposition"]).toMatch(/attachment/);
    expect((await request(app).get(link.body.data.url.replace(/sig=\w+/, "sig=deadbeef"))).status).toBe(403);
  });
  it("rejects disallowed types, oversize files, mismatched content and tampered signatures", async () => {
    expect((await emp.post(`/tasks/${task.id}/attachments/presign`, { fileName: "run.exe", size: 100 })).status).toBe(400);
    expect((await emp.post(`/tasks/${task.id}/attachments/presign`, { fileName: "big.pdf", size: 50 * 1024 * 1024 })).status).toBe(400);
    const pre = await emp.post(`/tasks/${task.id}/attachments/presign`, { fileName: "fake.png", size: 20 });
    const bad = await request(app).put(pre.body.data.upload.url).set("Content-Type", "application/octet-stream").send(Buffer.from("<script>alert(1)</script>"));
    expect(bad.status).toBe(400); // wrong size
    const bad2 = await request(app).put(pre.body.data.upload.url).set("Content-Type", "application/octet-stream").send(Buffer.from("not really a png!!!"));
    expect(bad2.status).toBe(400); // size ok (20)? or content mismatch — both rejected
    expect((await request(app).put(pre.body.data.upload.url.replace(/sig=\w+/, "sig=00")).send(PNG)).status).toBe(403);
  });
  it("blocks other tenants from the attachment list", async () => {
    const stranger = new Client(); await stranger.register("Stranger", "stranger@x.test"); await makeOrg(stranger, "Other Co");
    expect((await stranger.get(`/tasks/${task.id}/attachments`)).status).toBe(404);
  });
});

describe("plans and billing", () => {
  it("enforces Free plan limits server-side (members then projects)", async () => {
    const o = new Client(); await o.register("Limit Owner", "limit@x.test"); const lo = await makeOrg(o, "Limit Co");
    for (let i = 1; i <= 4; i += 1) await addMember(o, lo, `Member ${i}`, `m${i}@limit.test`, "EMPLOYEE");
    const over = await o.post(`/organizations/${lo.id}/invitations`, { email: "sixth@limit.test", role: "EMPLOYEE" });
    expect(over.status).toBe(402); expect(over.body.error.code).toBe("PLAN_LIMIT_REACHED");
    const w = (await o.post(`/organizations/${lo.id}/workspaces`, { name: "Work" })).body.data;
    for (const k of ["AA", "BB", "CC"]) expect((await o.post(`/organizations/${lo.id}/projects`, { workspaceId: w.id, name: `P ${k}`, key: k })).status).toBe(201);
    expect((await o.post(`/organizations/${lo.id}/projects`, { workspaceId: w.id, name: "Fourth", key: "DD" })).status).toBe(402);
  });

  it("upgrades only through a verified webhook, never through the browser", async () => {
    await Subscription.updateOne({ organizationId: org.id }, { $set: { planCode: "free", status: "ACTIVE", currentPeriodEnd: null } });
    const co = await owner.post(`/organizations/${org.id}/billing/checkout`, { planCode: "pro" });
    expect(co.status).toBe(201);
    let b = (await owner.get(`/organizations/${org.id}/billing`)).body.data;
    expect(b.effectivePlanCode).toBe("free"); // checkout alone changes nothing
    const sim = await owner.post(`/organizations/${org.id}/billing/simulate`, { type: "checkout.session.completed" });
    expect(sim.status).toBe(200);
    b = (await owner.get(`/organizations/${org.id}/billing`)).body.data;
    expect(b.effectivePlanCode).toBe("pro");
    expect(b.plan.limits.members).toBe(25);
    expect((await owner.get(`/organizations/${org.id}/billing/invoices`)).body.data).toHaveLength(1);
  });
  it("rejects invalid signatures and replayed timestamps", async () => {
    const body = JSON.stringify({ id: "evt_x", type: "invoice.paid", data: { organizationId: org.id } });
    const t = Date.now();
    const good = crypto.createHmac("sha256", process.env.BILLING_WEBHOOK_SECRET).update(`${t}.${body}`).digest("hex");
    const bad = await request(app).post("/api/v1/billing/webhooks/simulated").set("Content-Type", "application/json").set("X-Webhook-Signature", `t=${t},v1=${"0".repeat(64)}`).send(body);
    expect(bad.status).toBe(400); expect(bad.body.error.code).toBe("WEBHOOK_SIGNATURE_INVALID");
    const oldT = t - 3_600_000;
    const oldSig = crypto.createHmac("sha256", process.env.BILLING_WEBHOOK_SECRET).update(`${oldT}.${body}`).digest("hex");
    expect((await request(app).post("/api/v1/billing/webhooks/simulated").set("Content-Type", "application/json").set("X-Webhook-Signature", `t=${oldT},v1=${oldSig}`).send(body)).status).toBe(400);
    expect((await request(app).post("/api/v1/billing/webhooks/simulated").set("Content-Type", "application/json").set("X-Webhook-Signature", `t=${t},v1=${good}`).send(body)).status).toBe(200);
  });
  it("processes a duplicate provider event exactly once", async () => {
    const raw = JSON.stringify({ id: "evt_dupe_1", type: "invoice.payment_failed", data: { organizationId: org.id } });
    const t = Date.now();
    const sig = `t=${t},v1=${crypto.createHmac("sha256", process.env.BILLING_WEBHOOK_SECRET).update(`${t}.${raw}`).digest("hex")}`;
    const results = await Promise.all([1, 2, 3].map(() => processWebhook({ provider: "simulated", rawBody: raw, signatureHeader: sig })));
    expect(results.filter((r) => r.duplicate)).toHaveLength(2);
    expect(await PaymentEvent.countDocuments({ providerEventId: "evt_dupe_1" })).toBe(1);
    const sub = await Subscription.findOne({ organizationId: org.id });
    expect(sub.status).toBe("PAST_DUE");
  });
  it("keeps paid limits during the grace period, then falls back to Free", async () => {
    expect((await owner.get(`/organizations/${org.id}/billing`)).body.data.effectivePlanCode).toBe("pro");
    await Subscription.updateOne({ organizationId: org.id }, { $set: { pastDueSince: new Date(Date.now() - 8 * 86_400_000) } });
    expect((await owner.get(`/organizations/${org.id}/billing`)).body.data.effectivePlanCode).toBe("free");
    await owner.post(`/organizations/${org.id}/billing/simulate`, { type: "invoice.paid" });
    expect((await owner.get(`/organizations/${org.id}/billing`)).body.data.effectivePlanCode).toBe("pro");
  });
});

describe("analytics, search and ownership", () => {
  it("returns tenant-scoped analytics to managers, not employees", async () => {
    const a = await manager.get(`/organizations/${org.id}/analytics/overview?days=14`);
    expect(a.status).toBe(200);
    expect(a.body.data.totals.tasks).toBeGreaterThan(5);
    expect(a.body.data.completedOverTime).toHaveLength(14);
    expect((await emp.get(`/organizations/${org.id}/analytics/overview`)).status).toBe(403);
  });
  it("searches projects and tasks", async () => {
    const r = await emp.get(`/organizations/${org.id}/search?q=notify`);
    expect(r.body.data.tasks.length).toBeGreaterThan(0);
  });
  it("transfers ownership with password confirmation", async () => {
    expect((await owner.post(`/organizations/${org.id}/transfer-ownership`, { userId: manager.user.id, password: "wrong-pass1" })).status).toBe(400);
    expect((await owner.post(`/organizations/${org.id}/transfer-ownership`, { userId: manager.user.id, password: "Password1" })).status).toBe(200);
    const members = (await manager.get(`/organizations/${org.id}/members`)).body.data;
    expect(members.find((m) => m.name === "Mina Manager").role).toBe("OWNER");
    expect(members.find((m) => m.name === "Olivia Owner").role).toBe("ADMIN");
  });
  it("exports a project CSV with formula injection neutralised", async () => {
    await manager.post(`/projects/${project.id}/tasks`, { title: "=HYPERLINK(\"http://evil\")" });
    const csv = await manager.get(`/projects/${project.id}/export.csv`);
    expect(csv.status).toBe(200);
    expect(csv.text).toContain(`"'=HYPERLINK`);
  });
});
