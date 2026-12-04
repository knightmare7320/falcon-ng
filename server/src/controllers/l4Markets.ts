import Express from "express"
import L4Markets from "../models/l4Markets.ts"
import { sendError } from "../errors.ts";
import { parseListQuery } from "../validate.ts";

export function get(req: Express.Request, res: Express.Response, next: Express.NextFunction) {
  const params = {
    regionId: req.params.regionId ? +req.params.regionId: null,
  }
  L4Markets.get(
    req.app.locals.db,
    params,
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
    regionId  : req.params.regionId  ? +req.params.regionId: null,
    ...parseListQuery(req.query),
  };
  L4Markets.getPerf(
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