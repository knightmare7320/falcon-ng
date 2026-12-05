import { before, after, beforeEach, afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import app from "../app.ts";
import { NotFoundError, sendError } from "../errors.ts";
import { listen, makeFakeDb } from "./helpers.ts";
import { PUBLIC_READS } from "./paths.ts";

// What a MySQL driver error looks like. It carries the SQL text and the database
// user name, none of which may ever reach a client.
const driverError = () =>
  Object.assign(new Error("SELECT command denied to user 'falcon'@'%' for table 'UserLogin'"), {
    code: "ER_TABLEACCESS_DENIED_ERROR",
    sqlMessage: "SELECT command denied to user 'falcon'@'%'",
    sql: "CALL FalconCode.getRegions()",
  });

describe("error responses", () => {
  let server: Awaited<ReturnType<typeof listen>>;
  let logged: unknown[][];
  const realConsoleError = console.error;

  before(async () => {
    process.env.JWT_SECRET = "test-secret";
    server = await listen(app);
  });
  after(() => server.close());
  beforeEach(() => {
    logged = [];
    console.error = (...args: unknown[]) => { logged.push(args); };
  });
  afterEach(() => { console.error = realConsoleError; });

  const get = (path: string) => fetch(server.url + path);

  describe("a database failure", () => {
    for (const path of PUBLIC_READS) {
      it(`GET ${path} returns a generic 500, leaks nothing, and is logged once`, async () => {
        app.locals.db = makeFakeDb(() => ({ err: driverError() }));
        const res = await get(path);
        const text = await res.text();
        assert.equal(res.status, 500);
        assert.deepEqual(JSON.parse(text), { message: "Internal server error." });
        for (const secret of ["falcon", "SELECT", "CALL", "ER_", "sql"]) {
          assert.ok(!text.includes(secret), `response leaked "${secret}"`);
        }
        assert.equal(logged.length, 1, `expected exactly one log entry, got ${logged.length}`);
      });
    }

    it("an exception thrown inside a handler also gets a generic JSON 500, no stack trace", async () => {
      app.locals.db = { query() { throw new Error("boom: secret detail"); } };
      const res = await get("/regions");
      const text = await res.text();
      assert.equal(res.status, 500);
      assert.match(res.headers.get("content-type") ?? "", /json/);
      assert.deepEqual(JSON.parse(text), { message: "Internal server error." });
      assert.equal(logged.length, 1);
    });
  });

  describe("an id that does not exist", () => {
    for (const [path, what] of [
      ["/l4Markets/perf/7", /region/i],
      ["/l5Markets/perf/7", /l4 market/i],
      ["/orgClusters/perf/7", /l5 market/i],
      ["/sites/perf?type=orgClusterId&id=7", /cluster/i],
      ["/site/NOSUCHSITE", /site/i],
    ] as [string, RegExp][]) {
      it(`GET ${path.split("?")[0]} returns 404 with a message, and is not logged as an error`, async () => {
        app.locals.db = makeFakeDb(() => ({ rows: [[], []] }));
        const res = await get(path);
        assert.equal(res.status, 404);
        const body = await res.json();
        assert.match(body.message, /not found/i);
        assert.match(body.message, what);
        assert.equal(logged.length, 0);
      });
    }
  });

  describe("bad input is a 400 and never reaches the database", () => {
    const BAD = [
      "/l4Markets/perf/abc", "/l4Markets/abc", "/l4Markets/perf/1.5", "/l4Markets/perf/99999999999",
      "/l5Markets/perf/abc", "/orgClusters/perf/abc", "/bscs/perf/abc", "/bscs/abc",
      "/sites/perf?type=orgClusterId&id=abc",
      "/geo/bounds/sites?minLat=abc&maxLat=2&minLng=1&maxLng=2",
      "/geo/bounds/sectors",
      "/geo/tile/sites/x/1/1", "/geo/tile/sectors/1/1/x", "/geo/json/sites/1/x/1",
    ];
    for (const path of BAD) {
      it(`GET ${path}`, async () => {
        const db = makeFakeDb(() => ({ rows: [[{}], []] }));
        app.locals.db = db;
        const res = await get(path);
        assert.equal(res.status, 400);
        assert.equal(typeof (await res.json()).message, "string");
        assert.equal(db.calls.length, 0, "the database must not be called");
        assert.equal(logged.length, 0);
      });
    }

    it("PUT /site/abc", async () => {
      const db = makeFakeDb();
      app.locals.db = db;
      const token = jwt.sign({ userId: 3, fullName: "Brian Knight" }, "test-secret", { expiresIn: "1h" });
      const res = await fetch(`${server.url}/site/abc`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: "{}",
      });
      assert.equal(res.status, 400);
      assert.equal(db.calls.length, 0);
    });
  });

  describe("a bad request body", () => {
    const post = (body: string) =>
      fetch(`${server.url}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body });

    it("malformed JSON is a JSON 400, not an HTML page with a stack trace", async () => {
      const res = await post("{this is not json");
      const text = await res.text();
      assert.equal(res.status, 400);
      assert.match(res.headers.get("content-type") ?? "", /json/);
      assert.equal(typeof JSON.parse(text).message, "string");
      assert.ok(!/node_modules|\n\s+at /.test(text), "response contains a stack trace");
      assert.equal(logged.length, 0, "a client mistake is not a server error");
    });

    it("an oversized body is a JSON 413", async () => {
      const res = await post(JSON.stringify({ username: "a", password: "x".repeat(200_000) }));
      assert.equal(res.status, 413);
      assert.match(res.headers.get("content-type") ?? "", /json/);
    });
  });
});

describe("sendError", () => {
  function fakeRes() {
    const r: any = { code: 0, body: undefined };
    r.status = (c: number) => { r.code = c; return r; };
    r.json = (b: unknown) => { r.body = b; return r; };
    return r;
  }
  const realConsoleError = console.error;
  beforeEach(() => { console.error = () => {}; });
  afterEach(() => { console.error = realConsoleError; });

  it("maps NotFoundError to 404 with its own message", () => {
    const res = fakeRes();
    sendError(res, new NotFoundError("Region not found."));
    assert.deepEqual([res.code, res.body], [404, { message: "Region not found." }]);
  });

  it("passes through a client error from Express middleware", () => {
    const res = fakeRes();
    sendError(res, Object.assign(new Error("request entity too large"), { status: 413, expose: true }));
    assert.deepEqual([res.code, res.body], [413, { message: "request entity too large" }]);
  });

  it("does not trust a 4xx status that is not marked safe to expose", () => {
    const res = fakeRes();
    sendError(res, Object.assign(new Error("internal detail"), { status: 400 }));
    assert.deepEqual([res.code, res.body], [500, { message: "Internal server error." }]);
  });

  it("does not turn a 5xx status into anything but the generic 500", () => {
    const res = fakeRes();
    sendError(res, Object.assign(new Error("x"), { status: 503, expose: true }));
    assert.deepEqual([res.code, res.body], [500, { message: "Internal server error." }]);
  });

  for (const [label, value] of [["a string", "oops"], ["null", null], ["undefined", undefined], ["a plain object", { code: "X" }]] as const) {
    it(`handles ${label} as the error without throwing`, () => {
      const res = fakeRes();
      assert.doesNotThrow(() => sendError(res, value));
      assert.deepEqual([res.code, res.body], [500, { message: "Internal server error." }]);
    });
  }
});
