# Falcon NG - Modernization Log & Roadmap

Living document tracking the modernization effort started Dec 2025.
Update after each work session.

## Done

### 1. Dependency baseline (Dec 2025)
- Deleted orphaned `server/node_modules/` and `server/package-lock.json`
  (leftovers from an old layout; the real package root is `server/src/`).
- Replaced all `"*"` wildcard deps in `server/src/package.json` with pinned
  caret ranges.
- Ran `npm audit fix`: 14 vulnerabilities -> 0 (express 4.22.3, body-parser
  1.20.9, compression 1.8.2, morgan 1.12.1, mysql2 3.26.0, tsx 4.23.15).

### 2. Auth: DB-backed login + route guards (Dec 2025)
- New `server/src/models/auth.ts`: findByUsername (UserLogin + User join),
  recordLoginSuccess, recordLoginFailure.
- Rewrote `server/src/controllers/auth.ts`: bcryptjs compare, lockout after
  10 failures, camelCase response, JWT { userId, fullName } 1h.
- Added bcryptjs dep; seeded `test@test.com` / `demo123$`
  (`mysql/dml/24_user_login_dml.sql` - NOTE: existing docker volume needs
  this run manually: `mysql FalconData < mysql/dml/24_user_login_dml.sql`).
- Frontend: fixed EXPIRED-token bug in `auth.service.ts` (expired tokens
  now cleared, `checkAuthLoader` redirects to /login), `auth.effects.ts`
  uses `getAuthToken()`, guards active on /settings and /admin in
  `AppRouter.tsx`.
- Server app import verified clean; frontend auth files type-check clean.

### 3. Dead code removal + 31 TypeScript errors fixed (Dec 2025)
- Deleted orphaned `auth/` directory (CommonJS auth service, never
  containerized, superseded by server/src auth).
- Cleared stale `AUTH_URL` from `server/.env`.
- Fixed all 31 pre-existing TS build errors; frontend now builds clean.
  Key changes:
  - `Modal.tsx`: proper `useRef<HTMLDialogElement>(null)`, null-guard in
    effect, non-null assertion on portal target.
  - `Select.tsx`: removed unused `styles` import.
  - `browse.model.ts`: replaced domain-named group types
    (RegionGroupType etc.) with unified `GroupType {id, name, parentId?}`;
    kept raw API shapes as `*Raw` types for the service boundary.
  - `browse.service.ts`: `fetchGroup` now normalizes API keys
    (`regionId`/`regionName` → `{id, name, parentId}`) so the whole app
    uses one consistent shape.
  - `ui.slice.ts` / `ui.effects.ts`: updated to `GroupType[]` throughout.
    Also fixed a copy-paste bug where the l5Markets fetch was registered
    on `fetchL4Markets` instead of `fetchL5Markets` — l5Markets data was
    accidentally loaded twice, never via its own action.
  - `Breadcrumbs.tsx`: updated to use `.id` / `.name` / `.parentId`.
  - `maps.slice.ts`, `site.slice.ts`: stub reducers use `_state`/`_action`
    with explanatory comments.
  - `site.effects.ts`: cleared fully-commented stub body for saveEditSite.
  - `search.effect.ts`: removed unused `PayloadAction` import.
  - `PicturesTab/index.tsx`: `_` prefixed unused params, fixed malformed
    img src attribute (mismatched quote in original), added missing `key`.

### 4. Merge of origin/main dependency updates (Dec 2025)
- Merged `origin/main` (48ed9b8 "misc"): react deps (FontAwesome 7,
  Vite 7, TS 5.9, RTK, React Query, Router bumps), pictures deps,
  mysql Dockerfile newline fix. All accepted; frontend builds clean.
- Conflict on `server/src/package.json` resolved by keeping our pinned
  + audited versions (upstream still had `"*"` wildcards).
- `npm audit fix` in react/ cleared the maplibre critical; 18 moderate
  remain, all in jest@30's glob/minimatch tree (dev-only, see item 3).

### 5. MySQL 9.x auth fix + JWT middleware (Dec 2025)
- MySQL `latest` is now 9.x (reports as 26.10); `mysql_native_password`
  is removed entirely, so the earlier plan to switch the user plugin was
  dropped. Fix: `allowPublicKeyRetrieval: true` + `ssl: false` in the pool
  in `server/src/app.ts` (OK on the internal container network only).
  Fallback if MySQL breaks again: pin `mysql:8.0` (see steering).
- Runtime is podman, not docker (`podman compose up --build server`).
- New `server/src/middleware/auth.ts` `requireAuth`: Bearer JWT, HS256
  pinned, 401 on missing/invalid/expired, 500 if JWT_SECRET unset.
  Applied to `PUT /site/:siteId` only. Reads stay public by design.
- `updateSite` controller now takes `userId` from the verified token
  instead of the request body.
- Verified with a throwaway script (9 cases: no header, wrong scheme,
  garbage, wrong secret, expired, alg none, HS512, bad payload, valid;
  plus missing secret). No test framework yet, so not committed.

### 6. Frontend sends auth token on API calls (Dec 2025)
- New `react/src/util/api.ts` `apiFetch`: attaches Bearer token when a
  valid one is stored, nothing when anonymous. 16 API calls in the browse,
  map, search and site services now use it. `fetchLogin` and the
  `/pictures/list` call deliberately keep plain `fetch`.
- 401 after a token was sent -> `falcon:unauthorized` event -> `App.tsx`
  dispatches `setLogout`. 401 without a token is left to the caller.
- Owner decision recorded: reads never get mandatory login; individual
  reads may be tightened with `requireAuth` later (server-only change).
- Verified: frontend builds clean; throwaway test of apiFetch, 10 cases
  (anonymous, logged in, expired, header preservation, 401 handling).
- AWS note: CloudFront must forward `Authorization` and not cache any
  route that gets tightened.

### 7. Pictures service audit (Dec 2025) - findings only, no code changed
Tested with a throwaway local harness (host express 4.21.1, same as the
container) plus read-only probes of the live stack. Defects, worst first:
- **One-request process crash, unauthenticated.** The sharp stream in
  `/image` has no 'error' handler. `?width=100000&height=100000` ("Processed
  image is too large") and a corrupt/unsupported .jpg both raise an uncaught
  exception, and the client hangs. In the real service that kills node and
  nodemon then waits for a file change, so the service stays dead until the
  container is restarted. (Not run against the live service for this reason.)
- **Latent startup crash on Express 5.** `app.get('*', ...)` throws "Missing
  parameter name" on 5.2.1 (confirmed on a fresh install). It only works now
  because the running container has a stale express 4.21.1 (see steering
  GOTCHA). Fix this BEFORE refreshing the pictures node_modules volume.
- `:selection` is not validated (cascade code is). Encoded `%2F` reaches the
  filesystem but fails only because the path contains a nonexistent
  `CASCADE.` directory; safe by accident, not by design. nginx also decodes
  and normalizes `%2F` before it reaches the service.
- No limits: width/height unbounded, `format` not whitelisted (sharp rejects
  bad values, which return 204 and log a stack trace, no header injection).
- Minor: no Cache-Control (every request re-encodes; CloudFront would fix
  this on AWS), `list` swallows all errors as `[]`, Dockerfile uses
  unpinned `node:bookworm` and `npm install`, caption fetch in the frontend
  PicturesTab is still a stub.
- Verified OK: bad width/format/crop values do not crash (caught, 204);
  `list` and `text` routes work; data is tracked in git so fresh clones
  have it.

### 8. Pictures service fixes (Dec 2025)
- `pictures/src/app.ts`: image is processed into a buffer instead of piped
  (corrupt file -> 500, no crash or hang); width/height must be whole
  numbers 1-4000; format limited to webp/jpeg/png and crop to sharp's fit
  values (else 400); `:selection` validated like the cascade code (400);
  text route uses readFile instead of a stream; the 404 fallback is now
  `app.use` so it works on Express 5.
- New `pictures/.dockerignore` (excludes node_modules, .DS_Store). Root
  cause of the stale versions: without it `COPY src .` overwrote the
  image's Linux install with the host's macOS node_modules. The pictures
  volume was also recreated (nginx had to be stopped and recreated too,
  because it depends on pictures).
- Pictures container now runs express 5.3.0, sharp 0.34.5, nodemon 3.1.14,
  Linux binaries only.
- Verified: 28-case harness on Express 4.21.1 and 5.2.1 (0 failed, 0
  uncaught exceptions), then live through nginx (list, image at the
  frontend's 800x800, png, text, bad width/format 400, traversal, missing
  site, 404, service alive after the old crash request). Not run live:
  the corrupt-file case (covered by the harness).
- Same flaw remains in `server/` (no .dockerignore), see Next up.

### 9. Server .dockerignore (Dec 2025)
- Added `server/.dockerignore` (same flaw as pictures). Server image now
  has linux-arm64 esbuild only. Server volume recreated (nginx and react
  depend on server, so all three were recreated). Public reads, search,
  geo, and the PUT 401 checks (no token, garbage token) verified live.
- FOUND: DB-backed login has never worked on the live stack. The `falcon`
  DB user cannot SELECT `FalconData.UserLogin` (ER_TABLEACCESS_DENIED), so
  /auth/login returns 500 "Login error." My earlier auth work (Done #2)
  was only verified by module load and type-check, not against the real
  database. Not caused by the rebuild.

### 10. Login fixed: DB grants for the app user (Dec 2025)
- Owner approved direct table access for the app user (business logic is
  moving into the server code, and the DB engine will change anyway).
- Added to `mysql/ddl/10_falcon_ddl.sql` and applied live: SELECT
  `UserLogin`; UPDATE `UserLogin`(lastLoginSuccess, lastLoginAttempt,
  failedLoginCount); SELECT `User`(id, firstName, lastName).
- Verified for real this time against the live stack: password-column
  UPDATE and other User columns are denied; wrong password 401 and
  failedLoginCount 1; unknown user 401; correct login 200 with userId 3,
  "Brian Knight", token, and failedLoginCount reset to 0; PUT with that
  token 200 (401 without). Lesson: verify auth against the real DB, not
  just module load.

### 11. Lockfiles committed, Dockerfiles use npm ci (Dec 2025)
- Removed the blanket `package-lock.json` ignore (now `/package-lock.json`,
  root only: that lock is empty and belongs to the stray ncu helper).
- Committed lockfiles for server/src, pictures/src, react. Regenerated the
  pictures one (it pinned express 4.21.1 against a ^5.2.1 range); it
  records all sharp platform binaries so a Mac-made lock works in Linux.
- server, pictures and react Dockerfiles now `COPY package.json
  package-lock.json` and `RUN npm ci`.
- Verified after recreating all volumes: every installed package in the
  three containers matches its lockfile (server 139, pictures 116, react
  410 packages checked, 0 mismatches), Linux-only native binaries, and the
  full stack passes end to end (public reads, pictures incl. 400 on bad
  width, 401s, login, PUT with token 200, no errors in logs).
- Incident: building three images in parallel hung the 2 GiB podman VM;
  recovered with `podman machine stop/start` (hard stop, MySQL crash
  recovery clean, 56,439 sites / 1,340 users intact). A macOS update
  reboot then interrupted the final verification; resumed, nothing lost.
- OPEN: `npm audit` on pictures reports high-severity `sharp` issues
  (libvips/libheif/librsvg CVEs) whose only fix is `--force` to a
  pre-release. Exposure is low: the service only decodes the repo's own
  .jpg files, never uploads. Revisit when a stable sharp release fixes it.
  Also react has 18 moderate dev-only audit findings (jest, see item 3).

### 12. Test foundation (Dec 2025)
- react: removed unused jest, added Vitest + Testing Library + jsdom
  (`vite.config.ts` test block, `src/test/setup.ts`). 31 tests: apiFetch,
  auth.service, fetchGroup normalization, Breadcrumbs parent chain. This
  also cleared all 18 dev-only audit findings (they came from jest's tree).
- server: node:test + tsx, 57 tests: requireAuth (every rejection path and
  the HS256 pin), login controller against a fake DB (lockout, failure and
  success recording, response shape, no hash leak, DB error hides
  internals), public-read list, PUT protection, and a router scan that
  fails if any new write route lacks requireAuth.
- pictures: node:test + tsx, 28 tests against Express 5.3.0 and real
  sample images (resize dimensions, formats, corrupt file, limits,
  traversal, 404). Host node_modules refreshed with `npm ci`.
- Every suite was mutation-checked: 16 deliberate breakages (token not
  sent, lockout removed, algorithm pin removed, auth dropped from PUT,
  dimension cap removed, old `*` route restored, etc.) each failed the
  expected tests, then the code was restored.
- nodemon.json ignores `test/**`; `.dockerignore` (server, pictures)
  excludes `src/test`.
- Found while testing (NOT fixed, see Known gaps): three paging/sorting
  parameter mismatches between frontend, controllers and models.

### 13. Sort/filter/paging parameter bugs fixed (Dec 2025)
- `GET /search`: the frontend now sends `pageNumber`/`pageSize` (it sent
  snake_case, which the API ignored), so the search page size and paging
  work. `react/src/util/search.service.ts`.
- `GET /regions/perf`: `models/regions.ts` now reads the camelCase params
  the controller sets (it read snake_case names that were never set).
- `GET /sites/perf`: the controller now passes `filterString` and
  `orderBy` (it dropped them).
- `GET /mscs/perf`: fixed a typo, `getMscsPperf` -> `getMscsPerf`. The
  endpoint returned 500 before; the frontend does not call it. (Earlier I
  wrongly suspected a missing grant: grant lines list procedure names in
  lower case, `falcon` can execute it.)
- Safe to wire up: the procedures use sort/filter only in a CASE and a
  bound LIKE, never dynamic SQL.
- Tests written first and seen failing on the old code: server
  `perfParams.spec.ts` (8 cases: every perf endpoint passes each param in
  the right position, 3 failed before) and react `search.service.test.ts`
  (5 cases, 3 failed before). Totals now: server 65, react 36, pictures 28.
- Verified live after restarting server and nginx: regions asc/desc now
  differ, pageSize=2 returns 2 rows with page 2 different, filter "north"
  returns 1 row; sites/perf desc returns `BI99XT003` first; mscs/perf 200
  with 171 rows; search pageSize=3 returns 3 rows and a different page 2.

### 14. Browse-table headers, filters and a crash fixed (Dec 2025)
- Found with the real models against the real DB: for l4Markets,
  l5Markets and orgClusters a filter matching nothing (or an unknown id)
  threw inside the mysql2 callback, which would crash the whole server
  (no nodemon restart). Every level also returned no `name`/`id`/parent
  (procs returned `regionName`, `l4MarketName`... while the models read
  `groupName`, `parentName`...), so page titles were blank (" Region
  Performance"). The sites proc's `totalRowCount` ignored the filter.
- Fixed in the four stored procedures (`getL4MarketsPerf`,
  `getL5MarketsPerf`, `getOrgClustersPerf`, `getOrgClusterSitesPerf`):
  the header statement now returns `groupId`, `groupName` (and
  `parentId`, `parentName` where there is a parent), always exactly one
  row, with a filtered count subquery. Applied to the live DB (live
  definitions were backed up first to /tmp/proc-backup, now lost on
  reboot; git history has the old SQL) and grants re-checked.
- The l4/l5/orgClusters models no longer throw on a missing header row;
  they report an error to the caller (sites already did).
- Tests: `hierarchyModels.spec.ts` (20 unit cases, models called directly
  with a fake DB) and `test/db/hierarchy.spec.ts` (25 cases against the
  real procedures: names and parents, empty and matching filters, count
  consistency, asc/desc, paging without overlap, unknown ids, no uncaught
  exceptions) run with `npm run test:db`. Mutation check: with the old
  procedures put back, 8 db tests fail (all four levels); with the fixed
  ones all 110 pass.
- Verified live through nginx after `podman restart falcon_server` and
  `falcon_nginx`: names and parents present, empty filters return total 0
  with the header, sites `bi99` total 1, unknown ids return 500 with no
  crash and zero crash lines in the log.

### 15. Error handling cleanup (Dec 2025)
- New `server/src/errors.ts`: `NotFoundError` and `sendError(res, err)`.
  NotFoundError -> 404 with its message; client errors raised by Express
  (malformed JSON, oversized body) -> their 4xx; everything else is logged
  once and answered with a generic `500 {"message":"Internal server
  error."}`. Driver errors, with their SQL text and DB user name, no longer
  reach clients (they did, e.g. on `/l4Markets/perf/abc`).
- All 29 `res.status(500).json({ message: err })` handlers across 10
  controllers now use `sendError`. The login controller keeps its own
  generic "Login error." 500s.
- `app.ts` ends with a last-resort JSON error handler (NODE_ENV is not
  production, so Express would otherwise return an HTML page with a stack
  trace for a malformed JSON body or an exception inside a handler).
- Unknown ids on the four browse-table endpoints are now 404
  ("Region not found." etc.), via NotFoundError from the models.
- Bad input is now a 400, not a 500 or a database error: path ids via
  `router.param(..., integerParam)` (new `middleware/params.ts`; l4/l5/
  orgClusters/bscs/site routes), the `id` query of `/sites/perf`, and the
  four geo "Invalid ..." cases that returned 500.
- 25 duplicate `console.error(err)` lines removed from the models so each
  failure is logged exactly once (in `sendError`). Debug prints removed
  from `models/sites.ts`.
- Tests: new `test/errors.spec.ts` (61 cases: every GET endpoint with a
  database failure gives a generic 500 that leaks nothing and logs once;
  thrown exceptions; 404s; 400s that never reach the DB; malformed and
  oversized bodies; `sendError` itself) and `test/paths.ts` (the shared
  endpoint list). Totals: server 146 (171 with `npm run test:db`).
- Mutation-checked: 9 deliberate breakages (leaking the raw error,
  removing the last-resort handler, geo back to 500, no 404 mapping, a
  duplicate log, missing param check, missing sites id check, trusting any
  4xx, plain Error instead of NotFoundError) each failed the right tests.
- Verified live: unknown id 404, `abc` id 400, geo and malformed JSON 400,
  a genuine DB error (`/regions/perf?pageNumber=abc`) gives the generic 500
  with the detail only in the server log; all endpoints, login and the
  token-bearing PUT still work; no crash lines.

### 16. Line endings normalized to LF (Dec 2025)
- Cause: no `.gitattributes`, no `.editorconfig`, no `core.autocrlf`; files
  committed from Windows stayed CRLF while Mac/WSL files were LF. 103 of
  229 tracked text files were CRLF (84 of them in react/, plus
  `docker-compose.yaml`, `kubernetes/*.yaml`, three Dockerfiles, 7 SQL
  procedures). No file mixed both, all were valid UTF-8, no BOMs.
- Added `.gitattributes` (`* text=auto eol=lf`, images marked binary),
  a minimal `.editorconfig` (utf-8, lf) and `"files.eol": "\n"` in
  `.vscode/settings.json`.
- Converted the 103 files in one commit (`09d9323`). Proof it was
  whitespace-only: a content hash of every text file (with CRLF folded to
  LF) matched before and after, except the intended `.vscode/settings.json`
  edit. Afterwards the index holds 229 LF files and 0 CRLF.
- `.git-blame-ignore-revs` lists that commit (GitHub honors it; locally run
  `git config blame.ignoreRevsFile .git-blame-ignore-revs` once per clone).
- Re-ran everything: server 146 (171 with test:db), pictures 28, react 36,
  react build, compose file parses, lockfiles consistent, live stack OK.
- OTHER MACHINES (Windows, WSL), once after pulling: commit or stash local
  work first, then `git pull` and `git rm --cached -r . && git reset --hard`
  to re-check-out every file as LF (this discards uncommitted changes).
  `core.autocrlf` no longer matters there, `.gitattributes` decides.

### 17. Request parameter validation (Dec 2025)
- New `server/src/validate.ts` and `BadRequestError` (400) in `errors.ts`.
  Every list endpoint now takes its filter, sort and paging through one
  `parseListQuery`: pageNumber 1-1,000,000, pageSize 1-100 (the UI offers 7,
  15, 30), filterString/orderBy/q at most 50 characters, orderDir `asc` or
  `desc` (any case), digits-only ids. Repeated parameters (`?a=1&a=2`) and
  `a[b]=1` objects are rejected. Geo bounds must be finite numbers
  (scientific notation allowed; no +/-180 limit because the map wraps) and
  tile x/y/zoom whole numbers (x/y may be negative, zoom 0-30).
- Used by regions, l4/l5/orgClusters, sites, mscs, bscs, search and geo
  controllers; all hand-written `+req.query.x` coercions are gone. Before,
  `?pageNumber=abc` or a repeated parameter failed inside MySQL (generic
  500), a 100000-row page size was accepted, `orderDir=sideways` was
  silently ignored, tile `0x10` and `1.5` and empty bounds were accepted.
- Found and fixed on the way: `GET /bscs/:mscId?equipmentVendorId=` set
  `switch_id`/`equipment_vendor_id`, names its model never read, so both
  filters were dropped; the mscs perf endpoint passed the vendor id as a
  raw string; the `getMscs` and `getBscs` stored procedures failed outright
  (`Column 'name' in order clause is ambiguous`), so `/mscs` and `/bscs`
  returned 500 (qualified `sw.name` / `b.name`, applied to the live DB,
  old definitions backed up to /tmp/proc-backup). Neither endpoint is used
  by the UI. Debug `console.log` lines removed from the mscs and bscs
  models.
- Tests: `validation.spec.ts` (every list endpoint against 20 bad inputs,
  vendor ids, search, sites id, geo bounds and tiles, plus the limits and
  the map-style values that must still work), the plain getters added to
  `perfParams.spec.ts`, and `test/db/lookups.spec.ts` (mscs/bscs against
  the real procedures) with a shared `test/db/helpers.ts`. Totals: server
  458 (488 with `npm run test:db`).
- Mutation-checked: 10 breakages (no digit check, page cap raised, orderDir
  unchecked, arrays accepted, no length limit, loose number check, zoom
  limit removed, bscs snake_case names back, mscs raw string back, the old
  procedures put back) each failed the right tests.
- Verified live after restarting server and nginx: all bad inputs are 400
  with a message, `/mscs` and `/bscs` return data and their filters work,
  and what the UI and map really send still works.

### 18. API snapshot tests, and the bugs reviewing them exposed (Dec 2025)
- New snapshot suite (see steering "Testing"): 121 requests recorded in
  `server/src/test/snapshots/` (6 files, 304 KB), `npm run test:db` compares,
  `npm run snapshots:update` re-records. Unit-tested comparison
  (`snapshotDiff.spec.ts`, 16 cases): exact on types, order and error text,
  1e-9 relative tolerance on floats. Recording fetches each request twice and
  refuses a non-repeatable answer. Passes under TZ=UTC, Los_Angeles and Tokyo.
- Reading the first recording turned up real bugs, all fixed first so the
  baseline is correct, not just current:
  * `getSite` required a timezone and a modifier (comma joins), so 3,733
    never-modified and 3,009 timezone-less sites returned nothing: the site
    page was blank for them. Now LEFT JOINs. (`/site/AL98XF001`)
  * `getSiteBts`, `getSiteSectors`, `getSiteCarriers` (and unused
    `getSiteInfo`) inner-joined User on the nullable `modifiedById`, hiding
    2,728 of 54,818 BTS units, 15,550 of 122,612 sectors and 14,002 of
    113,325 carriers from the site page. Counts now match the tables.
  * An unknown site returned `200 {}`; now `404 "Site not found."` (the UI
    already shows the server's message as an error).
  * `getBscsPerf` reported total 1 instead of 328 without an MSC, and
    `Bscs.getPerf` threw inside the driver callback for a no-match filter, an
    unknown vendor or an unknown MSC, which would crash the server (public,
    no login). Header rewritten with scalar subqueries; unknown MSC is a 404.
  * Map tiles (`/geo/tile/*`, `/geo/json/*`) passed snake_case bounds to a
    model that read camelCase, so they always answered empty. Fixing only
    that would have exposed two more: the sector tile assigned to an
    undeclared variable (ReferenceError inside a callback = server crash) and
    read snake_case row keys. Rewritten to the GeoSite/GeoSector shape the
    frontend declares (camelCase, sectors grouped per site); the GeoJSON
    property is `cascadeCode`. No component uses tiles today.
  * Frontend: `Site`/`Bts`/`Sector`/`Carrier` types and `SiteDetails` read
    `createdByName`/`modifiedByName`, the API sends `createdBy`/`modifiedBy`,
    so "Created by" showed no name. Types now match; timezone and modifier
    are typed nullable.
- Procedures applied to the live DB (old definitions backed up in
  /tmp/proc-backup, lost on reboot; git history has them): getSite,
  getSiteBts, getSiteSectors, getSiteCarriers, getSiteInfo, getBscsPerf.
- Tests: `geoTiles.spec.ts` (11), `site.spec.ts` (real DB: never-modified
  site, counts taken from the tables), bscs perf invariants in
  `lookups.spec.ts`, bscs perf model cases, `SiteDetails.test.tsx` (5).
  Totals: server 491 unit / 657 with `npm run test:db`; react 41.
- Mutation-checked: edited values, swapped rows, number-as-text, missing and
  stale recordings, changed HTTP status, the old buggy procedures put back
  into the live DB (9 snapshot cases fail with messages such as
  `$.totalRowCount: expected 328, got 1`), a changed ORDER BY (`/regions`
  fails with `$[0].regionName: expected "Affiliate", got "West"`), and the
  SiteDetails field names and null guards.

### 19. moment replaced by dayjs (Dec 2025)
- `moment` (deprecated) removed from `react/`, `dayjs` ^1.11.23 added
  (package.json and lockfile). Four files used it, all with plain
  `format()` calls whose tokens (`M/D/YYYY h:mm:ss a`) mean the same in
  dayjs, so no plugins are needed: `BtsRows.tsx`, `CarrierRows.tsx`,
  `SiteDetails.tsx`, `ui.slice.ts`. Output checked to match.
- One difference: an unparseable date prints `Invalid Date` (moment:
  `Invalid date`). `SiteDetails.test.tsx` now checks case-insensitively.
- Verified: `npm run build` (tsc + vite) and `npm test` (41) pass. React
  node_modules volume recreated; the live stack serves the app and dayjs
  (moment absent from the container) after restarting nginx.
- Windows host gotcha: run vitest from a path with an upper-case drive
  letter (`C:\...`). Started from `c:\...` every suite fails with
  "Vitest failed to find the current suite" (probably two copies of vitest
  loading under differently cased paths; not investigated further).

### 20. Dependency refresh, part 1: in-range updates and unused packages (Dec 2025)
- In-range updates (`npm update --save`, which also raises the caret
  floors in package.json to the locked versions): react
  `@tanstack/react-query` 5.108.5; server `cors` 2.8.6, `jsonwebtoken`
  9.0.3, `mysql2` 3.26.1, `nodemon` 3.1.14, `@types/compression`,
  `@types/express`, `@types/morgan`.
- Removed, nothing used them: react `node-check-updates` (stray),
  `@types/react-router-dom` (v5 typings; React Router 7 ships its own),
  `@types/loadable__component`; server `@types/bcryptjs` (bcryptjs 3
  ships its own types).
- Verified: react build + 41 tests; server 491 unit tests and 657 with
  the real-DB suite (snapshots unchanged). Server node_modules volume
  recreated; live checks: pages, API, unknown site 404, pictures, login
  (401 wrong password, 200 right).
- Left as is: `npm audit` reports 2 moderate issues in `minimatch` under
  `nodemon` (dev tool, local file globs only); the offered fix downgrades
  nodemon. Revisit when nodemon releases a fix.
- Found: `npm run lint` is probably broken already. ESLint 9 ignores
  `.eslintrc.cjs` unless it is migrated to `eslint.config.js`. Fix with
  the react toolchain update (part 3).
- Windows host gotchas found on the way:
  * `podman-compose` is not on the Windows PATH; `podman compose` works
    (it runs `docker-compose.exe` as the provider).
  * `secrets/auth.env` must contain `JWT_SECRET`; an empty one starts the
    server fine but every correct login is a 500 ("secretOrPrivateKey
    must have a value").
  * `npm run test:db` and `snapshots:update` set env vars with Unix
    syntax (`FALCON_DB_TEST=1 node ...`) and fail in cmd. Run them from
    WSL/Git Bash, or `set FALCON_DB_TEST=1` first (and clear it after:
    plain `npm test` then runs the DB suite without credentials and fails).

### 21. Dependency refresh, part 2: server on Express 5 (Dec 2025)
- `express` ^5.3.0 (was 4.22). `body-parser` removed from package.json:
  nothing imported it (the app uses `express.json()`, which Express 5
  bundles with body-parser 2).
- Changes Express 5 required:
  * Optional path segments use the new syntax: `/:mscId?` became
    `{/:mscId}` in `routes/bscs.ts`, `l4Markets.ts`, `l5Markets.ts`,
    `orgClusters.ts`.
  * The 404 catch-all `app.get('*')` (throws on Express 5) is now
    `app.use(...)`, so every method gets JSON. Before, only GET did;
    POST/PUT/DELETE to an unknown path got Express's HTML page. The
    message changed from "Server Error - 404" to "Not found." (the
    frontend never read it); `snapshots/errors.json` re-recorded, a
    one-line diff.
  * `req.body` is undefined when no JSON body was sent (Express 4 gave
    `{}`). `login` and `updateSite` default it, so a body-less login is a
    400, not a 500. `login` also returns 400 for a username or password
    that is not text (a number used to crash `.trim()`).
  * The default query parser is now "simple": `?a[b]=1` no longer becomes
    an object, so it is an unknown parameter and ignored (was a 400). Kept
    the default deliberately (no object injection at all).
- Tests: two login cases for non-text fields, two for no/non-JSON body;
  404 checked for GET, POST, PUT and DELETE; the write-route guard in
  `routes.spec.ts` now also asserts it found `PUT /site/:siteId`, so it
  cannot pass vacuously if the router internals change again;
  `PUBLIC_READS` gained the id forms (`/l4Markets/1`, `/bscs/9`, ...); the
  bracket cases moved to one test asserting nothing reaches the DB.
  Totals: server 495 unit / 661 with `test:db`.
- Verified live after recreating the server node_modules volume: all list
  and optional-id routes, bad id 400, unknown path JSON 404 (GET and
  POST), pictures, login (400 no body, 401 wrong, 200 right), PUT without
  a token 401.

### 22. Dependency refresh, part 3: react toolchain (Dec 2025, lint fixes pending)
- `vite` ^8.4.1 (was 7.3), `jsdom` ^31.0.1, `eslint` ^10.16.0,
  `eslint-plugin-react-refresh` ^0.5.8. `@typescript-eslint/eslint-plugin`
  and `@typescript-eslint/parser` replaced by the unified
  `typescript-eslint` ^8.74.0; added `@eslint/js` and `globals` (needed by
  the flat config). Peer ranges checked first: vitest 5 and
  plugin-react-swc 4 accept vite 8; react-hooks 7 accepts eslint 10.
- ESLint config migrated: `.eslintrc.cjs` deleted, `eslint.config.js`
  (flat config) with the same rule sets (eslint recommended,
  typescript-eslint recommended, react-hooks recommended, react-refresh
  `vite` preset). One addition: names starting with `_` are allowed to be
  unused, matching what tsc's noUnusedLocals/noUnusedParameters accept.
  `npm run lint` lost `--ext ts,tsx` (removed in flat config).
- Lint had been broken since ESLint 9 (it ignored `.eslintrc.cjs`), so it
  now reports findings that were already in the code: 27 errors and 9
  warnings in 20 files (see Known gaps, "Lint findings"). Committed with
  lint failing, by owner decision; fix in a separate commit.
- Verified on the Windows host: `npm run build` (vite 8 build ~0.3 s, was
  ~4 s) and `npm test` (41) pass. NOT yet verified live: the react image
  was rebuilt and started on Windows, but the shell hung before the check.
- Note for TypeScript 7: `typescript-eslint` 8.74 requires TypeScript
  `<6.1.0`, so TS 7 also waits on typescript-eslint support.
- Note: vitest 5 and jsdom 31 need Node 22.12+/22.22+ (24.x, 26+; not 25, see
  Done #23); the react image uses unpinned `node:bookworm` (currently 26).
  Pin it in part 4.

### 23. Part 3 on the Mac: catch-up, plugin swap, live check (Dec 2025)
- Caught up with the five Windows commits (moment to dayjs, in-range
  updates, Express 5, steering, React toolchain). This Mac's host
  `node_modules` (server 51 packages, react 75) and its server and react
  containers were stale: the running dev server returned 500 for every
  module importing `dayjs`, and a server restart would have loaded the new
  `{/:id}` routes on Express 4 (the list endpoints 404). The running server
  only looked fine because the old code was still in its memory.
- Fixed (the "step 0" below): `npm ci` in `server/src` and `react`; server and
  react images rebuilt one at a time; both node_modules volumes recreated
  with nginx. Verified: containers match their lockfiles package for package
  (server 136, react 273), Express 5.3.0, Vite 8.4.1, no moment.
- Step a done: `@vitejs/plugin-react-swc` replaced by `@vitejs/plugin-react`
  6.3.1 (Vite 8's recommended plugin); the only code change is the import in
  `vite.config.ts`. `@swc/core` and its install-script warning are gone from
  the image build (only macOS-only `fsevents` has an install script left).
- Step b done (the live check part 3 never had): react image rebuilt and
  volume recreated; dev server ready in 228 ms; Fast Refresh runtime is wired
  into the served modules; every module and the API answer through nginx. NOT
  checked in a real browser (map rendering, clicking through a site page).
- Results on the host: server 495 unit / 661 with `test:db`, pictures 28,
  react 41, build ~0.2 s, `npm audit` clean for react.
- Node: this Mac runs Node 25.2.1. vitest 5, jsdom 31 and w3c-xmlserializer
  declare `^22.12 || ^24 || >=26`, so `npm ci` warns (EBADENGINE) on 25
  (the odd-numbered, non-LTS line). Everything passes anyway, but use Node
  24 LTS (or 26) on the host. The react image runs Node 26.13.
- `npm audit`: server and pictures still report moderate findings
  (nodemon's `minimatch`; pictures' `sharp`), unchanged from before.

### 24. React lint fixes, `npm run lint` green (Dec 2025)
- All 27 errors and 9 warnings from Done #22 fixed in small commits, tests
  first where behavior could change (react tests 41 -> 82).
- Mechanical: `prefer-const`, `Function` prop types, `auth.slice` `@ts-ignore`.
- `PageNumber`: button components were defined inside render, so React
  remounted them each render and the page-number input lost focus. Moved out.
- `Breadcrumbs` no longer reassigns props. `EditSite` and `SearchPage` no
  longer set state in an effect (copy-prop-to-state is done during render,
  which also removed an extra render).
- `AppRouter`: lazy pages moved to `pages/lazyPages.ts`.
- `exhaustive-deps`: added the missing deps in App, BrowsePage, MapPage,
  InsetMap, SearchPage and SitePage. Effects re-run only when their guard
  condition can be true (checked against the slices), so no dispatch loops.
- Not yet done: a manual browser click-through (browse, site page, map).

### 25. Part 4: sharp 0.35, pinned base images, cross-platform DB tests (Dec 2025)
- `sharp` 0.34.5 -> 0.35.6 (libvips 8.17 -> 8.18, now ESM-capable; breaking
  changes are AVIF tuning, `jp2k` rename, removed install script, none used
  here). Checked by rendering all 36 pictures x webp/jpeg/png x 7 resize
  variants (756 outputs) with old and new: 700 byte-identical, the other 56
  (all PNG) decode to identical pixels. Pictures tests 28/28; live webp, jpeg
  and png answered through nginx.
- Base images pinned: server `node:23` (EOL) and pictures/react `node:bookworm`
  -> `node:26-bookworm` (26 is LTS now; all three containers run 26.14);
  nginx `1.28-bookworm` (stable line, was mainline 1.29); mysql `8.4` (LTS,
  was `latest` = 26.10 Innovation).
- MySQL 8.4 was proved on a scratch container with an empty volume built only
  from `mysql/ddl`, `dml` and `procedures`: `test:db` 661/661 (121 snapshots).
  This also proves the repo scripts rebuild the database the snapshots were
  recorded against.
- Live DB moved to 8.4.13 on this Mac (Dec 2025): dumped both schemas to
  `~/falcon-backup/falcon-before-8.4.sql` (outside the repo), removed the
  mysql/server/react/nginx containers and the `falcon-ng_falcon-mysqldb-data`
  volume, rebuilt and re-seeded from the repo. Login, site API and `test:db`
  (661/661) pass against it. A data volume made by the 26.x image cannot be
  opened by 8.4, so any other machine (e.g. Windows) must do the same:
  stop/rm nginx, react, server, mysql; `podman volume rm
  falcon-ng_falcon-mysqldb-data`; `podman-compose up -d --build mysqldb
  server react nginx`. Only login bookkeeping and `PUT /site` edits are lost.
- `npm run test:db` and `snapshots:update` now use `server/src/scripts/db-tests.mjs`
  instead of `VAR=1 node ...`, so they run on Windows. `FALCON_DB_PORT` /
  `FALCON_DB_HOST` still point them at another MySQL.
- `npm audit` in pictures/src reports 3 dev-only findings (nodemon/minimatch,
  picomatch); not touched.
- Host Node 25 is still outside vitest 5 / jsdom 31 engines; use 24 or 26.

## Next up
1. [x] JWT verification middleware (done, writes only; see Done #5).
   Frontend now sends the token (Done #6). Remaining: tighten CORS before
   public deployment; add `requireAuth` to any specific reads the owner
   wants restricted.
2. [x] Pictures defects fixed (Done #8). Remaining pictures items: add
   Cache-Control (or rely on CloudFront), pin the Dockerfile base image
   and use `npm ci` once lockfiles are committed, caption fetch stub in
   the frontend.
3. [x] Test foundation done (Done #12). Still missing: SQL-level tests
   (see Known gaps / item 7 below).
4. [x] Remove `moment` (deprecated): replaced by `dayjs` (Done #19).
5. [ ] Modernize/update remaining deps. Part 1 done (Done #20). Plan,
   one commit each with a rebuild and live check:
   - Part 2 done (Done #21): server on Express 5.
   - Part 3 (Done #22, #23): toolchain installed and committed; this Mac is
     caught up (step 0), the Vite plugin is swapped (a), the dev server is
     live-checked (b), lint fixed (c, Done #24). RESUME HERE: click through
     the app in a browser once (browse, a site page, the map), which nothing
     automated does; then part 4.
     (On any other machine whose stack predates Done #20-#23: run `npm ci` in
     `server/src` and `react`, rebuild the images, and recreate both
     node_modules volumes, steering "dependencies in containers". Until then
     the Express 5 routes 404 and the frontend cannot compile. Check
     `secrets/auth.env` has `JWT_SECRET`.)
   - Part 4 done (Done #25), including the live MySQL move to 8.4.
   - Pending decision: TypeScript 7 (native compiler), not scheduled.
6. [ ] Revisit `kubernetes/` - delete or refresh.
7. [ ] Plan Postgres migration (see steering: future goals). The snapshot
   safety net for GET endpoints is DONE (Done #18); still to add before
   rewriting SQL: real-DB tests for the write paths (see Known gaps).
   The parameter bugs are fixed (Done #13); the browse-table header/filter
   issues are fixed (Done #14), so snapshots will not bake them in; see
   Known gaps for the remaining response-shape issues. Decide
   schema mapping, port procedures to TS model layer where sensible,
   rewrite models as async/await.
8. [ ] AWS demo/sandbox hosting plan (see steering: future goals).
   Containerized services already align; needs IaC choice (CDK vs
   Terraform), S3+CloudFront for SPA, and seed-on-init DB bootstrap.
9. [x] Numeric query parameter validation done (Done #17).

## Known gaps / decisions pending
- `react/src/pages/HomePage.tsx` unused (index route is BrowsePage)?
- Root `package.json` is just a helper for ncu (`npm-check-updates`) -
  consider removing. (The stray `node-check-updates` in react is gone.)
- Login form placeholders still show demo creds (`test@test.com` / `demo123$`).
- `server/src/controllers/site.ts` `updateSite` calls `Site.get` instead of
  `Site.update` — looks like a copy-paste bug, not yet fixed.
- `saveEditSite` in site.effects.ts is a stub (no actual API call yet). When
  `PUT /site/:siteId` is implemented, validate its request body too (name,
  coordinates, ids): nothing validates the body today.
- KPI column names: six perf procs (`getBscsPerf`, `getL4MarketsPerf`,
  `getL5MarketsPerf`, `getMscsPerf`, `getOrgClustersPerf`,
  `getRegionsPerf`) return `successulCalls` (typo) and some use
  `primaryBlocks`; the UI reads `successfulCalls` and `equipmentBlocks`
  (the sites proc has them right). All values are NULL today so nothing
  visibly breaks; it will when real KPI data is loaded.
- Snapshot suite blind spots: login bookkeeping (`UserLogin` select and
  updates) and `PUT /site` (`Site.update`, itself unimplemented/broken) have
  no real-DB tests, and the pictures service is not covered. Add auth model
  tests (failure then success restores the counters) before the Postgres move.
- Unused code, decide keep or delete: `/geo/tile/*` and `/geo/json/*`
  endpoints and the `tile` store actions (the map uses `/geo/bounds/*`),
  the `getSiteInfo` procedure, the plain `/mscs` and `/bscs` endpoints.
- Frontend model types are only partly checked against the API: Site was
  wrong (fixed); `Bts`, `Sector`, `Carrier`, `Nearest` and others were not
  compared with the snapshots field by field.
