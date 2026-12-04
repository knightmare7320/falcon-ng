import Express from "express"
import Search from "../models/search.ts"
import { sendError } from "../errors.ts";
import { parsePaging, textQuery } from "../validate.ts";

export function get(req: Express.Request, res: Express.Response, next: Express.NextFunction) {
  const params = {
    searchString: textQuery(req.query, "q"),
    ...parsePaging(req.query),
  };   
  Search.get(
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
