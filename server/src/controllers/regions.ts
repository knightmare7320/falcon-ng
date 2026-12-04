import Express from "express"
import Regions from "../models/regions.js"
import { sendError } from "../errors.ts";
import { parseListQuery } from "../validate.ts";

export function get(req: Express.Request, res: Express.Response, next: Express.NextFunction) {
  Regions.get(
    req.app.locals.db,
    (err, result) => {
      if (err)
        sendError(res, err);
      else
        res.status(200).json(result);
    } 
  );
}

export function getPerf(req: Express.Request, res: Express.Response, next: Express.NextFunction) {
  const params = {
    ...parseListQuery(req.query),
  };
  Regions.getPerf(
    req.app.locals.db,
    params,
    (err, result) => {
      if (err)
        sendError(res, err);
      else
        res.status(200).json({ ...result });
    }
  );
}