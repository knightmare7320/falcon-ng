import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Pool } from "mysql2";
import Mscs from "../../models/mscs.ts";
import Bscs from "../../models/bscs.ts";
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
});
