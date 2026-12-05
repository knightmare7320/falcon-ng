import { join } from "path";
import type { NextFunction, Request, Response } from "express";
import express, { json, urlencoded } from "express";
const app = express();
import morgan from "morgan";
import compression from "compression";
import { createPool } from "mysql2";

import authRoutes from "./routes/auth.ts";
import siteRoutes from "./routes/site.ts";
import sitesRoutes from "./routes/sites.ts";
import regionsRoutes from "./routes/regions.ts";
import l4MarketsRoutes from "./routes/l4Markets.ts";
import l5MarketsRoutes from "./routes/l5Markets.ts";
import orgClustersRoutes from "./routes/orgClusters.ts";
import mscsRoutes from "./routes/mscs.ts";
import bscsRoutes from "./routes/bscs.ts";
import geoRoutes from "./routes/geo.ts";
import searchRoutes from "./routes/search.ts";
import { sendError } from "./errors.ts";


import path from 'path';
import { fileURLToPath } from 'url';
const __filename = fileURLToPath(import.meta.url); // get the resolved path to the file
const __dirname  = path.dirname(__filename);       // get the name of the directory

//connect to db and stuff the object into the app
const dbPool = createPool({
   host: 'mysqldb',
   user: process.env.MYSQL_USER,
   password: process.env.MYSQL_PASSWORD,
   database: 'FalconCode',
   waitForConnections: true,
   connectionLimit: 10,
   maxIdle: 10, // max idle connections, the default value is the same as `connectionLimit`
   idleTimeout: 60000, // idle connections timeout, in milliseconds, the default value 60000
   queueLimit: 0,
   enableKeepAlive: true,
   keepAliveInitialDelay: 0,
   // MySQL 9.x removed mysql_native_password; caching_sha2_password is the
   // only remaining plugin and requires public key retrieval on a plain TCP
   // connection. This is safe on the internal container network.
   allowPublicKeyRetrieval: true,
   ssl: false,
});
app.locals.db = dbPool;

app.use(json());
app.use(compression());
app.use(urlencoded({extended: false}));
app.use(morgan('combined'));
app.use(express.static(join(__dirname, "public")));

app.use((req, res, next) => {
   res.setHeader("Access-Control-Allow-Origin", "*");
   res.setHeader("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization");
   res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, DELETE, OPTIONS");
   next();
}); 

app.use("/auth", authRoutes);
app.use("/site", siteRoutes);
app.use("/sites", sitesRoutes);
app.use("/regions", regionsRoutes);
app.use("/l4Markets", l4MarketsRoutes);
app.use("/l5Markets", l5MarketsRoutes);
app.use("/orgClusters", orgClustersRoutes);
app.use("/mscs", mscsRoutes);
app.use("/bscs", bscsRoutes);
app.use("/geo", geoRoutes);
app.use("/search", searchRoutes);

// Anything no route matched, for every method (Express 5 no longer accepts
// a bare '*' path; a GET-only catch-all also left other methods to Express's
// HTML 404 page).
app.use(function(req, res) {
  res.status(404).json({ message: "Not found." });
});

// Last resort for anything thrown or passed to next(err), such as malformed JSON
// bodies: always answer with JSON, never Express's HTML page with a stack trace.
app.use(function(err: unknown, req: Request, res: Response, next: NextFunction) {
  if (res.headersSent) return next(err);
  sendError(res, err);
});

export default app;