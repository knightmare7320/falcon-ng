import { before, after, beforeEach, afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import app from "../app.ts";
import { listen, makeFakeDb } from "./helpers.ts";

// Query-string and path parameters are validated before anything reaches the
// database. Bad values are a 400 with a message; they used to become NaN, or an
// array, and fail inside MySQL as a 500.

const withQuery = (base: string, query: string) =>
  query === "" ? base : base + (base.includes("?") ? "&" : "?") + query;

describe("parameter validation", () => {
  let server: Awaited<ReturnType<typeof listen>>;
  let db: ReturnType<typeof makeFakeDb>;
  let logged: unknown[][];
  const realConsoleError = console.error;

  before(async () => {
    process.env.JWT_SECRET = "test-secret";
    server = await listen(app);
  });
  after(() => server.close());
  beforeEach(() => {
    logged = [];
    console.error = (...a: unknown[]) => { logged.push(a); };
    db = makeFakeDb(() => ({ rows: [[{ totalRowCount: 0 }], []] }));
    app.locals.db = db;
  });
  afterEach(() => { console.error = realConsoleError; });

  const get = (path: string) => fetch(server.url + path);
  async function assertRejected(path: string) {
    const res = await get(path);
    assert.equal(res.status, 400, `${path} should be rejected`);
    assert.equal(typeof (await res.json()).message, "string");
    assert.equal(db.calls.length, 0, "the database must not be called");
    assert.equal(logged.length, 0, "a client mistake is not a server error");
  }

  describe("list endpoints: filter, sort and paging", () => {
    const LISTS = [
      "/regions/perf", "/l4Markets/perf/1", "/l5Markets/perf/1", "/orgClusters/perf/1",
      "/sites/perf?type=orgClusterId&id=1", "/mscs/perf", "/bscs/perf",
    ];
    const BAD = [
      "pageNumber=abc", "pageNumber=0", "pageNumber=-1", "pageNumber=1.5", "pageNumber=1e3",
      "pageNumber=1000001", "pageNumber=", "pageNumber=1&pageNumber=2",
      "pageSize=abc", "pageSize=0", "pageSize=101", "pageSize=", "pageSize=-7",
      "orderDir=sideways", "orderDir=asc&orderDir=desc",
      `filterString=${"a".repeat(51)}`, "filterString=a&filterString=b",
      `orderBy=${"a".repeat(51)}`,
    ];
    for (const base of LISTS) {
      for (const query of BAD) {
        it(`GET ${base.split("?")[0]} rejects ?${query.length > 40 ? query.slice(0, 20) + "..." : query}`, () =>
          assertRejected(withQuery(base, query)));
      }
    }

    it("accepts the limits themselves and passes values through in order", async () => {
      const res = await get("/regions/perf?filterString=ab&orderBy=name&orderDir=ASC&pageNumber=1000000&pageSize=100");
      assert.equal(res.status, 200);
      assert.deepEqual(db.calls[0].params, ["ab", "name", "asc", 1_000_000, 100]);
    });

    it("accepts a filter of exactly 50 characters", async () => {
      assert.equal((await get(`/regions/perf?filterString=${"a".repeat(50)}`)).status, 200);
    });

    it("keeps an empty filterString as empty text, and treats everything else as not sent", async () => {
      await get("/regions/perf?filterString=");
      assert.deepEqual(db.calls[0].params, ["", null, null, null, null]);
    });

    // Express 5's "simple" query parser never builds objects: ?filterString[x]=1
    // is a parameter literally named "filterString[x]", which nothing reads.
    it("never turns bracket syntax into an object", async () => {
      const res = await get("/regions/perf?filterString[x]=1&pageNumber[x]=1");
      assert.equal(res.status, 200);
      assert.deepEqual(db.calls[0].params, [null, null, null, null, null]);
    });

    it("sends nulls when nothing is given", async () => {
      await get("/regions/perf");
      assert.deepEqual(db.calls[0].params, [null, null, null, null, null]);
    });

    it("accepts the page sizes the UI offers", async () => {
      for (const size of [7, 15, 30]) {
        assert.equal((await get(`/regions/perf?pageNumber=1&pageSize=${size}`)).status, 200);
      }
    });
  });

  describe("equipmentVendorId (mscs and bscs)", () => {
    const ENDPOINTS = ["/mscs", "/mscs/perf", "/bscs", "/bscs/perf", "/bscs/9", "/bscs/perf/9"];
    for (const base of ENDPOINTS) {
      for (const bad of ["abc", "0", "1.5", "1000000000", "", "1&equipmentVendorId=2"]) {
        it(`GET ${base} rejects equipmentVendorId=${bad}`, () => assertRejected(`${base}?equipmentVendorId=${bad}`));
      }
    }
    it("passes a valid vendor id to the database as a number", async () => {
      await get("/mscs?equipmentVendorId=5");
      assert.deepEqual(db.calls[0].params, [5]);
    });
  });

  describe("search", () => {
    it("rejects a search longer than the 50 characters the procedure accepts", () => assertRejected(`/search?q=${"a".repeat(51)}`));
    it("rejects a repeated q", () => assertRejected("/search?q=a&q=b"));
    it("rejects bad paging", async () => {
      await assertRejected("/search?q=a&pageSize=101");
      await assertRejected("/search?q=a&pageNumber=abc");
    });
    it("passes the search text and paging through", async () => {
      assert.equal((await get("/search?q=CH03&pageNumber=2&pageSize=100")).status, 200);
      assert.deepEqual(db.calls[0].params, ["CH03", 2, 100]);
    });
    it("an empty search is allowed", async () => {
      assert.equal((await get("/search?q=")).status, 200);
      assert.deepEqual(db.calls[0].params, ["", null, null]);
    });
  });

  describe("sites id", () => {
    for (const bad of ["abc", "0", "", "1.5", "1&id=2", "1000000000"]) {
      it(`rejects id=${bad}`, () => assertRejected(`/sites/perf?type=orgClusterId&id=${bad}`));
    }
  });

  describe("geo bounds", () => {
    const FULL = { minLat: "38", maxLat: "39", minLng: "-78", maxLng: "-77" };
    const url = (base: string, over: Record<string, string | undefined>) => {
      const q = { ...FULL, ...over };
      return `${base}?` + Object.entries(q).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${v}`).join("&");
    };
    for (const base of ["/geo/bounds/sites", "/geo/bounds/sectors"]) {
      for (const name of Object.keys(FULL)) {
        it(`${base} rejects a missing ${name}`, () => assertRejected(url(base, { [name]: undefined })));
        for (const bad of ["", "abc", "Infinity", "NaN", "1,5", "0x10", "1e999", "1&" + name + "=2"]) {
          it(`${base} rejects ${name}=${bad}`, () => assertRejected(url(base, { [name]: bad })));
        }
      }
      it(`${base} accepts negatives, decimals, scientific notation and values past +/-180 (map wrap-around)`, async () => {
        const res = await get(url(base, { minLat: "-12.5", maxLat: "1e-7", minLng: "-250.25", maxLng: "%2B200" }));
        assert.notEqual(res.status, 400);
        assert.equal(db.calls.length, 1);
      });
    }
  });

  describe("geo tiles", () => {
    for (const base of ["/geo/tile/sites", "/geo/tile/sectors", "/geo/json/sites"]) {
      for (const bad of ["1.5/1/1", "1e3/1/1", "0x10/1/1", "abc/1/1", "--1/1/1", "1234567890/1/1",
                          "1/1.5/1", "1/abc/1", "1/1/abc", "1/1/1.5", "31/1/1", "-1/1/1"]) {
        // the path is /:Z/:X/:Y, so the first segment is the zoom (31/1/1 and -1/1/1 are bad zooms)
        it(`${base}/${bad} is rejected`, () => assertRejected(`${base}/${bad}`));
      }
      it(`${base} accepts negative x and y (map wrap-around) and zoom 0 and 30`, async () => {
        for (const path of [`${base}/12/-3/-7`, `${base}/0/0/0`, `${base}/30/1/1`]) {
          db.calls.length = 0;
          const res = await get(path);
          assert.notEqual(res.status, 400, path);
          assert.equal(db.calls.length, 1, path);
        }
      });
    }
  });
});
