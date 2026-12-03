import { afterEach, before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import { requireAuth } from "../middleware/auth.ts";
import { listen } from "./helpers.ts";

const SECRET = "test-secret";
const payload = { userId: 3, fullName: "Brian Knight" };
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");

describe("requireAuth", () => {
  let server: Awaited<ReturnType<typeof listen>>;

  before(async () => {
    process.env.JWT_SECRET = SECRET;
    const app = express();
    app.put("/x", requireAuth, (_req, res) => res.json({ user: res.locals.user }));
    server = await listen(app);
  });
  after(() => server.close());
  afterEach(() => { process.env.JWT_SECRET = SECRET; });

  const call = (authorization?: string) =>
    fetch(`${server.url}/x`, { method: "PUT", headers: authorization ? { Authorization: authorization } : {} });

  it("accepts a valid token and exposes the user on res.locals", async () => {
    const token = jwt.sign(payload, SECRET, { expiresIn: "1h" });
    const res = await call(`Bearer ${token}`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { user: payload });
  });

  it("accepts the Bearer scheme in any letter case", async () => {
    const res = await call(`bearer ${jwt.sign(payload, SECRET)}`);
    assert.equal(res.status, 200);
  });

  const rejected: [string, () => string | undefined][] = [
    ["no Authorization header", () => undefined],
    ["a non-Bearer scheme", () => "Basic abc"],
    ["Bearer with no token", () => "Bearer"],
    ["a malformed token", () => "Bearer not.a.jwt"],
    ["a token signed with the wrong secret", () => `Bearer ${jwt.sign(payload, "other-secret")}`],
    ["an expired token", () => `Bearer ${jwt.sign(payload, SECRET, { expiresIn: -10 })}`],
    ["an unsigned (alg none) token", () => `Bearer ${b64({ alg: "none", typ: "JWT" })}.${b64(payload)}.`],
    ["a token using a different algorithm (HS512)", () => `Bearer ${jwt.sign(payload, SECRET, { algorithm: "HS512" })}`],
    ["a valid token without a numeric userId", () => `Bearer ${jwt.sign({ foo: 1 }, SECRET)}`],
    ["a token whose userId is a string", () => `Bearer ${jwt.sign({ userId: "3", fullName: "x" }, SECRET)}`],
  ];
  for (const [name, header] of rejected) {
    it(`rejects ${name} with 401`, async () => {
      const res = await call(header());
      assert.equal(res.status, 401);
      assert.ok(res.headers.get("www-authenticate")?.startsWith("Bearer"));
    });
  }

  it("fails closed with 500 when JWT_SECRET is not configured", async () => {
    const token = jwt.sign(payload, SECRET);
    delete process.env.JWT_SECRET;
    const res = await call(`Bearer ${token}`);
    assert.equal(res.status, 500);
  });
});
