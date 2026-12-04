import type { Response } from "express";

/** The thing a request asked for does not exist (maps to HTTP 404). */
export class NotFoundError extends Error {
  readonly status = 404;
  constructor(message = "Not found.") {
    super(message);
    this.name = "NotFoundError";
  }
}

/** The request itself is invalid: a bad parameter, for example (maps to HTTP 400). */
export class BadRequestError extends Error {
  readonly status = 400;
  constructor(message = "Bad request.") {
    super(message);
    this.name = "BadRequestError";
  }
}

/**
 * The one place that turns an error into an HTTP response.
 *
 * - NotFoundError    -> 404 with its message
 * - BadRequestError  -> 400 with its message
 * - client errors raised by Express middleware (body-parser: malformed JSON,
 *   payload too large) -> their own 4xx status and message
 * - anything else (database errors, bugs) -> logged here, then a generic 500.
 *   The driver error is never sent to the client: it carries the SQL text and
 *   the database user name.
 */
export function sendError(res: Response, err: unknown) {
  if (err instanceof NotFoundError) {
    return res.status(404).json({ message: err.message });
  }
  if (err instanceof BadRequestError) {
    return res.status(400).json({ message: err.message });
  }
  const e = err as { status?: unknown; expose?: unknown; message?: unknown } | null;
  if (typeof e?.status === "number" && e.status >= 400 && e.status < 500 && e.expose === true) {
    return res.status(e.status).json({ message: String(e.message) });
  }
  console.error(err);
  return res.status(500).json({ message: "Internal server error." });
}
