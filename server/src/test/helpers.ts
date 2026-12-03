import type { Express } from "express";

export type Call = { sql: string; params: unknown[] };
type Reply = { err?: Error | null; rows?: unknown };

/**
 * Stand-in for the mysql2 pool (app.locals.db). Records every query and
 * answers from `handler`. The callback runs synchronously so a model bug
 * surfaces as an Express 500 instead of an uncaught exception.
 */
export function makeFakeDb(handler: (sql: string, params: unknown[]) => Reply = () => ({ rows: [] })) {
  const calls: Call[] = [];
  return {
    calls,
    query(sql: string, paramsOrCb: unknown, maybeCb?: (err: Error | null, rows?: unknown) => void) {
      const cb = (typeof paramsOrCb === "function" ? paramsOrCb : maybeCb) as (err: Error | null, rows?: unknown) => void;
      const params = (typeof paramsOrCb === "function" ? [] : paramsOrCb) as unknown[];
      calls.push({ sql, params });
      const reply = handler(sql, params);
      cb(reply.err ?? null, reply.rows);
    },
  };
}

/** Start an Express app on a free port. */
export async function listen(app: Express) {
  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", () => resolve()));
  const { port } = server.address() as { port: number };
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
