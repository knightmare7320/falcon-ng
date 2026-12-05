import { before, after, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import app from "../app.ts";
import { listen, makeFakeDb } from "./helpers.ts";

// Every list endpoint takes the same query string and must hand each value to
// its stored procedure in the right position. These tests exist because
// several endpoints silently dropped sort/filter/paging (name mismatches
// between controller and model) while still returning 200.
const QUERY = "filterString=ab&orderBy=name&orderDir=desc&pageNumber=2&pageSize=3";
const PAGING = ["ab", "name", "desc", 2, 3];

const CASES: { path: string; proc: string; params: unknown[] }[] = [
  { path: `/regions/perf?${QUERY}`,                      proc: "getRegionsPerf",         params: PAGING },
  { path: `/l4Markets/perf/7?${QUERY}`,                  proc: "getL4MarketsPerf",       params: [7, ...PAGING] },
  { path: `/l5Markets/perf/7?${QUERY}`,                  proc: "getL5MarketsPerf",       params: [7, ...PAGING] },
  { path: `/orgClusters/perf/7?${QUERY}`,                proc: "getOrgClustersPerf",     params: [7, ...PAGING] },
  { path: `/sites/perf?type=orgClusterId&id=7&${QUERY}`, proc: "getOrgClusterSitesPerf", params: [7, ...PAGING] },
  { path: `/mscs/perf?${QUERY}`,                         proc: "getMscsPerf",            params: [null, ...PAGING] },
  { path: `/bscs/perf/9?${QUERY}`,                       proc: "getBscsPerf",            params: [9, null, ...PAGING] },
  { path: `/search?q=CH03&pageNumber=2&pageSize=3`,      proc: "getQuickSearch",         params: ["CH03", 2, 3] },
  // the plain (non-perf) lookups: ids and the vendor filter must reach the procedure
  { path: `/regions`,                                    proc: "getRegions",             params: [] },
  { path: `/l4Markets/7`,                                proc: "getL4Markets",           params: [7] },
  { path: `/l5Markets/7`,                                proc: "getL5Markets",           params: [7] },
  { path: `/orgClusters/7`,                              proc: "getOrgClusters",         params: [7] },
  { path: `/mscs?equipmentVendorId=5`,                   proc: "getMscs",                params: [5] },
  { path: `/bscs/9?equipmentVendorId=5`,                 proc: "getBscs",                params: [9, 5] },
];

describe("endpoints pass their parameters to the database", () => {
  let server: Awaited<ReturnType<typeof listen>>;
  let db: ReturnType<typeof makeFakeDb>;

  before(async () => {
    process.env.JWT_SECRET = "test-secret";
    server = await listen(app);
  });
  after(() => server.close());
  beforeEach(() => {
    db = makeFakeDb(() => ({ rows: [[{ totalRowCount: 0, mscName: "an MSC" }], []] }));
    app.locals.db = db;
  });

  for (const { path, proc, params } of CASES) {
    it(`GET ${path.split("?")[0]} calls ${proc} with every parameter in place`, async () => {
      const res = await fetch(server.url + path);
      assert.equal(res.status, 200);
      assert.equal(db.calls.length, 1, "expected exactly one database call");
      const [call] = db.calls;
      assert.ok(
        call.sql.toLowerCase().includes(`falconcode.${proc.toLowerCase()}(`),
        `expected a call to ${proc}, got: ${call.sql}`
      );
      assert.deepEqual(call.params, params);
    });
  }
});
