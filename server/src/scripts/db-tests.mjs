// Cross-platform launcher for the real-database tests (replaces the
// `VAR=1 node ...` npm scripts, which only work in POSIX shells).
//   node scripts/db-tests.mjs              all specs, including test/db
//   node scripts/db-tests.mjs --snapshots  re-record the API snapshots
import { spawnSync } from "node:child_process";

const update = process.argv.includes("--snapshots");
const env = { ...process.env, FALCON_DB_TEST: "1" };
if (update) env.UPDATE_SNAPSHOTS = "1";

const result = spawnSync(
  process.execPath,
  [
    "--env-file=../../secrets/mysql.env",
    "--import", "tsx",
    "--test",
    update ? "test/db/snapshots.spec.ts" : "test/**/*.spec.ts",
  ],
  { env, stdio: "inherit" },
);
if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
