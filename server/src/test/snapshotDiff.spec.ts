import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FLOAT_TOLERANCE, findDifferences, format } from "./db/snapshot.ts";

// The comparison that the real-database snapshot tests rely on. It has to be
// strict enough to expose a changed type or order, and loose only about
// floating point noise.
describe("snapshot comparison", () => {
  const diff = (e: unknown, a: unknown) => findDifferences(e, a);

  it("finds nothing when the values are identical", () => {
    const value = { a: 1, b: [{ c: "x", d: null }], e: { f: true } };
    assert.deepEqual(diff(value, structuredClone(value)), []);
  });

  it("does not care about the order of object keys", () => {
    assert.deepEqual(diff({ a: 1, b: 2 }, { b: 2, a: 1 }), []);
  });

  it("does care about the order of array items", () => {
    assert.equal(diff([{ n: "a" }, { n: "b" }], [{ n: "b" }, { n: "a" }]).length, 2);
  });

  it("reports the path of the first difference", () => {
    assert.deepEqual(diff({ rows: [{ id: 1, name: "A" }, { id: 2, name: "B" }] }, { rows: [{ id: 1, name: "A" }, { id: 2, name: "b" }] }),
      ['$.rows[1].name: expected "B", got "b"']);
  });

  it("tells a number from a numeric string (a driver change would do this)", () => {
    assert.deepEqual(diff({ total: 6 }, { total: "6" }), ['$.total: expected 6, got "6"']);
  });

  it("tells null from missing, and 0 from false", () => {
    assert.equal(diff({ a: null }, {}).length, 1);
    assert.equal(diff({ a: 0 }, { a: false }).length, 1);
  });

  it("reports missing and unexpected keys", () => {
    const out = diff({ a: 1, b: 2 }, { a: 1, c: 3 });
    assert.ok(out.some((l) => l.startsWith("$.b: missing")));
    assert.ok(out.some((l) => l.startsWith("$.c: unexpected")));
  });

  it("reports a different number of rows", () => {
    assert.deepEqual(diff([1, 2, 3], [1, 2]), ["$: expected 3 items, got 2"]);
  });

  it("tells an array from an object or from null", () => {
    assert.equal(diff([], {}).length, 1);
    assert.equal(diff([], null).length, 1);
    assert.equal(diff({}, null).length, 1);
  });

  describe("floating point tolerance", () => {
    it("ignores a difference far below the tolerance", () => {
      assert.deepEqual(diff({ d: 0.1234567890123 }, { d: 0.1234567890124 }), []);
    });
    it("scales with the size of the number", () => {
      assert.deepEqual(diff({ d: 12345.6789012345 }, { d: 12345.6789012346 }), []);
    });
    it("reports a real difference", () => {
      assert.equal(diff({ d: 1.5 }, { d: 1.5000001 }).length, 1);
      assert.equal(diff({ d: 0 }, { d: 0.001 }).length, 1);
    });
    it("is a relative tolerance of one part in a billion", () => {
      assert.equal(FLOAT_TOLERANCE, 1e-9);
    });
  });

  it("stops after the limit so a wrong table does not print thousands of lines", () => {
    const e = Array.from({ length: 100 }, (_, i) => i);
    const a = Array.from({ length: 100 }, (_, i) => i + 1);
    assert.equal(findDifferences(e, a).length, 12);
    assert.equal(findDifferences(e, a, "$", 3).length, 3);
  });
});

describe("snapshot file format", () => {
  it("keeps each row on one line and reads back identically", () => {
    const group = { "/x": { request: "/x", status: 200, body: { totalRowCount: 2, rows: [{ id: 1, name: "A" }, { id: 2, name: "B" }] } } };
    const text = format(group, "");
    assert.ok(text.includes('{"id":1,"name":"A"},\n'), "rows should be single-line");
    assert.deepEqual(JSON.parse(text), group);
  });

  it("round-trips empty arrays, empty objects and null", () => {
    const value = { a: [], b: {}, c: null, d: [[1, 2], [3]] };
    assert.deepEqual(JSON.parse(format(value, "")), value);
  });
});
