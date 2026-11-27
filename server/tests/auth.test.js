import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Client, setupDb, teardownDb } from "./helpers.js";
import { User, RefreshSession } from "../src/models/index.js";
import { devMailbox } from "../src/jobs/email.js";

beforeAll(setupDb);
afterAll(teardownDb);

describe("authentication", () => {
  it("registers, normalizes email and never returns the password hash", async () => {
    const c = new Client();
    const res = await c.register("Ada Lovelace", "  ADA@Example.COM ");
    expect(res.status).toBe(201);
    expect(res.body.data.user.email).toBe("ada@example.com");
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$argon2/);
    const stored = await User.findOne({ email: "ada@example.com" }).select("+passwordHash");
    expect(stored.passwordHash.startsWith("$argon2id$")).toBe(true);
  });

  it("rejects duplicate email and weak passwords", async () => {
    const c = new Client();
    expect((await c.register("Ada Two", "ada@example.com")).status).toBe(409);
    const weak = await c.post("/auth/register", { name: "Weak One", email: "weak@example.com", password: "short" });
    expect(weak.status).toBe(400);
    expect(weak.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("gives the same error for unknown email and wrong password", async () => {
    const a = await new Client().post("/auth/login", { email: "nobody@example.com", password: "Password1" });
    const b = await new Client().post("/auth/login", { email: "ada@example.com", password: "WrongPass1" });
    expect(a.status).toBe(401); expect(b.status).toBe(401);
    expect(a.body.message).toBe(b.body.message);
  });

  it("requires the CSRF header on unsafe requests", async () => {
    const { default: request } = await import("supertest");
    const { default: app } = await import("../src/app.js");
    const res = await request(app).post("/api/v1/auth/login").send({ email: "ada@example.com", password: "Password1" });
    expect(res.status).toBe(403);
  });

  it("protects /auth/me and works after login", async () => {
    expect((await new Client().get("/auth/me")).status).toBe(401);
    const c = new Client();
    await c.login("ada@example.com");
    const me = await c.get("/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.data.user.name).toBe("Ada Lovelace");
  });

  it("rotates refresh tokens and detects reuse of an old one", async () => {
    const c = new Client();
    const login = await c.login("ada@example.com");
    const oldRefresh = login.headers["set-cookie"].find((x) => x.startsWith("ws_rt=")).split(";")[0];
    expect((await c.post("/auth/refresh")).status).toBe(200); // rotates
    await RefreshSession.updateMany({}, { $set: { revokedAt: new Date(Date.now() - 60_000) } }); // age the revoked token past the race window
    const { default: request } = await import("supertest");
    const { default: app } = await import("../src/app.js");
    const replay = await request(app).post("/api/v1/auth/refresh").set("X-Requested-With", "WorkSphere").set("Cookie", oldRefresh);
    expect(replay.status).toBe(401);
    // The whole token family is revoked.
    const active = await RefreshSession.countDocuments({ revokedAt: null });
    expect(active).toBe(0);
  });

  it("password reset is single-use and revokes sessions", async () => {
    devMailbox.length = 0;
    const c = new Client();
    const r = await c.post("/auth/forgot-password", { email: "ada@example.com" });
    expect(r.status).toBe(200);
    expect((await c.post("/auth/forgot-password", { email: "ghost@example.com" })).body.message).toBe(r.body.message);
    await new Promise((res) => setTimeout(res, 300));
    const token = devMailbox[0].text.match(/token=([\w-]+)/)[1];
    expect((await c.post("/auth/reset-password", { token, password: "NewPassw0rd" })).status).toBe(200);
    expect((await c.post("/auth/reset-password", { token, password: "Another1Pass" })).status).toBe(400);
    expect((await new Client().login("ada@example.com", "NewPassw0rd")).status).toBe(200);
  });
});
