import Express from "express"
import OrgClusters from "../models/orgClusters.ts"
import { sendError } from "../errors.ts";
import { parseListQuery } from "../validate.ts";

export function get(req: Express.Request, res: Express.Response, next: Express.NextFunction) {
  const params = {
    l5MarketId: req.params.l5MarketId ? +req.params.l5MarketId: null,
  }
  OrgClusters.get(
    req.app.locals.db,
    params,
    (err, result) => {
      if (err)
        sendError(res, err);
      else
        res.status(200).json(result );
    }
  );
}

export function getPerf(req: Express.Request, res: Express.Response, next: Express.NextFunction) {
  const params = {
    l5MarketId  : req.params.l5MarketId  ? +req.params.l5MarketId: null,
    ...parseListQuery(req.query),
  };
  OrgClusters.getPerf(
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