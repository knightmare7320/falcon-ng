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
    min_latitude: yToLatitude(zoom, yTile+1),
    max_latitude: yToLatitude(zoom, yTile),
    min_longitude: xToLongitude(zoom, xTile),
    max_longitude: xToLongitude(zoom, xTile+1)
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
    min_latitude: yToLatitude(zoom, yTile+1),
    max_latitude: yToLatitude(zoom, yTile),
    min_longitude: xToLongitude(zoom, xTile),
    max_longitude: xToLongitude(zoom, xTile+1)
  };
  Geo.getSectors(
    req.app.locals.db,
    params,
    (err, result) => {
      if (err)
        sendError(res, err);
      else {
        // TODO: improve/optimize this mess
        let out_array = [];
        result.map(element => {
          siteIdx = out_array.findIndex(out_element => element.cascade_code === out_element.cascade_code);
          if (siteIdx >= 0) {
            out_array[siteIdx].sectors.push({
              sector_number: +element.sector_number,
              azimuth: +element.azimuth,
              horizontal_bw: + element.horizontal_bw,
            })
          } else {
            out_array.push({
              cascade_code: element.cascade_code,
              latitude: +element.latitude,
              longitude: +element.longitude,
              sectors: [{
                sector_number: +element.sector_number,
                azimuth: +element.azimuth,
                horizontal_bw: + element.horizontal_bw,
              }]
            })
          }
        });

        res.status(200).json(out_array);
      }
    }
  );
}



export function getSiteJson(req: Express.Request, res: Express.Response) {
  const xTile = wholeNumber(req.params.X, TILE_ERROR);
  const yTile = wholeNumber(req.params.Y, TILE_ERROR);
  const zoom = wholeNumber(req.params.Z, TILE_ERROR, { min: 0, max: MAX_ZOOM });

  const params = {
    min_latitude: yToLatitude(zoom, yTile+1),
    max_latitude: yToLatitude(zoom, yTile),
    min_longitude: xToLongitude(zoom, xTile),
    max_longitude: xToLongitude(zoom, xTile+1)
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
        "cascade_code": site.cascade_code,
      },
    })
  });

  return json;
}