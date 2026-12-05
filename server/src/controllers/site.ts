import Express from "express"
import Site from "../models/site.ts"
import { sendError } from "../errors.ts";

export function get(req: Express.Request, res: Express.Response, next: Express.NextFunction) {
  const params = {
    cascadeCode: req.params.cascadeCode,
  };
  Site.get(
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

export function updateSite(req: Express.Request, res: Express.Response, next: Express.NextFunction) {
  const body = req.body ?? {}; // Express 5: undefined when no JSON body was sent
  const params = {
    siteId          : req.params.siteId,
    cascadeCode     : body.cascadeCode,
    siteName        : body.siteName,
    siteTypeId      : body.siteTypeId,
    address         : body.address,
    city            : body.city,
    state           : body.state,
    zipCode         : body.zipCode,
    county          : body.county,
    latitude        : body.latitude,
    longitude       : body.longitude,
    elevationFeet   : body.elevationFeet,
    structureTypeId : body.structureTypeId,
    repairPriorityId: body.repairPriorityId,
    timezoneId      : body.timezoneId,
    orgClusterId    : body.orgClusterId,
    userId          : res.locals.user.userId, // from the verified token, never the request body
  };
  Site.get(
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

export function getBts(req: Express.Request, res: Express.Response, next: Express.NextFunction) {
  const params = {
    cascadeCode: req.params.cascadeCode,
  };
  Site.getBts(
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

export function getSectors(req: Express.Request, res: Express.Response, next: Express.NextFunction) {
  const params = {
    cascadeCode: req.params.cascadeCode,
  };
  Site.getSectors(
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

export function getCarriers(req: Express.Request, res: Express.Response, next: Express.NextFunction) {
  const params = {
    cascadeCode: req.params.cascadeCode,
  };
  Site.getCarriers(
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

export function getNearest(req: Express.Request, res: Express.Response) {
  const params = {
    cascadeCode: req.params.cascadeCode,
  };
  Site.getNearest(
    req.app.locals.db,
    params,
    (err, result) => {
      if (err)
        sendError(res, err);
      else
        res.status(200).json( result );
    }
  );
}

export function getSiteTypes(req: Express.Request, res: Express.Response) {
  Site.getSiteTypes(
    req.app.locals.db,
    (err, result) => {
      if (err)
        sendError(res, err);
      else
        res.status(200).json( result );
    }
  );
}
export function getRepairPriorities(req: Express.Request, res: Express.Response) {
  Site.getRepairPriorities(
    req.app.locals.db,
    (err, result) => {
      if (err)
        sendError(res, err);
      else
        res.status(200).json( result );
    }
  );
}
export function getStructureTypes(req: Express.Request, res: Express.Response) {
  Site.getStructureTypes(
    req.app.locals.db,
    (err, result) => {
      if (err)
        sendError(res, err);
      else
        res.status(200).json( result );
    }
  );
}
export function getTimezones(req: Express.Request, res: Express.Response) {
  Site.getTimezones(
    req.app.locals.db,
    (err, result) => {
      if (err)
        sendError(res, err);
      else
        res.status(200).json( result );
    }
  );
}