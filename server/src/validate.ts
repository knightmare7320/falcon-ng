import { BadRequestError } from "./errors.ts";

// Request validation for query-string and path parameters. Every helper throws
// BadRequestError (HTTP 400, via sendError / the last-resort handler in app.ts)
// and a handler can call them directly: Express turns a synchronous throw into
// the error response. Nothing invalid ever reaches the database.

/** What Express gives for req.query: a string, or an array for ?a=1&a=2. (Express 5's
 *  default "simple" parser never builds objects from ?a[b]=1; `single` would reject one.) */
type Query = Record<string, unknown>;

export const MAX_ID = 999_999_999;        // fits a MySQL INT with room to spare
export const MAX_PAGE_NUMBER = 1_000_000; // keeps (page - 1) * size inside an INT
export const MAX_PAGE_SIZE = 100;         // the UI offers 7, 15 and 30
export const MAX_TEXT_LENGTH = 50;        // the stored procedures take VARCHAR(50)

/** The parameter's value as one string, or undefined when it was not sent. */
function single(query: Query, name: string): string | undefined {
  const value = query[name];
  if (value === undefined) return undefined;
  if (typeof value !== "string") throw new BadRequestError(`Invalid ${name}.`);
  return value;
}

/** A whole number from `min` to `max` (digits only), or null when not sent. */
export function intQuery(query: Query, name: string, { min = 1, max = MAX_ID } = {}): number | null {
  const value = single(query, name);
  if (value === undefined) return null;
  if (!/^\d{1,9}$/.test(value)) throw new BadRequestError(`Invalid ${name}.`);
  const number = Number(value);
  if (number < min || number > max) throw new BadRequestError(`Invalid ${name}.`);
  return number;
}

/** Text of at most `maxLength` characters (empty is allowed), or null when not sent. */
export function textQuery(query: Query, name: string, maxLength = MAX_TEXT_LENGTH): string | null {
  const value = single(query, name);
  if (value === undefined) return null;
  if (value.length > maxLength) throw new BadRequestError(`${name} must be at most ${maxLength} characters.`);
  return value;
}

/** A required finite decimal number (scientific notation such as 1e-7 is allowed). */
export function requiredNumber(query: Query, name: string, message: string): number {
  const value = single(query, name);
  if (value === undefined || !/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(value)) {
    throw new BadRequestError(message);
  }
  const number = Number(value);
  if (!Number.isFinite(number)) throw new BadRequestError(message);
  return number;
}

/** A whole number from a path parameter (may be negative, for map tiles). */
export function wholeNumber(value: string | undefined, message: string, { min = -MAX_ID, max = MAX_ID } = {}): number {
  if (value === undefined || !/^-?\d{1,9}$/.test(value)) throw new BadRequestError(message);
  const number = Number(value);
  if (number < min || number > max) throw new BadRequestError(message);
  return number;
}

export function parsePaging(query: Query) {
  return {
    pageNumber: intQuery(query, "pageNumber", { min: 1, max: MAX_PAGE_NUMBER }),
    pageSize: intQuery(query, "pageSize", { min: 1, max: MAX_PAGE_SIZE }),
  };
}

/** filterString, orderBy, orderDir, pageNumber and pageSize, as the list endpoints take them. */
export function parseListQuery(query: Query) {
  const orderDir = (textQuery(query, "orderDir", 10) || "").toLowerCase() || null;
  if (orderDir !== null && orderDir !== "asc" && orderDir !== "desc") {
    throw new BadRequestError("Invalid orderDir.");
  }
  return {
    filterString: textQuery(query, "filterString"),
    orderBy: textQuery(query, "orderBy") || null,
    orderDir,
    ...parsePaging(query),
  };
}
