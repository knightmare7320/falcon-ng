import type { NextFunction, Request, Response } from "express";

/**
 * For `router.param("someId", integerParam)`: reject a path parameter that is
 * not a whole number that fits a MySQL INT, with a 400 before it reaches the
 * database (where NaN or an overflow would surface as a 500).
 */
export function integerParam(_req: Request, res: Response, next: NextFunction, value: string, name: string) {
  if (/^\d{1,9}$/.test(value)) return next();
  res.status(400).json({ message: `Invalid ${name}.` });
}
