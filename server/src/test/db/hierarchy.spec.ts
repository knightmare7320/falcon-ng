import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createPool, type Pool } from "mysql2";
import Regions from "../../models/regions.ts";
import L4Markets from "../../models/l4Markets.ts";
import L5Markets from "../../models/l5Markets.ts";
import OrgClusters from "../../models/orgClusters.ts";
import Sites from "../../models/sites.ts";
import { NotFoundError } from "../../errors.ts";

// Runs the real models against the real stored procedures in the running
// MySQL container. Skipped unless FALCON_DB_TEST is set; use `npm run test:db`
// (needs the stack up, MySQL published on 127.0.0.1:3306, secrets/mysql.env).
// This is the safety net for changing the SQL, for example the Postgres move.
const ENABLED = !!process.env.FALCON_DB_TEST;

type Level = {
  name: string;
  run: (db: Pool, p: Record<string, unknown>, cb: (err: any, res: any) => void) => void;
  base: Record<string, unknown>;
  orderBy: string;
  parent: boolean;
};

const LEVELS: Level[] = [
  { name: "regions",     run: (d, p, cb) => Regions.getPerf(d, p, cb),     base: {},                orderBy: "name",        parent: false },
  { name: "l4Markets",   run: (d, p, cb) => L4Markets.getPerf(d, p, cb),   base: { regionId: 1 },   orderBy: "name",        parent: false },
  { name: "l5Markets",   run: (d, p, cb) => L5Markets.getPerf(d, p, cb),   base: { l4MarketId: 1 }, orderBy: "name",        parent: true },
  { name: "orgClusters", run: (d, p, cb) => OrgClusters.getPerf(d, p, cb), base: { l5MarketId: 1 }, orderBy: "name",        parent: true },
  { name: "sites",       run: (d, p, cb) => Sites.getPerf(d, p, cb),       base: { groupId: 1 },    orderBy: "cascadeCode", parent: true },
];

describe("browse tables against the real database", { skip: !ENABLED && "set FALCON_DB_TEST=1 (npm run test:db)" }, () => {
  let db: Pool;
  const uncaught: string[] = [];
  const onUncaught = (e: Error) => { uncaught.push(e.message); };
  const realLog = console.log;
  const realError = console.error;

  before(() => {
    process.on("uncaughtException", onUncaught);
    console.log = () => {}; // the sites model logs every query
    console.error = () => {};
    db = createPool({
      host: process.env.FALCON_DB_HOST || "127.0.0.1",
      port: Number(process.env.FALCON_DB_PORT || 3306),
      user: process.env.MYSQL_USER,
      password: process.env.MYSQL_PASSWORD,
      database: "FalconCode",
      allowPublicKeyRetrieval: true,
      ssl: undefined,
    });
  });
  after(() => {
    process.off("uncaughtException", onUncaught);
    console.log = realLog;
    console.error = realError;
    db.end();
  });

  const call = (level: Level, extra: Record<string, unknown>) =>
    new Promise<{ err: any; res: any }>((resolve) => {
      const timer = setTimeout(() => resolve({ err: new Error("no callback (hung or crashed)"), res: null }), 4000);
      level.run(db, { orderBy: level.orderBy, orderDir: "asc", pageNumber: 1, pageSize: 10, filterString: "", ...level.base, ...extra }, (err, res) => {
        clearTimeout(timer);
        resolve({ err, res });
      });
    });

  for (const level of LEVELS) {
    describe(level.name, () => {
      it("returns a header with the group's name (not undefined) and a consistent count", async () => {
        const { err, res } = await call(level, {});
        assert.equal(err, null);
        if (level.name !== "regions") {
          assert.equal(typeof res.id, "number");
          assert.ok(typeof res.name === "string" && res.name.length > 0, `name was ${JSON.stringify(res.name)}`);
        }
        if (level.parent) {
          assert.equal(typeof res.parentId, "number");
          assert.ok(typeof res.parentName === "string" && res.parentName.length > 0);
        }
        assert.ok(res.rows.length > 0 && res.rows.length <= 10);
        assert.ok(res.totalRowCount >= res.rows.length);
        assert.ok(res.rows.every((r: any) => r.id !== undefined && r.name !== undefined), "every row has id and name");
      });

      it("a filter that matches nothing returns 0 rows and total 0, keeps the header, and does not crash", async () => {
        const before = await call(level, {});
        const { err, res } = await call(level, { filterString: "zzzznomatch" });
        assert.equal(err, null);
        assert.equal(res.rows.length, 0);
        assert.equal(res.totalRowCount, 0);
        assert.equal(res.name, before.res.name, "the header must survive an empty filter");
      });

      it("filtering by a known row's name finds it, and the total follows the filter", async () => {
        const first = (await call(level, {})).res;
        const wanted = String(first.rows[0].name);
        const { res } = await call(level, { filterString: wanted });
        assert.ok(res.rows.some((r: any) => r.name === wanted));
        assert.ok(res.totalRowCount >= 1 && res.totalRowCount <= first.totalRowCount);
        assert.ok(res.totalRowCount >= res.rows.length);
        if (res.rows.length < 10) {
          // everything that matched fits on one page, so the total must equal the rows
          assert.equal(res.totalRowCount, res.rows.length, "total ignores the filter");
        }
      });

      it("sorts ascending and descending differently, and pages without overlap", async () => {
        const asc = (await call(level, { orderDir: "asc", pageSize: 2 })).res;
        const desc = (await call(level, { orderDir: "desc", pageSize: 2 })).res;
        assert.equal(asc.rows.length, 2);
        assert.notDeepEqual(asc.rows.map((r: any) => r.id), desc.rows.map((r: any) => r.id));
        const page2 = (await call(level, { orderDir: "asc", pageSize: 2, pageNumber: 2 })).res;
        const seen = new Set(asc.rows.map((r: any) => r.id));
        assert.ok(page2.rows.every((r: any) => !seen.has(r.id)), "page 2 repeats rows from page 1");
      });

      if (level.name !== "regions") {
        it("an id that does not exist is a NotFoundError, not a crash", async () => {
          const key = Object.keys(level.base)[0];
          const { err } = await call(level, { [key]: 999999 });
          assert.ok(!/no callback/.test(String(err?.message)), "request hung");
          assert.ok(err instanceof NotFoundError, `expected NotFoundError, got ${err}`);
        });
      }
    });
  }

  it("raised no uncaught exceptions during any of the above", () => {
    assert.deepEqual(uncaught, []);
  });
});
