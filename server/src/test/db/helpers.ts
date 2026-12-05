import { createPool, type Pool } from "mysql2";

// The real-database specs run only when FALCON_DB_TEST is set (`npm run test:db`).
export const ENABLED = !!process.env.FALCON_DB_TEST;
export const SKIP = !ENABLED && "set FALCON_DB_TEST=1 (npm run test:db)";

/** A pool to the MySQL container published on the host, as the app user. */
export function connect(): Pool {
  return createPool({
    host: process.env.FALCON_DB_HOST || "127.0.0.1",
    port: Number(process.env.FALCON_DB_PORT || 3306),
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
    database: "FalconCode",
    allowPublicKeyRetrieval: true,
    ssl: undefined,
    // DATETIME columns have no zone. Reading them as UTC (what the containers do)
    // keeps dates identical whichever machine the tests run on.
    timezone: "Z",
  });
}
