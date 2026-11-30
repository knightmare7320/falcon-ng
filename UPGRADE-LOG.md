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

## Next up
1. [ ] Add JWT verification middleware on server API routes (currently all
   API endpoints are unauthenticated; CORS is still `*` too).
2. [ ] Audit `pictures/` service (no package.json found, needs inspection).
3. [ ] Test foundation: React Testing Library (jest is already a dep),
   API tests for server.
4. [ ] Remove `moment` (deprecated) in favor of `date-fns` or `dayjs`.
5. [ ] Modernize/update remaining deps (react build deps, etc.).
6. [ ] Revisit `kubernetes/` - delete or refresh.

## Known gaps / decisions pending
- `react/src/pages/HomePage.tsx` unused (index route is BrowsePage)?
- `node-check-updates` and `npm-check-updates` stray deps in package.jsons.
- Root `package.json` is just a helper for ncu - consider removing.
- Login form placeholders still show demo creds (`test@test.com` / `demo123$`).
- `server/src/controllers/site.ts` `updateSite` calls `Site.get` instead of
  `Site.update` — looks like a copy-paste bug, not yet fixed.
- `saveEditSite` in site.effects.ts is a stub (no actual API call yet).
