import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import app from "../app.ts";
import { requireAuth } from "../middleware/auth.ts";
import { listen, makeFakeDb } from "./helpers.ts";

const SECRET = "test-secret";

// Owner decision (see steering): reads stay anonymous-accessible. If a read is
// ever deliberately tightened, move it out of this list in the same commit.
const PUBLIC_READS = [
  "/regions", "/regions/perf",
  "/l4Markets", "/l4Markets/perf/1",
  "/l5Markets", "/l5Markets/perf/1",
  "/orgClusters", "/orgClusters/perf/1",
  "/mscs", "/mscs/perf",
  "/bscs", "/bscs/perf",
  "/sites/perf",
  "/search?q=CH03",
  "/geo/bounds/sites?minLat=1&maxLat=2&minLng=1&maxLng=2",
  "/geo/tile/sites/1/1/1",
  "/site/siteTypes", "/site/repairPriorities", "/site/structureTypes", "/site/timezones",
  "/site/CH03XC254", "/site/CH03XC254/bts", "/site/CH03XC254/sectors",
  "/site/CH03XC254/carriers", "/site/CH03XC254/nearest",
];

describe("route access rules", () => {
  let server: Awaited<ReturnType<typeof listen>>;

  before(async () => {
    process.env.JWT_SECRET = SECRET;
    // Generic result sets: enough shape for every model to read from.
    app.locals.db = makeFakeDb(() => ({ rows: [[{ totalRowCount: 0 }], [{}], [{}]] }));
    server = await listen(app);
  });
  after(() => server.close());

  for (const path of PUBLIC_READS) {
    it(`GET ${path} needs no token`, async () => {
      const res = await fetch(server.url + path);
      assert.notEqual(res.status, 401, "anonymous read was rejected");
      assert.notEqual(res.status, 403, "anonymous read was forbidden");
    });
  }

  it("PUT /site/:id is rejected without a token", async () => {
    const res = await fetch(`${server.url}/site/1`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cascadeCode: "CH03XC254" }),
    });
    assert.equal(res.status, 401);
  });

  it("PUT /site/:id is rejected with a bad token", async () => {
    const res = await fetch(`${server.url}/site/1`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: "Bearer nope" },
      body: "{}",
    });
    assert.equal(res.status, 401);
  });

  it("PUT /site/:id reaches the handler with a valid token", async () => {
    const token = jwt.sign({ userId: 3, fullName: "Brian Knight" }, SECRET, { expiresIn: "1h" });
    const res = await fetch(`${server.url}/site/1`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ cascadeCode: "CH03XC254" }),
    });
    assert.equal(res.status, 200);
  });

  it("answers unknown paths with a JSON 404", async () => {
    const res = await fetch(`${server.url}/nope`);
    assert.equal(res.status, 404);
    assert.match(res.headers.get("content-type") ?? "", /json/);
  });

  // Enforces the project rule: every write route must use requireAuth.
  it("every POST/PUT/PATCH/DELETE route is protected, except login and logout", () => {
    const root = (app as any)._router ?? (app as any).router; // Express 4 / 5
    assert.ok(root?.stack, "could not inspect the router (Express internals changed?)");
    const offenders: string[] = [];
    const walk = (stack: any[], prefix: string) => {
      for (const layer of stack) {
        if (layer.route) {
          const methods = Object.keys(layer.route.methods).filter((m) => m !== "get" && m !== "head" && m !== "options");
          if (methods.length === 0) continue;
          const guarded = layer.route.stack.some((l: any) => l.handle === requireAuth);
          const publicAuthRoute = layer.route.stack.some((l: any) => ["login", "logout"].includes(l.handle.name));
          if (!guarded && !publicAuthRoute) offenders.push(`${methods.join(",").toUpperCase()} ${prefix}${layer.route.path}`);
        } else if (layer.handle?.stack) {
          walk(layer.handle.stack, prefix);
        }
      }
    };
    walk(root.stack, "");
    assert.deepEqual(offenders, [], `write routes without requireAuth: ${offenders.join(", ")}`);
  });
});
