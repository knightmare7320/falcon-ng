import { describe, it } from "node:test";
import assert from "node:assert/strict";
import L4Markets from "../models/l4Markets.ts";
import L5Markets from "../models/l5Markets.ts";
import OrgClusters from "../models/orgClusters.ts";
import Sites from "../models/sites.ts";
import Bscs from "../models/bscs.ts";
import { NotFoundError } from "../errors.ts";
import { makeFakeDb } from "./helpers.ts";

// The browse tables: each stored procedure returns a header row (the group being
// browsed, its parent, and the filtered row count) followed by the rows. The
// models turn that into { id, name, parentId?, parentName?, totalRowCount, rows }.
// The callback is invoked synchronously, so a model that throws makes
// assert.doesNotThrow fail (in production that throw would crash the server).

const LEVELS = [
  {
    name: "l4Markets",
    run: (db: unknown, cb: any) =>
      L4Markets.getPerf(db, { regionId: 1, filterString: "", orderBy: "name", orderDir: "asc", pageNumber: 1, pageSize: 10 }, cb),
    header: { groupId: 1, groupName: "South", totalRowCount: 6 },
    row: { l4MarketId: 11, l4MarketName: "Southeast", setupAttempts: null },
    expectParent: false,
  },
  {
    name: "l5Markets",
    run: (db: unknown, cb: any) =>
      L5Markets.getPerf(db, { l4MarketId: 1, filterString: "", orderBy: "name", orderDir: "asc", pageNumber: 1, pageSize: 10 }, cb),
    header: { parentId: 1, parentName: "South", groupId: 11, groupName: "Southeast", totalRowCount: 5 },
    row: { l5MarketId: 21, l5MarketName: "Atlanta", setupAttempts: null },
    expectParent: true,
  },
  {
    name: "orgClusters",
    run: (db: unknown, cb: any) =>
      OrgClusters.getPerf(db, { l5MarketId: 1, filterString: "", orderBy: "name", orderDir: "asc", pageNumber: 1, pageSize: 10 }, cb),
    header: { parentId: 11, parentName: "Southeast", groupId: 21, groupName: "Atlanta", totalRowCount: 5 },
    row: { orgClusterId: 31, orgClusterName: "Enterprise", setupAttempts: null },
    expectParent: true,
  },
  {
    name: "sites",
    run: (db: unknown, cb: any) =>
      Sites.getPerf(db, { groupId: 1, filterString: "", orderBy: "cascadeCode", orderDir: "asc", pageNumber: 1, pageSize: 10 }, cb),
    header: { parentId: 21, parentName: "Atlanta", groupId: 31, groupName: "Enterprise", totalRowCount: 187 },
    row: { siteId: 5, cascadeCode: "BI99XT003", siteName: "Tower", setupAttempts: null },
    expectParent: true,
  },
] as const;

function collect(run: (db: unknown, cb: any) => void, db: unknown) {
  let outcome: { err: unknown; res: any } | undefined;
  assert.doesNotThrow(() => run(db, (err: unknown, res: any) => { outcome = { err, res }; }));
  assert.ok(outcome, "the model never called back");
  return outcome!;
}

for (const level of LEVELS) {
  describe(`${level.name} getPerf`, () => {
    it("returns the group's id and name from the header row", () => {
      const db = makeFakeDb(() => ({ rows: [[level.header], [level.row]] }));
      const { err, res } = collect(level.run, db);
      assert.equal(err, null);
      assert.equal(res.id, level.header.groupId);
      assert.equal(res.name, level.header.groupName);
      assert.equal(res.totalRowCount, level.header.totalRowCount);
    });

    it(level.expectParent ? "returns the parent id and name" : "has no parent", () => {
      const db = makeFakeDb(() => ({ rows: [[level.header], [level.row]] }));
      const { res } = collect(level.run, db);
      if (level.expectParent) {
        assert.equal(res.parentId, (level.header as any).parentId);
        assert.equal(res.parentName, (level.header as any).parentName);
      } else {
        assert.equal(res.parentId, undefined);
      }
    });

    it("renames each row's key columns to id and name and keeps the rest", () => {
      const db = makeFakeDb(() => ({ rows: [[level.header], [level.row]] }));
      const { res } = collect(level.run, db);
      assert.equal(res.rows.length, 1);
      assert.ok(typeof res.rows[0].id === "number", "row id");
      assert.ok(typeof res.rows[0].name === "string", "row name");
      assert.ok("setupAttempts" in res.rows[0], "other columns are kept");
    });

    it("reports an unknown id as a NotFoundError instead of throwing (no header row)", () => {
      const db = makeFakeDb(() => ({ rows: [[], []] }));
      const { err, res } = collect(level.run, db);
      assert.ok(err instanceof NotFoundError, "expected a NotFoundError for an id that does not exist");
      assert.equal(res, null);
    });

    it("passes a database error through to the caller", () => {
      const db = makeFakeDb(() => ({ err: new Error("db down") }));
      const { err } = collect(level.run, db);
      assert.match(String((err as Error).message), /db down/);
    });
  });
}

// /bscs/perf: the header row has the MSC name (only when an MSC was asked for) and the
// filtered count. It used to crash the server when a filter matched nothing.
describe("bscs getPerf", () => {
  const run = (db: unknown, mscId: number | null, cb: any) =>
    Bscs.getPerf(db, { mscId, equipmentVendorId: null, filterString: "", orderBy: "name", orderDir: "asc", pageNumber: 1, pageSize: 10 }, cb);
  const rows = [{ bscId: 1, bscName: "B1", setupAttempts: null }];

  it("returns the count and rows, with no MSC name when no MSC was asked for", () => {
    const db = makeFakeDb(() => ({ rows: [[{ mscName: null, totalRowCount: 328 }], rows] }));
    const { err, res } = collect((d, cb) => run(d, null, cb), db);
    assert.equal(err, null);
    assert.deepEqual(res, { mscName: null, totalRowCount: 328, rows });
  });

  it("returns the MSC's name when one was asked for", () => {
    const db = makeFakeDb(() => ({ rows: [[{ mscName: "MSC 70", totalRowCount: 1 }], rows] }));
    const { res } = collect((d, cb) => run(d, 70, cb), db);
    assert.equal(res.mscName, "MSC 70");
  });

  it("an MSC that does not exist is a NotFoundError", () => {
    const db = makeFakeDb(() => ({ rows: [[{ mscName: null, totalRowCount: 0 }], []] }));
    const { err, res } = collect((d, cb) => run(d, 999999, cb), db);
    assert.ok(err instanceof NotFoundError);
    assert.equal(res, null);
  });

  it("does not throw when there is no header row at all", () => {
    const db = makeFakeDb(() => ({ rows: [[], []] }));
    const { err } = collect((d, cb) => run(d, null, cb), db);
    assert.ok(err instanceof NotFoundError);
  });

  it("passes a database error through", () => {
    const db = makeFakeDb(() => ({ err: new Error("db down") }));
    assert.match(String((collect((d, cb) => run(d, null, cb), db).err as Error).message), /db down/);
  });
});
