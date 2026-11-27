import "../src/jobs/workers/index.js";
import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { OutboxEvent } from "../src/models/index.js";
import { processOutbox } from "../src/modules/notifications/outbox.service.js";

export async function setupDb() {
  await connectDatabase();
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
}
export async function teardownDb() {
  await mongoose.connection.dropDatabase();
  await disconnectDatabase();
}
/** Process the outbox and wait until nothing is pending OR in flight (the app's own pump may hold a claim). */
export async function flushOutbox() {
  for (let i = 0; i < 100; i += 1) {
    await processOutbox(100);
    if ((await OutboxEvent.countDocuments({ publishedAt: null })) === 0) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error("Outbox did not drain");
}

/** A signed-in client: keeps cookies, adds the CSRF header, and remembers the active organization. */
export class Client {
  constructor() { this.agent = request.agent(app); this.orgId = null; }
  req(method, url, body) {
    let r = this.agent[method](`/api/v1${url}`).set("X-Requested-With", "WorkSphere");
    if (this.orgId) r = r.set("X-Organization-Id", this.orgId);
    return body !== undefined ? r.send(body) : r;
  }
  get(u) { return this.req("get", u); }
  post(u, b = {}) { return this.req("post", u, b); }
  patch(u, b = {}) { return this.req("patch", u, b); }
  delete(u, b) { return this.req("delete", u, b); }
  async register(name, email, password = "Password1") {
    const res = await this.post("/auth/register", { name, email, password });
    this.user = res.body.data?.user;
    return res;
  }
  async login(email, password = "Password1") { const res = await this.post("/auth/login", { email, password }); this.user = res.body.data?.user; return res; }
}

export async function makeOrg(owner, name = "Acme Co") {
  const res = await owner.post("/organizations", { name });
  owner.orgId = res.body.data.id;
  return res.body.data;
}

/** Create a user, invite them into `orgId` with `role`, and have them accept. Returns their client. */
export async function addMember(owner, org, name, email, role) {
  const inv = await owner.post(`/organizations/${org.id}/invitations`, { email, role });
  const token = new URL(inv.body.data.devInviteUrl).searchParams.get("token");
  const c = new Client();
  await c.register(name, email);
  const acc = await c.post("/invitations/accept", { token });
  if (acc.status !== 200) throw new Error(`accept failed: ${JSON.stringify(acc.body)}`);
  c.orgId = org.id;
  return c;
}

export async function makeProject(client, orgId, { key = "WEB", name = "Website" } = {}) {
  const ws = await client.post(`/organizations/${orgId}/workspaces`, { name: "Product" });
  const p = await client.post(`/organizations/${orgId}/projects`, { workspaceId: ws.body.data.id, name, key });
  return { workspace: ws.body.data, project: p.body.data, res: p };
}
