# Falcon NG - Project Context

## What this is
A telecom network site management application: browse/search/map cell sites,
view/edit site equipment (BTS, sectors, carriers), performance data, and
site pictures. Built for personal/portfolio use; originally authored ~2023-2024,
being revived and modernized starting Dec 2025.

## Working preferences (owner)
- Prefer the correct approach over matching an existing project convention
  when the two differ (for example: return a 404 for an unknown id, even
  though the project's usual pattern is a blanket 500). Do not copy a bad
  pattern just to stay consistent; fix small things properly, in the files
  being touched anyway.
- If the correct approach needs significant work (a sweep across many
  files, a migration, a redesign), do the smallest safe thing now and add
  the full change to `UPGRADE-LOG.md` ("Next up" or "Known gaps") with
  enough detail to pick it up later.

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
  `react/src/pages`.
- `nginx/` - reverse proxy, only exposed port (80 -> 8000).
- `pictures/` - Express + sharp image service (package root `pictures/src/`,
  data in `pictures/pictures/<CASCADE>/<CASCADE>.<NNN|N>.jpg|txt`, tracked in
  git, ~8 MB, read from `PICTURES_PATH`, default `/data/pictures`). Routes:
  `/list/:code`, `/image/:code/:selection?width&height&format&crop`,
  `/text/:code/:selection`. Public, no auth, never receives the JWT.
  Audited Dec 2025, see UPGRADE-LOG #7 for open defects.
- GOTCHA (dependencies in containers): each service mounts a named volume
  over `/app/node_modules`, and the volume is filled from the image only
  when first created. Changing a package.json therefore does NOT update a
  running stack until that service's volume is removed
  (`podman volume ls`; stop+rm the service container and anything that
  depends on it, e.g. nginx; `podman volume rm`; then
  `podman-compose up -d --build <services>`).
  On a Windows host `podman-compose` is not on the PATH; use
  `podman compose build <svc>` then `podman compose up -d <services>`
  (same compose file, run through docker-compose.exe). Every service needs
  its `secrets/*.env` filled in; an empty `auth.env` makes every correct
  login a 500.
  Second cause, fixed for pictures only: a service without a
  `.dockerignore` has its HOST `src/node_modules` (macOS binaries, old
  versions) copied over the image's fresh Linux install by `COPY src .`.
  `pictures/.dockerignore` and `server/.dockerignore` fix it (react already
  had one). Any new service needs one too.
  Lockfiles: `package-lock.json` is committed for `server/src`,
  `pictures/src` and `react` (only the root one is ignored), and the
  Dockerfiles run `npm ci`, so images match the lockfile exactly. To change
  a dependency: `npm install <pkg>` in that project dir, commit both
  package.json and the lockfile, then recreate the volume as above.
- GOTCHA (stored procedures): `mysql/procedures/*.sql` only run on a fresh
  volume. After editing one, apply it to the live DB:
  `podman exec -i falcon_mysql mysql -u root -p<pw> < mysql/procedures/FalconCode.<name>.sql`
  (each file drops, recreates and re-grants EXECUTE to falcon).
- GOTCHA (dev loop): nodemon in the server container does NOT see edits
  made on the host (bind-mount events do not arrive), so after changing
  server code run `podman restart falcon_server`, and then
  `podman restart falcon_nginx` (nginx caches container addresses and
  returns 502 / "No route to host" after server, pictures or react are
  recreated or restarted). The vite dev server uses polling and does reload.
- GOTCHA (podman VM): the VM has 2 GiB RAM and MySQL uses ~740 MB of it.
  Building several images in parallel exhausted it and hung the VM (needed
  `podman machine stop/start`; MySQL recovered cleanly). Build one image at
  a time (`podman-compose build <svc>`), or raise it with
  `podman machine stop; podman machine set --memory 4096; podman machine start`.
- `auth/` - REMOVED (Dec 2025). Was an orphaned CommonJS auth service;
  auth now lives in server/src.
- `kubernetes/` - old manifests, not maintained.

## Auth design (implemented Dec 2025)
- Login is DB-backed: `FalconData.UserLogin` (bcrypt password) joined to
  `FalconData.User`. JWT signed with `JWT_SECRET` env var, 1h expiry,
  payload `{ userId, fullName }`, response camelCase.
- Frontend stores token in localStorage; `checkAuthLoader` in
  `react/src/util/auth.service.ts` guards routes (currently /settings and
  /admin); expired tokens are cleared, redirect to /login.
- DB PERMISSIONS (owner decision, Dec 2025): business logic is moving into
  the server, so the app user `falcon` may access tables directly, not only
  through stored procedures. Keep grants as narrow as the code needs
  (column-level where practical) and put each GRANT right after its
  CREATE TABLE in `mysql/ddl/10_falcon_ddl.sql`; DDL only runs on a fresh
  volume, so apply the same GRANT to the live DB too
  (`podman exec falcon_mysql mysql -u root -p... -e "GRANT ..."`).
  Current table grants: SELECT Timezone; SELECT UserLogin; UPDATE
  UserLogin(lastLoginSuccess, lastLoginAttempt, failedLoginCount);
  SELECT User(id, firstName, lastName). `falcon` cannot change passwords.
- Seed login: `test@test.com` / `demo123$` (mysql/dml/24_user_login_dml.sql,
  userId 3 "Brian Knight").
- `requireAuth` middleware (`server/src/middleware/auth.ts`) verifies
  `Authorization: Bearer <jwt>` (HS256 pinned) and sets `res.locals.user`
  `{ userId, fullName }`. It is applied ONLY to write routes (currently
  `PUT /site/:siteId`). Read-only GETs are intentionally public because
  the SPA is browsable before login and loads lookup lists at startup.
  Any NEW write (POST/PUT/PATCH/DELETE) route must use `requireAuth` and
  take the acting user from `res.locals.user`, never from the request body.
- Owner decision: reads stay anonymous-accessible; some individual reads
  may be tightened later by adding `requireAuth` to that route only.
- Frontend: all calls to our API go through `apiFetch` (`react/src/util/api.ts`),
  which adds `Authorization: Bearer <token>` when a valid token exists and
  sends nothing for anonymous users. A 401 after a token was sent fires a
  `falcon:unauthorized` window event; `App.tsx` turns it into `setLogout`.
  New API calls MUST use `apiFetch`, not raw `fetch`. Exceptions: login
  (`fetchLogin`) and other services (`/pictures`), which never get the token.
- CORS is still `*` (harmless behind nginx same-origin `/api`, tighten
  before any public deployment).

## Conventions
- Server: callback-style models (`static get(db, params, result)`), thin
  controllers mapping req -> params -> model -> res.
- Frontend: Redux slices + listener-middleware effects handle all async;
  services in `util/*.service.ts`; CSS modules.
- Stored procedures: LEFT JOIN every nullable column. `modifiedById` (all
  tables) and `Site.timezoneId` are nullable; an inner (or comma-style)
  join on them silently drops the row, which hid 5-13% of equipment and
  about 3,700 whole sites until Dec 2025. A "header" statement must always
  return exactly one row (use scalar subqueries for counts). Prefer explicit
  JOIN syntax over `FROM a, b WHERE ...`.
- Server errors (Dec 2025): handlers call `sendError(res, err)` from
  `server/src/errors.ts`; models pass errors to the callback and do NOT log
  them (sendError logs once). An unknown id is `new NotFoundError(...)`
  (404). Bad input is a 400 before the database: `router.param(name,
  integerParam)` from `middleware/params.ts` for path ids. Never send a
  driver error to a client (it carries the SQL and DB user). `app.ts` ends
  with a last-resort JSON error handler (no HTML/stack traces).
  Query and path parameters are validated with the helpers in
  `server/src/validate.ts` (`parseListQuery`, `parsePaging`, `intQuery`,
  `textQuery`, `requiredNumber`, `wholeNumber`), which throw
  `BadRequestError` (400); a handler just calls them, Express turns the
  throw into the response. Never read `req.query`/`req.params` with a bare
  `+value` or pass them to the database unchecked. Limits: page size 1-100,
  page number up to 1,000,000, ids up to 9 digits, text up to 50 chars (the
  procedures take VARCHAR(50)). Map bounds are only required to be finite
  (the map wraps past +/-180) and tile x/y may be negative.
  `test/errors.spec.ts` enforces this for every endpoint in
  `test/paths.ts` (`PUBLIC_READS`): add each new GET endpoint to that list.
- Line endings (Dec 2025): LF everywhere, UTF-8. Enforced by `.gitattributes`
  (`* text=auto eol=lf`, which overrides any machine's `core.autocrlf`),
  `.editorconfig` and `files.eol` in `.vscode/settings.json`. Before this,
  103 files were committed as CRLF; they were converted in one commit
  (`09d9323`, listed in `.git-blame-ignore-revs`). Do not write CRLF.
  New files created on Windows/WSL are fine: git converts them to LF.
- npm dependencies are pinned with caret ranges; do not use `*` versions.

## Testing (added Dec 2025)
Run on the host, one project at a time (not inside the containers):
- `cd react && npm test` - Vitest + Testing Library (jsdom). Tests sit next
  to the code as `*.test.ts(x)`; shared setup in `react/src/test/setup.ts`.
  Type-checked by `npm run build`. jest was removed (it could not read
  `import.meta.env`).
- `cd server/src && npm test` and `cd pictures/src && npm test` - Node's
  built-in runner (`node --import tsx --test`), no extra dependencies.
  Specs are `src/test/*.spec.ts` (nodemon ignores them; `.dockerignore`
  keeps them out of images). Pictures tests need `npm ci` on the host first.
- Server tests use a fake DB (`server/src/test/helpers.ts` `makeFakeDb`), so
  they cover controllers, middleware and routing, NOT the SQL. The SQL and
  stored procedures are only exercised by hand against the live stack, so a
  Postgres migration needs API contract/snapshot tests first.
- `routes.spec.ts` enforces two rules: every public read is listed in
  `PUBLIC_READS` (tighten a read = remove it there in the same commit), and
  every POST/PUT/PATCH/DELETE route must use `requireAuth` (except
  login/logout). It inspects Express 5 router internals (`app.router`)
  and fails if it cannot find `PUT /site/:siteId`, so a change in those
  internals shows up as a failure, not a silent pass.
- `cd server/src && npm run test:db` runs everything PLUS `test/db/*.spec.ts`,
  which exercise the real models against the real stored procedures in the
  running MySQL container (needs the stack up; reads `secrets/mysql.env`).
  Plain `npm test` skips them. Run it after any SQL/procedure change.
- API snapshot tests (`server/src/test/db/snapshots.spec.ts`): 121 requests
  (every GET endpoint with its sort/filter/paging variants, full lists, sites
  with many/no children, map tiles, and every error shape) are sent to the
  app against the real MySQL and compared with the answers recorded in
  `server/src/test/snapshots/*.json`. `npm run test:db` compares;
  `npm run snapshots:update` re-records (it refuses an answer that is not
  repeatable). Requests live in `test/db/snapshotCases.ts`. Rule: change an
  answer on purpose -> re-record and review the git diff in the same commit;
  a surprise diff is a bug. This is the acceptance test for the Postgres
  move: the same file must pass against the new database (numbers compared
  with a 1e-9 relative tolerance, row order and types exactly; the test
  connection pins the timezone to UTC so dates do not depend on the machine).
  NOT covered: writes (login bookkeeping, `PUT /site`), the pictures service.
- After changing code, also verify against the real DB/stack: a past login
  bug passed type-checks and module-load checks but never worked live.

## Future goals (owner directive, weigh in design decisions)

### AWS demo/sandbox hosting
The owner wants the option to host this as a demo/sandbox project in AWS.
Prefer decisions that work for that target:
- Keep everything containerized and 12-factor (config via env vars, no
  secrets in images, stateless app containers) so services can run on
  ECS/Fargate, App Runner, or Lightsail with minimal rework.
- The static SPA should stay deployable to S3 + CloudFront (the nginx proxy
  is a local-dev convenience, not a deployment requirement).
- Data volume should be portable: DB seed scripts must be able to
  initialize a fresh instance (RDS or containerized), not just the local
  docker volume.
- Cost-conscious defaults for a personal demo (small instance classes,
  autoscaling off or minimal, no services that charge for idle).

### Migrate MySQL -> Postgres
The owner is dissatisfied with constant MySQL changes and wants to move
back to Postgres at some point. Treat the current MySQL layer as
replaceable:
- The server's SQL lives in two places: stored procedures under
  `mysql/procedures/` (FalconCode) and inline queries in
  `server/src/models/`. A Postgres migration must port both; the
  procedures could be ported to PL/pgSQL functions or inlined into the
  models (inline is preferred - fewer moving parts).
- mysql2 pool/queries in models use callback style; pg supports a
  promise API, so the model layer should be rewritten to async/await
  rather than a mechanical translation.
- When making changes to the MySQL layer from now on, avoid adding NEW
  stored procedures if the logic could reasonably live in TypeScript in
  the model layer - that reduces future migration surface.
- The two-schema split (FalconCode/FalconData) maps to two Postgres
  schemas or just public with naming prefixes; decide at migration time.
- Base images are pinned (Dec 2025): `node:26-bookworm` (LTS) for server,
  pictures and react, `nginx:1.28-bookworm`, `mysql:8.4` (LTS). MySQL 9.x /
  26.x (Innovation track) removed mysql_native_password, so the pool in
  `server/src/app.ts` uses `allowPublicKeyRetrieval: true` (safe on the
  internal container network, not for internet-exposed connections). A
  MySQL data volume cannot be downgraded: switching an existing volume from
  the Innovation image to 8.4 needs a fresh volume (seed scripts rebuild it).
