import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Pool } from "mysql2";
import app from "../../app.ts";
import { listen } from "../helpers.ts";
import { SKIP, connect } from "./helpers.ts";
import { GROUPS } from "./snapshotCases.ts";
import { deleteGroup, existingGroupNames, findDifferences, readGroup, writeGroup, type Group } from "./snapshot.ts";

// API snapshot ("contract") tests. They send every request in snapshotCases.ts to
// the real application, in this process, against the real MySQL database, and
// compare each answer with the one recorded in test/snapshots/.
//
//   npm run test:db            compare (also runs the other database specs)
//   npm run snapshots:update   re-record, then review the git diff
//
// Purpose: the safety net for changing the SQL, for example the move to Postgres.
// Rewrite the database layer, run this, and every difference in a row, a type,
// a sort order or an error message is listed with its path.
const UPDATE = process.env.UPDATE_SNAPSHOTS === "1";

describe("API answers match the recorded snapshots", { skip: SKIP }, () => {
  let db: Pool;
  let server: Awaited<ReturnType<typeof listen>>;

  before(async () => {
    process.env.JWT_SECRET ??= "test-secret";
    db = connect();
    app.locals.db = db;
    server = await listen(app);
  });
  after(async () => {
    await server.close();
    db.end();
  });

  async function ask(path: string) {
    const res = await fetch(server.url + path);
    const text = await res.text();
    let body: unknown = text;
    try { body = JSON.parse(text); } catch { /* not JSON: keep the text */ }
    return { text, answer: { request: path, status: res.status, body } };
  }

  for (const [group, paths] of Object.entries(GROUPS)) {
    describe(group, () => {
      const recorded: Group = {};
      const expected = UPDATE ? undefined : readGroup(group);

      for (const path of paths) {
        it(path.length > 90 ? path.slice(0, 87) + "..." : path, async () => {
          const { text, answer } = await ask(path);

          if (UPDATE) {
            // Never record an answer that is not repeatable.
            const again = await ask(path);
            assert.equal(again.text, text, `${path}: two identical requests gave different answers, refusing to record it`);
            recorded[path] = answer;
            return;
          }

          const want = expected?.[path];
          assert.ok(want, `no snapshot for ${path}. Run \`npm run snapshots:update\` and review the diff.`);
          assert.equal(answer.status, want.status, `${path}: HTTP status`);
          const differences = findDifferences(want.body, answer.body);
          assert.ok(
            differences.length === 0,
            `${path} differs from its snapshot:\n    ${differences.join("\n    ")}`
          );
        });
      }

      if (UPDATE) after(() => writeGroup(group, recorded));
    });
  }

  it("has no recorded snapshot for a request that is no longer tested", () => {
    if (UPDATE) {
      for (const name of existingGroupNames()) if (!(name in GROUPS)) deleteGroup(name);
      return;
    }
    const stale: string[] = [];
    for (const name of existingGroupNames()) {
      if (!(name in GROUPS)) { stale.push(`${name}.json (whole group)`); continue; }
      const wanted = new Set(GROUPS[name]);
      for (const path of Object.keys(readGroup(name) ?? {})) if (!wanted.has(path)) stale.push(`${name}: ${path}`);
    }
    assert.deepEqual(stale, [], "stale snapshot entries: run `npm run snapshots:update`");
  });
});
