# Falcon NG - Project Context

## What this is
A telecom network site management application: browse/search/map cell sites,
view/edit site equipment (BTS, sectors, carriers), performance data, and
site pictures. Built for personal/portfolio use; originally authored ~2023-2024,
being revived and modernized starting Dec 2025.

## Architecture
Docker Compose stack, all services in this repo:
- `mysql/` - MySQL 8. Two schemas: `FalconCode` (stored procedures, lookup
  reference data) and `FalconData` (User, UserLogin, Site, Bts, Sector,
  Carrier, geography tables). DDL in `mysql/ddl`, seed data in `mysql/dml`
  (numbered: 10_ ddl, 20+ dml, runs on fresh volume only).
- `server/` - Express API, TypeScript, ESM ("type": "module"). The real
  package root is `server/src/` (package.json, lockfile, and code all live
  there; the Dockerfile copies `src/` as `/app`). Routes -> controllers ->
  models pattern. Models call `FalconCode.*` stored procedures via mysql2
  pool; queries hitting `FalconData` use fully-qualified table names on the
  same pool. Run with `npm start` (nodemon + tsx). No tsc config; tsx runs
  the TS directly.
- `react/` - SPA, React 19, Vite 6, TypeScript, Redux Toolkit (slices +
  createListenerMiddleware "effects" files), React Router v7 (browser
  router), React Query, Leaflet/react-leaflet for maps. Pages under
  `react/src/pages`. IMPORTANT: many source files have CRLF line endings -
  use perl/sed for edits when str_replace fails to match.
- `nginx/` - reverse proxy, only exposed port (80 -> 8000).
- `pictures/` - static picture server.
- `auth/` - DEAD CODE. Orphaned CommonJS auth service, not in compose,
  superseded by server/src auth. Candidate for deletion.
- `kubernetes/` - old manifests, not maintained.

## Auth design (implemented Dec 2025)
- Login is DB-backed: `FalconData.UserLogin` (bcrypt password) joined to
  `FalconData.User`. JWT signed with `JWT_SECRET` env var, 1h expiry,
  payload `{ userId, fullName }`, response camelCase.
- Frontend stores token in localStorage; `checkAuthLoader` in
  `react/src/util/auth.service.ts` guards routes (currently /settings and
  /admin); expired tokens are cleared, redirect to /login.
- Seed login: `test@test.com` / `demo123$` (mysql/dml/24_user_login_dml.sql,
  userId 3 "Brian Knight").
- Server does NOT yet verify JWTs on API routes (CORS `*`, no auth
  middleware) - known gap.

## Conventions
- Server: callback-style models (`static get(db, params, result)`), thin
  controllers mapping req -> params -> model -> res.
- Frontend: Redux slices + listener-middleware effects handle all async;
  services in `util/*.service.ts`; CSS modules.
- npm dependencies are pinned with caret ranges; do not use `*` versions.
