import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Client, setupDb, teardownDb, makeOrg, addMember, makeProject } from "./helpers.js";
import { AuditLog } from "../src/models/index.js";

let ownerA, ownerB, orgA, orgB, projA, projB, taskB, employeeA, viewerA, managerA;

beforeAll(async () => {
  await setupDb();
  ownerA = new Client(); await ownerA.register("Owner A", "a@example.com"); orgA = await makeOrg(ownerA, "Alpha Inc");
  ownerB = new Client(); await ownerB.register("Owner B", "b@example.com"); orgB = await makeOrg(ownerB, "Beta Inc");
  projA = (await makeProject(ownerA, orgA.id, { key: "ALP" })).project;
  projB = (await makeProject(ownerB, orgB.id, { key: "BET" })).project;
  taskB = (await ownerB.post(`/projects/${projB.id}/tasks`, { title: "Secret beta task" })).body.data;
  managerA = await addMember(ownerA, orgA, "Manny Manager", "m@example.com", "MANAGER");
  employeeA = await addMember(ownerA, orgA, "Emma Employee", "e@example.com", "EMPLOYEE");
  viewerA = await addMember(ownerA, orgA, "Vic Viewer", "v@example.com", "VIEWER");
});
afterAll(teardownDb);

describe("tenant isolation", () => {
  it("hides another organization from non-members (404, not 403)", async () => {
    expect((await ownerA.get(`/organizations/${orgB.id}`)).status).toBe(404);
    expect((await ownerA.get(`/organizations/${orgB.id}/members`)).status).toBe(404);
  });
  it("blocks reading a foreign project/task by id even with a forged org header", async () => {
    ownerA.orgId = orgB.id;
    expect((await ownerA.get(`/projects/${projB.id}`)).status).toBe(404);
    ownerA.orgId = orgA.id;
    expect((await ownerA.get(`/projects/${projB.id}`)).status).toBe(404);
    expect((await ownerA.get(`/tasks/${taskB.id}`)).status).toBe(404);
  });
  it("blocks updating or deleting a foreign task", async () => {
    expect((await ownerA.patch(`/tasks/${taskB.id}`, { title: "hacked" })).status).toBe(404);
    expect((await ownerA.delete(`/tasks/${taskB.id}`)).status).toBe(404);
  });
  it("rejects assignees from another organization", async () => {
    const res = await ownerA.post(`/projects/${projA.id}/tasks`, { title: "Cross tenant", assigneeId: ownerB.user.id });
    expect(res.status).toBe(400);
  });
  it("lists only own organizations", async () => {
    const list = await ownerA.get("/organizations");
    expect(list.body.data.map((o) => o.name)).toEqual(["Alpha Inc"]);
  });
});

describe("role-based access control", () => {
  it("viewer cannot create projects, tasks or comments", async () => {
    const ws = (await ownerA.get(`/organizations/${orgA.id}/workspaces`)).body.data[0];
    expect((await viewerA.post(`/organizations/${orgA.id}/projects`, { workspaceId: ws.id, name: "Nope", key: "NOPE" })).status).toBe(403);
    expect((await viewerA.post(`/projects/${projA.id}/tasks`, { title: "Nope task" })).status).toBe(403);
  });
  it("employee cannot invite, change roles or see billing/audit", async () => {
    expect((await employeeA.post(`/organizations/${orgA.id}/invitations`, { email: "x@example.com", role: "VIEWER" })).status).toBe(403);
    expect((await employeeA.patch(`/organizations/${orgA.id}/members/${employeeA.user.id}`, { role: "ADMIN" })).status).toBe(403);
    expect((await employeeA.get(`/organizations/${orgA.id}/billing`)).status).toBe(403);
    expect((await employeeA.get(`/organizations/${orgA.id}/audit-logs`)).status).toBe(403);
  });
  it("manager can create work but cannot manage billing or invite admins", async () => {
    expect((await managerA.post(`/projects/${projA.id}/tasks`, { title: "Manager task" })).status).toBe(201);
    expect((await managerA.post(`/organizations/${orgA.id}/billing/checkout`, { planCode: "pro" })).status).toBe(403);
    expect((await managerA.post(`/organizations/${orgA.id}/invitations`, { email: "y@example.com", role: "ADMIN" })).status).toBe(403);
  });
  it("admin cannot do owner-only actions; owner role cannot be changed", async () => {
    const admin = await addMember(ownerA, orgA, "Addy Admin", "ad@example.com", "ADMIN");
    expect((await admin.post(`/organizations/${orgA.id}/billing/checkout`, { planCode: "pro" })).status).toBe(403);
    expect((await admin.delete(`/organizations/${orgA.id}`, { confirmName: "Alpha Inc" })).status).toBe(403);
    expect((await admin.patch(`/organizations/${orgA.id}/members/${ownerA.user.id}`, { role: "VIEWER" })).status).toBe(403);
    expect((await admin.patch(`/organizations/${orgA.id}/members/${employeeA.user.id}`, { role: "MANAGER" })).status).toBe(200);
    expect((await admin.patch(`/organizations/${orgA.id}/members/${employeeA.user.id}`, { role: "EMPLOYEE" })).status).toBe(200);
    expect((await admin.patch(`/organizations/${orgA.id}/members/${admin.user.id}`, { role: "OWNER" })).status).toBe(403);
  });
  it("a user holds different roles in different organizations", async () => {
    const owner = ownerA;
    const sharedOrg = await makeOrg(ownerB, "Gamma"); ownerB.orgId = orgB.id;
    const inv = await ownerB.post(`/organizations/${sharedOrg.id}/invitations`, { email: "a@example.com", role: "VIEWER" });
    await owner.post("/invitations/accept", { token: new URL(inv.body.data.devInviteUrl).searchParams.get("token") });
    const orgs = (await owner.get("/organizations")).body.data;
    expect(orgs.find((o) => o.name === "Gamma").role).toBe("VIEWER");
    expect(orgs.find((o) => o.name === "Alpha Inc").role).toBe("OWNER");
  });
  it("private projects are invisible to non-members", async () => {
    const ws = (await ownerA.get(`/organizations/${orgA.id}/workspaces`)).body.data[0];
    const p = (await ownerA.post(`/organizations/${orgA.id}/projects`, { workspaceId: ws.id, name: "Secret", key: "SEC", visibility: "PRIVATE" })).body.data;
    expect((await employeeA.get(`/projects/${p.id}`)).status).toBe(404);
    expect((await ownerA.post(`/projects/${p.id}/members`, { userId: employeeA.user.id })).status).toBe(201);
    expect((await employeeA.get(`/projects/${p.id}`)).status).toBe(200);
  });
});

describe("audit trail", () => {
  it("records sensitive changes and exposes no write routes", async () => {
    const logs = await ownerA.get(`/organizations/${orgA.id}/audit-logs?limit=100`);
    const actions = logs.body.data.map((l) => l.action);
    expect(actions).toContain("organization.created");
    expect(actions).toContain("member.role_changed");
    expect(actions).toContain("project.created");
    expect((await ownerA.patch(`/organizations/${orgA.id}/audit-logs`, {})).status).toBe(404);
    expect(await AuditLog.countDocuments({ organizationId: orgB.id })).toBeGreaterThan(0);
    expect(logs.body.data.every((l) => String(l.organizationId) === orgA.id)).toBe(true);
  });
});
