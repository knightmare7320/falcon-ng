import Express from "express"
import Sites from "../models/sites.ts"
import { sendError } from "../errors.ts";
import { parseListQuery, intQuery } from "../validate.ts";

export function getPerf(req: Express.Request, res: Express.Response, next: Express.NextFunction) {
  const params = {
    groupType  : req.query.type,
    groupId    : intQuery(req.query, "id"),
    ...parseListQuery(req.query),
  };
  Sites.getPerf(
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