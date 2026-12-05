import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Pool } from "mysql2";
import Site from "../../models/site.ts";
import { NotFoundError } from "../../errors.ts";
import { SKIP, connect } from "./helpers.ts";

// The site page's data against the real stored procedures.
//
// Two bugs made thousands of rows invisible: the procedures joined the User table
// on modifiedById, which is NULL for everything never modified (5% of BTS units,
// 13% of sectors, 12% of carriers), and getSite also required a timezone and a
// modifier, so about 3,700 sites could not be shown at all.
//
// The expected counts below were taken straight from the tables (seed data in
// mysql/dml), not from the procedures: SELECT COUNT(*) per siteId.
const call = <T>(run: (cb: (err: any, res: any) => void) => void) =>
  new Promise<T>((resolve, reject) => run((err, res) => (err ? reject(err) : resolve(res))));

describe("site data against the real database", { skip: SKIP }, () => {
  let db: Pool;
  before(() => { db = connect(); });
  after(() => db.end());

  const site = (cascadeCode: string) => call<any>((cb) => Site.get(db, { cascadeCode }, cb));
  const bts = (cascadeCode: string) => call<any[]>((cb) => Site.getBts(db, { cascadeCode }, cb));
  const sectors = (cascadeCode: string) => call<any[]>((cb) => Site.getSectors(db, { cascadeCode }, cb));
  const carriers = (cascadeCode: string) => call<any[]>((cb) => Site.getCarriers(db, { cascadeCode }, cb));

  describe("a site that was never modified and has no timezone (AL98XF001)", () => {
    it("is found, with an empty modifier and timezone", async () => {
      const s = await site("AL98XF001");
      assert.equal(s.cascadeCode, "AL98XF001");
      assert.equal(s.modifiedBy, null);
      assert.equal(s.modifiedDate, null);
      assert.equal(s.timezoneId, null);
      assert.equal(s.timezoneName, null);
    });
    it("still has its region, market, cluster and creator", async () => {
      const s = await site("AL98XF001");
      for (const key of ["regionName", "l4MarketName", "l5MarketName", "orgClusterName", "createdBy", "siteTypeName", "structureTypeName", "repairPriorityName"]) {
        assert.ok(typeof s[key] === "string" && s[key].length > 0, `${key} is ${JSON.stringify(s[key])}`);
      }
    });
  });

  it("a site that was modified still has its modifier and timezone", async () => {
    const s = await site("CH03XC254");
    assert.ok(s.modifiedBy && s.timezoneName);
  });

  it("an unknown site is a NotFoundError", async () => {
    await assert.rejects(site("NOSUCHSITE"), (e) => e instanceof NotFoundError);
  });

  describe("equipment that was never modified is not hidden", () => {
    // [site, BTS units, sectors, carriers] as counted in the tables
    for (const [code, nBts, nSectors, nCarriers] of [
      ["JA72XC025", 6, 3, 8],
      ["SA13XC159", 4, 3, 22],
      ["AL33XC345", 1, 6, 1],
      ["CH03XC254", 1, 3, 3],
      ["111111111", 0, 0, 0],
    ] as const) {
      it(`${code} has ${nBts} BTS units, ${nSectors} sectors and ${nCarriers} carriers`, async () => {
        assert.equal((await bts(code)).length, nBts, "BTS units");
        assert.equal((await sectors(code)).length, nSectors, "sectors");
        assert.equal((await carriers(code)).length, nCarriers, "carriers");
      });
    }

    it("a never-modified row has an empty modifier instead of disappearing", async () => {
      const unmodified = (await sectors("AL33XC345")).filter((r) => r.modifiedBy === null);
      assert.ok(unmodified.length > 0, "AL33XC345 has sectors that were never modified");
      assert.ok(unmodified.every((r) => r.modifiedDate === null));
    });
  });
});
