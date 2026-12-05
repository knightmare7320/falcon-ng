import Express from "express"
import Geo from "../models/geo.ts"
import { sendError } from "../errors.ts";
import { requiredNumber, wholeNumber } from "../validate.ts";
/*
Pseudocode - Tile numbers to lon./lat.
This returns the NW-corner of the square. Use the function with xtile+1 and/or ytile+1 to get the other corners

n = 2 ^ zoom
lon_deg = xtile / n * 360.0 - 180.0
lat_rad = arctan(sinh(π * (1 - 2 * ytile / n)))
lat_deg = lat_rad * 180.0 / π

example tile:
http:/api/geo/sites/12/1048/1522
*/
const xToLongitude = (zoom: number, xTile: number) => {
  const n = Math.pow(2, zoom);
  const longitudeDegrees = (xTile / n) * 360.0 - 180.0

  return longitudeDegrees;
}
const yToLatitude = (zoom, yTile) => {
  const n = Math.pow(2, zoom);
  const latitudeRadians = Math.atan(Math.sinh(Math.PI * (1 - 2 * yTile / n)));
  const latitudeDegrees = latitudeRadians * 180.0 / Math.PI;

  return latitudeDegrees;
}

const BOUNDS_ERROR = "Invalid geo bounds.";
const TILE_ERROR = "Invalid tile selection.";
const MAX_ZOOM = 30;

export function getSiteBounds(req: Express.Request, res: Express.Response) {
  const params = {
    minLatitude: requiredNumber(req.query, "minLat", BOUNDS_ERROR),
    maxLatitude: requiredNumber(req.query, "maxLat", BOUNDS_ERROR),
    minLongitude: requiredNumber(req.query, "minLng", BOUNDS_ERROR),
    maxLongitude: requiredNumber(req.query, "maxLng", BOUNDS_ERROR),
  };

  Geo.getSites(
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

export function getSectorBounds(req: Express.Request, res: Express.Response) {
  const params = {
    minLatitude: requiredNumber(req.query, "minLat", BOUNDS_ERROR),
    maxLatitude: requiredNumber(req.query, "maxLat", BOUNDS_ERROR),
    minLongitude: requiredNumber(req.query, "minLng", BOUNDS_ERROR),
    maxLongitude: requiredNumber(req.query, "maxLng", BOUNDS_ERROR),
  };

  Geo.getSectors(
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



export function getSiteTiles(req: Express.Request, res: Express.Response) {
  const xTile = wholeNumber(req.params.X, TILE_ERROR);
  const yTile = wholeNumber(req.params.Y, TILE_ERROR);
  const zoom = wholeNumber(req.params.Z, TILE_ERROR, { min: 0, max: MAX_ZOOM });

  const params = {
    minLatitude: yToLatitude(zoom, yTile+1),
    maxLatitude: yToLatitude(zoom, yTile),
    minLongitude: xToLongitude(zoom, xTile),
    maxLongitude: xToLongitude(zoom, xTile+1)
  };
  Geo.getSites(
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

export function getSectorTiles(req: Express.Request, res: Express.Response) {
  const xTile = wholeNumber(req.params.X, TILE_ERROR);
  const yTile = wholeNumber(req.params.Y, TILE_ERROR);
  const zoom = wholeNumber(req.params.Z, TILE_ERROR, { min: 0, max: MAX_ZOOM });

  const params = {
    minLatitude: yToLatitude(zoom, yTile+1),
    maxLatitude: yToLatitude(zoom, yTile),
    minLongitude: xToLongitude(zoom, xTile),
    maxLongitude: xToLongitude(zoom, xTile+1)
  };
  Geo.getSectors(
    req.app.locals.db,
    params,
    (err, result) => {
      if (err)
        sendError(res, err);
      else {
        // One entry per site, each with its sectors: the GeoSite / GeoSector shape
        // the frontend declares (react/src/util/map.model.ts).
        const sites = new Map<string, { cascadeCode: string; latitude: number; longitude: number; sectors: object[] }>();
        for (const row of result) {
          let site = sites.get(row.cascadeCode);
          if (!site) {
            site = { cascadeCode: row.cascadeCode, latitude: +row.latitude, longitude: +row.longitude, sectors: [] };
            sites.set(row.cascadeCode, site);
          }
          site.sectors.push({
            sectorNumber: +row.number,
            azimuth: +row.azimuth,
            horizontalBw: +row.horizontalBw,
          });
        }
        res.status(200).json([...sites.values()]);
      }
    }
  );
}



export function getSiteJson(req: Express.Request, res: Express.Response) {
  const xTile = wholeNumber(req.params.X, TILE_ERROR);
  const yTile = wholeNumber(req.params.Y, TILE_ERROR);
  const zoom = wholeNumber(req.params.Z, TILE_ERROR, { min: 0, max: MAX_ZOOM });

  const params = {
    minLatitude: yToLatitude(zoom, yTile+1),
    maxLatitude: yToLatitude(zoom, yTile),
    minLongitude: xToLongitude(zoom, xTile),
    maxLongitude: xToLongitude(zoom, xTile+1)
  };
  Geo.getSites(
    req.app.locals.db,
    params,
    (err, result) => {
      if (err)
        sendError(res, err);
      else
        res.status(200).json(formatSiteJson(result));
    }
  );
}

function formatSiteJson(sites) {
  let json = {
    "type": "FeatureCollection",
    "features": [],
  };

  sites.map(site => {
    json["features"].push({
      "type": "Feature",
      "geometry": {
        "type": "Point",
        "coordinates": [+site.longitude, +site.latitude],
      },
      "properties": {
        "cascadeCode": site.cascadeCode,
      },
    })
  });

  return json;
}