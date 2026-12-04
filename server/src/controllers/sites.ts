import Express from "express"
import Sites from "../models/sites.ts"
import { sendError } from "../errors.ts";

export function getPerf(req: Express.Request, res: Express.Response, next: Express.NextFunction) {
  const params = {
    groupType  : req.query.type,
    groupId    : req.query.id         ? +req.query.id          : null,
    filterString: req.query.filterString,
    orderBy    : req.query.orderBy    ? req.query.orderBy    : null,
    orderDir   : req.query.orderDir   ? req.query.orderDir    : null,
    pageNumber : req.query.pageNumber ? +req.query.pageNumber : null,
    pageSize   : req.query.pageSize   ? +req.query.pageSize   : null,
  };
  if (req.query.id !== undefined && !/^\d{1,9}$/.test(String(req.query.id))) {
    res.status(400).json({ message: "Invalid id." });
    return;
  }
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