import { before, after, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import authRoutes from "../routes/auth.ts";
import { listen, makeFakeDb } from "./helpers.ts";

const SECRET = "test-secret";
const PASSWORD = "demo123$";

// One user row as the model's SELECT would return it.
function userRow(overrides: Record<string, unknown> = {}) {
  return {
    userId: 3,
    userName: "test@test.com",
    password: bcrypt.hashSync(PASSWORD, 4),
    firstName: "Brian",
    lastName: "Knight",
    failedLoginCount: 0,
    requirePasswordChange: 0,
    ...overrides,
  };
}

describe("POST /auth/login", () => {
  let server: Awaited<ReturnType<typeof listen>>;
  let db: ReturnType<typeof makeFakeDb>;
  let currentUser: ReturnType<typeof userRow> | undefined;
  let dbError: Error | null;

  before(async () => {
    process.env.JWT_SECRET = SECRET;
    const app = express();
    app.use(express.json());
    app.use("/auth", authRoutes);
    // The controllers read req.app.locals.db; hand them whichever fake the current test set up.
    Object.defineProperty(app.locals, "db", { get: () => db });
    server = await listen(app);
  });
  after(() => server.close());

  beforeEach(() => {
    currentUser = userRow();
    dbError = null;
    db = makeFakeDb((sql) => {
      if (dbError) return { err: dbError };
      if (sql.includes("SELECT")) return { rows: currentUser ? [currentUser] : [] };
      return { rows: { affectedRows: 1 } };
    });
  });

  const login = (body: object) =>
    fetch(`${server.url}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  const updates = () => db.calls.filter((c) => c.sql.includes("UPDATE"));

  it("returns a camelCase session with a signed 1h token for correct credentials", async () => {
    const res = await login({ username: "test@test.com", password: PASSWORD });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(Object.keys(body).sort(), ["expiresIn", "fullName", "token", "userId"]);
    assert.equal(body.userId, "3");
    assert.equal(body.fullName, "Brian Knight");
    assert.equal(body.expiresIn, "1h");

    const claims = jwt.verify(body.token, SECRET, { algorithms: ["HS256"] }) as jwt.JwtPayload;
    assert.equal(claims.userId, 3);
    assert.equal(claims.fullName, "Brian Knight");
    assert.equal(claims.exp! - claims.iat!, 3600);
  });

  it("never returns the password hash", async () => {
    const res = await login({ username: "test@test.com", password: PASSWORD });
    assert.ok(!JSON.stringify(await res.json()).includes("$2"));
  });

  it("records a success: resets failures and stamps the login", async () => {
    await login({ username: "test@test.com", password: PASSWORD });
    const [update] = updates();
    assert.ok(update, "expected an UPDATE");
    assert.match(update.sql, /lastLoginSuccess/);
    assert.match(update.sql, /failedLoginCount\s*=\s*0/);
    assert.deepEqual(update.params, [3]);
  });

  it("looks the user up by trimmed, lower-cased username", async () => {
    await login({ username: "  TEST@Test.com ", password: PASSWORD });
    const select = db.calls.find((c) => c.sql.includes("SELECT"))!;
    assert.deepEqual(select.params, ["test@test.com"]);
  });

  it("rejects a wrong password with 401 and counts the failed attempt", async () => {
    const res = await login({ username: "test@test.com", password: "nope" });
    assert.equal(res.status, 401);
    assert.equal((await res.json()).message, "Invalid login.");
    const [update] = updates();
    assert.match(update.sql, /failedLoginCount\s*=\s*failedLoginCount\s*\+\s*1/);
    assert.deepEqual(update.params, [3]);
  });

  it("rejects an unknown user with the same 401 message, and records nothing", async () => {
    currentUser = undefined;
    const res = await login({ username: "nobody@x.com", password: "x" });
    assert.equal(res.status, 401);
    assert.equal((await res.json()).message, "Invalid login.");
    assert.equal(updates().length, 0);
  });

  it("locks the account after 10 failures, even for the correct password", async () => {
    currentUser = userRow({ failedLoginCount: 10 });
    const res = await login({ username: "test@test.com", password: PASSWORD });
    assert.equal(res.status, 401);
    assert.match((await res.json()).message, /locked/i);
    assert.equal(updates().length, 0);
  });

  it("still allows a login at 9 failures", async () => {
    currentUser = userRow({ failedLoginCount: 9 });
    const res = await login({ username: "test@test.com", password: PASSWORD });
    assert.equal(res.status, 200);
  });

  it("uses just the last name when the user has no first name", async () => {
    currentUser = userRow({ firstName: null, lastName: "Falcon Automation" });
    const res = await login({ username: "test@test.com", password: PASSWORD });
    assert.equal((await res.json()).fullName, "Falcon Automation");
  });

  for (const [name, body] of [
    ["no body fields", {}],
    ["a missing password", { username: "test@test.com" }],
    ["a missing username", { password: PASSWORD }],
    ["an empty password", { username: "test@test.com", password: "" }],
    ["a numeric username", { username: 42, password: PASSWORD }],
    ["an object password", { username: "test@test.com", password: { $gt: "" } }],
  ] as [string, object][]) {
    it(`returns 400 for ${name}, without touching the database`, async () => {
      const res = await login(body);
      assert.equal(res.status, 400);
      assert.equal(db.calls.length, 0);
    });
  }

  // Express 5 leaves req.body undefined when the JSON parser did not run.
  for (const [name, init] of [
    ["no body at all", {}],
    ["a form-encoded body", { headers: { "Content-Type": "text/plain" }, body: "username=a&password=b" }],
  ] as [string, RequestInit][]) {
    it(`returns 400 (not a crash) for ${name}`, async () => {
      const res = await fetch(`${server.url}/auth/login`, { method: "POST", ...init });
      assert.equal(res.status, 400);
      assert.equal(db.calls.length, 0);
    });
  }

  it("returns a generic 500 (no internals) when the database fails", async () => {
    dbError = new Error("SELECT command denied to user 'falcon'");
    const res = await login({ username: "test@test.com", password: PASSWORD });
    assert.equal(res.status, 500);
    const text = JSON.stringify(await res.json());
    assert.match(text, /Login error/);
    assert.ok(!text.includes("denied"));
  });
});
