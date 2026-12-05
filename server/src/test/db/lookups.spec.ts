import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Pool } from "mysql2";
import Mscs from "../../models/mscs.ts";
import Bscs from "../../models/bscs.ts";
import { NotFoundError } from "../../errors.ts";
import { SKIP, connect } from "./helpers.ts";

// The MSC and BSC lookups against the real stored procedures. Both procedures
// used to fail outright ("Column 'name' in order clause is ambiguous"), and the
// BSC controller silently dropped its mscId and vendor filters.
const call = <T>(run: (cb: (err: any, res: any) => void) => void) =>
  new Promise<T>((resolve, reject) => run((err, res) => (err ? reject(err) : resolve(res))));

describe("msc and bsc lookups against the real database", { skip: SKIP }, () => {
  let db: Pool;
  before(() => { db = connect(); });
  after(() => db.end());

  const mscs = (equipmentVendorId: number | null) =>
    call<{ rows: any[] }>((cb) => Mscs.get(db, { equipmentVendorId }, cb));
  const bscs = (mscId: number | null, equipmentVendorId: number | null) =>
    call<{ rows: any[] }>((cb) => Bscs.get(db, { mscId, equipmentVendorId }, cb));

  it("lists MSCs with their vendor", async () => {
    const { rows } = await mscs(null);
    assert.ok(rows.length > 0);
    for (const key of ["mscId", "mscName", "equipmentVendorId", "equipmentVendorName"]) assert.ok(key in rows[0], key);
  });

  it("filters MSCs by vendor, and an unknown vendor has none", async () => {
    const all = (await mscs(null)).rows;
    const vendorId = all[0].equipmentVendorId;
    const some = (await mscs(vendorId)).rows;
    assert.ok(some.length > 0 && some.length <= all.length);
    assert.ok(some.every((r) => r.equipmentVendorId === vendorId));
    assert.deepEqual((await mscs(999_999)).rows, []);
  });

  it("lists BSCs with their vendor", async () => {
    const { rows } = await bscs(null, null);
    assert.ok(rows.length > 0);
    for (const key of ["mscId", "bscId", "bscName", "equipmentVendorId", "equipmentVendorName"]) assert.ok(key in rows[0], key);
  });

  it("filters BSCs by MSC", async () => {
    const all = (await bscs(null, null)).rows;
    const mscId = all[0].mscId;
    const some = (await bscs(mscId, null)).rows;
    assert.ok(some.length > 0 && some.length <= all.length);
    assert.ok(some.every((r) => r.mscId === mscId));
    assert.deepEqual((await bscs(999_999, null)).rows, []);
  });

  it("filters BSCs by vendor, and by MSC and vendor together", async () => {
    const all = (await bscs(null, null)).rows;
    const { mscId, equipmentVendorId } = all[0];
    const byVendor = (await bscs(null, equipmentVendorId)).rows;
    assert.ok(byVendor.length > 0 && byVendor.every((r) => r.equipmentVendorId === equipmentVendorId));
    const both = (await bscs(mscId, equipmentVendorId)).rows;
    assert.ok(both.length > 0 && both.every((r) => r.mscId === mscId && r.equipmentVendorId === equipmentVendorId));
    assert.deepEqual((await bscs(mscId, 999_999)).rows, [], "a vendor that does not match the MSC must give nothing");
  });

  describe("bscs performance list", () => {
    const perf = (extra: Record<string, unknown>) =>
      call<{ mscName: string | null; totalRowCount: number; rows: any[] }>((cb) =>
        Bscs.getPerf(db, { mscId: null, equipmentVendorId: null, filterString: "", orderBy: "name", orderDir: "asc", pageNumber: 1, pageSize: 5, ...extra }, cb));

    it("counts every BSC when no MSC is given (it used to report 1)", async () => {
      const everything = (await bscs(null, null)).rows.length;
      const { totalRowCount, rows, mscName } = await perf({});
      assert.equal(totalRowCount, everything);
      assert.equal(rows.length, 5);
      assert.equal(mscName, null);
    });

    it("the total follows the MSC and the vendor, like the plain list does", async () => {
      const all = (await bscs(null, null)).rows;
      const { mscId, equipmentVendorId } = all[0];
      assert.equal((await perf({ mscId })).totalRowCount, (await bscs(mscId, null)).rows.length);
      assert.equal((await perf({ equipmentVendorId })).totalRowCount, (await bscs(null, equipmentVendorId)).rows.length);
      assert.equal((await perf({ mscId, equipmentVendorId })).totalRowCount, (await bscs(mscId, equipmentVendorId)).rows.length);
      assert.ok((await perf({ mscId })).mscName, "the MSC's name is returned when one is asked for");
    });

    it("a filter that matches nothing gives total 0, not a crash", async () => {
      const { totalRowCount, rows } = await perf({ filterString: "zzzznomatch" });
      assert.equal(totalRowCount, 0);
      assert.deepEqual(rows, []);
    });

    it("a vendor with no BSCs gives total 0, not a crash", async () => {
      assert.equal((await perf({ equipmentVendorId: 999_999 })).totalRowCount, 0);
    });

    it("an MSC that does not exist is a NotFoundError, not a crash", async () => {
      await assert.rejects(perf({ mscId: 999_999 }), (e) => e instanceof NotFoundError);
    });
  });
});
