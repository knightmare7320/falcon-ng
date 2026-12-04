import Express from "express"
import Mscs from "../models/mscs.ts"
import { sendError } from "../errors.ts";
import { parseListQuery, intQuery } from "../validate.ts";

export function get(req: Express.Request, res: Express.Response, next: Express.NextFunction) {
  const params = {
    equipmentVendorId: intQuery(req.query, "equipmentVendorId"),
  }
  Mscs.get(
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

export function getPerf(req: Express.Request, res: Express.Response, next: Express.NextFunction) {
  const params = {
    equipmentVendorId: intQuery(req.query, "equipmentVendorId"),
    ...parseListQuery(req.query),
  };
  Mscs.getPerf(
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