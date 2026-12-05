import { before, after, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import app from "../app.ts";
import { listen, makeFakeDb } from "./helpers.ts";

// Map tiles: /geo/tile/{sites,sectors}/:Z/:X/:Y and /geo/json/sites/:Z/:X/:Y.
// Their bounds used to be handed to the model under snake_case names it never
// read, so every tile query ran with NULL bounds and answered with nothing.
// The sector tile also assigned to an undeclared variable, which would have
// crashed the server as soon as a tile had data.

// Tile 12/1048/1522, worked out independently of the controller (Web Mercator).
const TILE = "12/1048/1522";
const BOUNDS = { minLat: 41.8368, maxLat: 41.9023, minLng: -87.8906, maxLng: -87.8027 };

describe("map tiles", () => {
  let server: Awaited<ReturnType<typeof listen>>;
  let db: ReturnType<typeof makeFakeDb>;

  before(async () => {
    process.env.JWT_SECRET = "test-secret";
    server = await listen(app);
  });
  after(() => server.close());

  const useRows = (rows: unknown[]) => {
    db = makeFakeDb(() => ({ rows: [rows] }));
    app.locals.db = db;
  };
  beforeEach(() => useRows([]));

  const near = (actual: unknown, expected: number) =>
    assert.ok(typeof actual === "number" && Math.abs(actual - expected) < 0.0005, `${actual} is not close to ${expected}`);

  for (const [path, proc] of [
    [`/geo/tile/sites/${TILE}`, "getGeoSites"],
    [`/geo/tile/sectors/${TILE}`, "getGeoSectors"],
    [`/geo/json/sites/${TILE}`, "getGeoSites"],
  ]) {
    it(`GET ${path.split("/").slice(0, 4).join("/")} asks for the tile's bounds`, async () => {
      assert.equal((await fetch(server.url + path)).status, 200);
      const [call] = db.calls;
      assert.ok(call.sql.toLowerCase().includes(proc.toLowerCase()));
      // the procedure takes: min latitude, max latitude, min longitude, max longitude
      const [minLat, maxLat, minLng, maxLng] = call.params;
      near(minLat, BOUNDS.minLat);
      near(maxLat, BOUNDS.maxLat);
      near(minLng, BOUNDS.minLng);
      near(maxLng, BOUNDS.maxLng);
    });
  }

  it("a tile on the other side of the world asks for different bounds", async () => {
    await fetch(`${server.url}/geo/tile/sites/12/3000/3000`);
    assert.ok((db.calls[0].params[2] as number) > 0, "x=3000 of 4096 is east of the prime meridian");
    assert.ok((db.calls[0].params[1] as number) < 0, "y=3000 of 4096 is south of the equator (the equator is y=2048)");
  });

  it("the bounds endpoints pass their four numbers straight through", async () => {
    await fetch(`${server.url}/geo/bounds/sites?minLat=38&maxLat=39&minLng=-78&maxLng=-77`);
    assert.deepEqual(db.calls[0].params, [38, 39, -78, -77]);
    await fetch(`${server.url}/geo/bounds/sectors?minLat=38&maxLat=39&minLng=-78&maxLng=-77`);
    assert.deepEqual(db.calls[1].params, [38, 39, -78, -77]);
  });

  it("sites tile returns the rows as they came from the database", async () => {
    const rows = [{ cascadeCode: "A1", latitude: 41.5, longitude: -87.9 }, { cascadeCode: "B2", latitude: 41.6, longitude: -87.85 }];
    useRows(rows);
    const res = await fetch(`${server.url}/geo/tile/sites/${TILE}`);
    assert.deepEqual(await res.json(), rows);
  });

  describe("sector tile", () => {
    it("groups the sectors under their site, in the shape the frontend declares", async () => {
      useRows([
        { cascadeCode: "A1", latitude: 41.5, longitude: -87.9, number: 1, azimuth: 0, horizontalBw: 65 },
        { cascadeCode: "A1", latitude: 41.5, longitude: -87.9, number: 2, azimuth: 120, horizontalBw: 65 },
        { cascadeCode: "B2", latitude: 41.6, longitude: -87.85, number: 1, azimuth: 90, horizontalBw: 90 },
      ]);
      const res = await fetch(`${server.url}/geo/tile/sectors/${TILE}`);
      assert.equal(res.status, 200, "must not crash on a tile that has data");
      assert.deepEqual(await res.json(), [
        { cascadeCode: "A1", latitude: 41.5, longitude: -87.9, sectors: [
          { sectorNumber: 1, azimuth: 0, horizontalBw: 65 },
          { sectorNumber: 2, azimuth: 120, horizontalBw: 65 },
        ] },
        { cascadeCode: "B2", latitude: 41.6, longitude: -87.85, sectors: [
          { sectorNumber: 1, azimuth: 90, horizontalBw: 90 },
        ] },
      ]);
    });

    it("keeps sites in the order the database returned them", async () => {
      useRows([
        { cascadeCode: "Z9", latitude: 1, longitude: 1, number: 1, azimuth: 0, horizontalBw: 60 },
        { cascadeCode: "A1", latitude: 2, longitude: 2, number: 1, azimuth: 0, horizontalBw: 60 },
        { cascadeCode: "Z9", latitude: 1, longitude: 1, number: 2, azimuth: 0, horizontalBw: 60 },
      ]);
      const body = await (await fetch(`${server.url}/geo/tile/sectors/${TILE}`)).json();
      assert.deepEqual(body.map((s: any) => [s.cascadeCode, s.sectors.length]), [["Z9", 2], ["A1", 1]]);
    });

    it("an empty tile is an empty list", async () => {
      assert.deepEqual(await (await fetch(`${server.url}/geo/tile/sectors/${TILE}`)).json(), []);
    });
  });

  describe("GeoJSON tile", () => {
    it("is a FeatureCollection of points with [longitude, latitude] and the cascade code", async () => {
      useRows([{ cascadeCode: "A1", latitude: 41.5, longitude: -87.9 }]);
      const body = await (await fetch(`${server.url}/geo/json/sites/${TILE}`)).json();
      assert.deepEqual(body, {
        type: "FeatureCollection",
        features: [{
          type: "Feature",
          geometry: { type: "Point", coordinates: [-87.9, 41.5] },
          properties: { cascadeCode: "A1" },
        }],
      });
    });

    it("an empty tile is an empty FeatureCollection", async () => {
      assert.deepEqual(await (await fetch(`${server.url}/geo/json/sites/${TILE}`)).json(), { type: "FeatureCollection", features: [] });
    });
  });
});
