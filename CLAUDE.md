# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

The include above carries the project rules (money as paise, backend layering, pricing, order
status, design). They are binding — this file adds the mechanics and the cross-file wiring that
are not obvious from any single file.

**Before every task, run `git pull --ff-only` first** (guardrail 10 in AGENTS.md). The remote
moves on its own: Dependabot merges and other sessions push to `main`. If the pull fails or is
blocked by local changes, stop and ask; do not reset, stash or rebase to get past it.

## Orientation

Four apps, one backend, one Postgres:

```
web/ (Next 16, pnpm, customer store) ──┐
mobile/ (Expo, Yarn) ──┤
                       ├─► backend/ (Express 5 + Prisma, pnpm) ─► Postgres (Neon)
frontend/ (Next 16, pnpm, admin BFF) ──┘                       ├─► SMTP (Mailpit in dev)
                                                               └─► WhatsApp (meta | twilio | log)
```

`docs/` is authoritative and kept in sync with the code. Read [docs/PLAN.md](docs/PLAN.md) first
(living task list, tick as you go), then [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) §3–5 for
layers, modules and both client architectures. `docs/API.md` and `docs/DATABASE.md` must be
updated alongside endpoint and schema changes.

## Commands

`backend/` and `frontend/` use **pnpm**; `mobile/` uses **Yarn**. Each has its own lockfile — never
cross them. Add native mobile deps with `npx expo install`, not `yarn add`.

```bash
# backend (cd backend)
pnpm install                           # postinstall runs `prisma generate`
pnpm db:generate                       # rerun after every schema change (see gotchas)
pnpm dev                               # :4000, tsx watch, loads .env
pnpm db:migrate / db:seed / db:studio
pnpm db:sync-photos [--apply]         # copy catalog.json photos to an already seeded DB (dry run by default)
pnpm search:backfill / search:reindex  # (re)build the Typesense index from Postgres
pnpm test                              # all vitest
pnpm test:unit                         # unit only — no database needed
pnpm test:int                          # integration — needs TEST_DATABASE_URL
pnpm test:coverage                     # all tests + coverage in backend/coverage (needs TEST_DATABASE_URL)
pnpm test tests/unit/pricing.test.ts   # one file
pnpm test -t "caps percentage coupons" # one case by name (substring match)
pnpm typecheck && pnpm lint

# frontend (cd frontend)
pnpm dev                               # :3000
pnpm typecheck                         # runs `next typegen` first — do not use bare tsc
pnpm build && pnpm lint

# mobile (cd mobile) — needs a dev build, not Expo Go (native speech module)
npx expo run:android                   # first run / after native dep changes
yarn start                             # press a for Android
yarn test                              # jest-expo; tests live in mobile/tests/, never src/app/
yarn test tests/voice-query.test.ts    # one file
yarn typecheck && yarn lint

# web (cd web) — customer store; design and parity table in docs/WEB.md
pnpm dev                               # :3001, needs the backend on :4000
pnpm test                              # vitest unit
pnpm test:e2e                          # Playwright: seeds a local web_e2e schema, boots API :4100 + web :3100
pnpm exec playwright test --project=flows -g "forgot password"   # one flow
E2E_SKIP_BUILD=1 pnpm test:e2e         # reuse the last `next build`
E2E_LAYOUT=quick pnpm test:e2e         # layout checks at 375 and 1920 px only, the sizes CI checks on a push
pnpm typecheck && pnpm lint            # TypeScript 7 + Oxlint

# repo root — end-to-end smoke against a running, seeded API (dev DB only, creates real rows)
node --env-file=backend/.env tests/smoke/run.mjs
```

Integration tests: `TEST_DATABASE_URL` **must** include `?schema=<name>`;
`backend/tests/setup/global-setup.ts` refuses to run without it, then applies migrations and
truncates that schema. `docker compose up -d` gives you Postgres on :5432 plus Mailpit (SMTP :1025,
inbox http://localhost:8025). Integration files share one database, so `fileParallelism` is off —
they run sequentially.

CI (`.github/workflows/ci.yml`, Node 24) runs backend `typecheck → lint → test:unit` in one job and
`test:int` in two shards, each against its own Postgres 17 service with `?schema=ci`, plus frontend typecheck and lint. Match that
before calling a backend change done. Jobs run in parallel and only for apps whose folder changed
(the `changes` job, dorny/paths-filter). A backend change also reruns the web jobs, and editing
`ci.yml` reruns everything. Web e2e is two shards of `flows` and one job per `layout-<size>` project, named in the
`changes` job: a project added to `web/playwright.config.ts` must be added there too. `CI result` is the single check to require on `main`.
A push or PR that only changes `docs/`, Markdown files or agent settings (`.claude/`, `.codex/`,
`.cursor/`) starts no CI run at all (`paths-ignore` on the triggers).
Production deploys run from Actions, not from Vercel's Git integration: after `CI result` passes
on a push to `main`, `deploy-<app>` jobs (`.github/workflows/vercel-deploy.yml`) build each app
whose own folder changed with the Vercel CLI, stage it (`--prebuilt --prod --skip-domain`),
`promote` it, smoke-test the live domain and roll back on failure. Pull requests never run these
jobs, so PR code never sees `VERCEL_TOKEN`; Vercel still makes the previews
(`git.deploymentEnabled` is off for `main` and `staging`). They need the `VERCEL_TOKEN` secret and
the `VERCEL_ORG_ID` / `VERCEL_PROJECT_ID_*` repository variables; without the token they skip with
a notice. `ignoreCommand` in each `vercel.json` still skips preview builds of unchanged folders; a
redeploy of the same commit builds again only for such Git builds. Production deployments are prebuilt, so `vercel redeploy` reuses
the old output **and its old environment variables** (seen 2027-01-01): apply a variable change with a CI run, as below.
Our own work does not use pull requests: test and merge locally into `staging`, then push `staging` once (docs/TESTING.md §2a).
`staging` runs the same CI and deploys the API, portal and web store to the `staging` custom environment of their Vercel projects
(`staging-api.`, `staging-admin.`, `staging.groloindia.com`) with the Neon branch `launch-test`. The owner then runs
"Release to production" (`release.yml`): it refuses untested code, merges `staging` into `main` and starts CI on `main`.
The `migrate` job applies new Prisma migrations before any deploy, with `MIGRATE_DATABASE_URL` from the GitHub environment
`staging` or `production`; each accepts only its own branch. So never run a migration on Neon by hand, and keep migrations
additive: the old API keeps running on the new schema until the deploy finishes, and after a rollback.
To redeploy without a code change, run CI by hand on `main` (Actions -> CI -> Run workflow, or
`gh workflow run CI --ref main`): every test job runs, then every app deploys. Add `-f app=backend` (or
`frontend`, `mobile`, `web`) to test and deploy one app, and `-f layout=full` for all six screen sizes. Deploy jobs start
with `!cancelled()` because `CI result` depends on test jobs that skip when their app is unchanged.

## Backend source layout

`backend/src/` is split by what a file depends on, not by feature:

| Dir | Holds |
|---|---|
| `bootstrap/` | Express app assembly: security headers, HTTP setup, graceful shutdown |
| `config/env.ts` | The Zod-validated `env` — the only place that reads `process.env` |
| `infra/` | Postgres pool + Prisma client, cache (Upstash or in-memory), pino logger |
| `integrations/` | Outbound services: notify, email, WhatsApp, storage, search, AI, PDF |
| `shared/` | `http/`, `errors/`, `middleware/`, `utils/` (money, jwt, pagination, slug…) |
| `modules/<name>/` | Feature modules: routes → schema → service |

Optional external services follow one pattern: a `*.port.ts` interface, one `*.driver.ts` per
backend, and a selector that picks the driver from `env`. Storage (`STORAGE_DRIVER`
local/cloudinary/vercel-blob/s3) and WhatsApp (`WHATSAPP_PROVIDER` meta/twilio/log) are chosen
explicitly. Cache and search turn on only when their keys are set (Upstash, Typesense), always
fall back (in-memory KV, Postgres search), and wrap calls in `tryCache()` / `trySearchIndex()`:
those never throw, and a 10 s circuit breaker stops an outage costing a timeout per request.
Under test, both always use the in-process/fallback path even if `.env` has real keys. Scheduled
jobs live in `modules/cron/` and are triggered over HTTP at `/api/v1/cron` (guarded by
`CRON_SECRET`).

## How a request flows

```
route (auth middleware) → handler: schema.parse() → service → prisma
                                                       └─► inBackground(notify…) after commit
```

- **Envelope, everywhere.** Success is `{ data, meta? }` via `ok(data, meta)` from `shared/http/http.ts`;
  failure is `{ error: { code, message, details? } }`. Both clients decode exactly this shape
  (`Envelope<T>` in `frontend/lib/server/api.ts` and `mobile/src/lib/api.ts`). Changing it breaks
  three codebases at once.
- **Never map errors in a handler.** Services throw `AppError` (`shared/errors/app-error.ts`, code →
  HTTP status table). `shared/middleware/error-handler.ts` additionally normalizes `ZodError` → 422 with per-path
  details, Prisma P2002/P2025/P2003 → 409/404/409, Multer and malformed JSON → 400. So letting
  `schema.parse()` throw straight out of a handler is the intended style.
- **Auth guards** come from `shared/middleware/auth.ts`: `authenticate` (401 without a token),
  `optionalAuth` (guests pass through — used by guest-browsable catalog routes), and the
  `adminOnly` / `superAdminOnly` / `vendorOnly` arrays (each also rejects revoked sessions).
  Vendor write routes add `tradingForWrites` from `modules/vendors/vendor-guard.ts`. Handlers get
  the principal via `requireUser(req)` / `requireVendorId(req)` from `shared/http/http.ts`, never
  `req.auth` directly.
- **Adding a module:** create `*.routes.ts` / `*.schema.ts` / `*.service.ts` under
  `src/modules/<name>/`, export `xRouter` and, if it has admin endpoints, a separate `adminXRouter`
  from the same routes file, then register both in `src/routes.ts`. Everything mounted on the
  `admin` router there inherits `/api/v1/admin` and must apply `adminOnly`. A route not registered
  in `routes.ts` is invisible — there is no file-based routing.
- **Background work:** `inBackground()` in `integrations/notify/index.ts` runs side effects off the
  response path and swallows (logs) errors. Tests must `await flushNotifications()` before
  asserting on `NotificationLog`; `bootstrap/shutdown.ts` awaits it on shutdown.
- **Order status:** the allowed transitions are the table in `modules/orders/order-status.ts`
  (`canTransitionFor`, per fulfilment type). `modules/orders/order-transitions.ts` applies one along
  with its side effects: stock, coins, membership returns, COD risk, then notification.
- **Pricing order of operations** is fixed: items → coupon → coins → delivery fee → payable, with
  coins capped by `coinMaxRedeemPercent` and 1 coin = 100 paise (`PAISE_PER_COIN`). Clients render
  the server's `PriceSummary`; the smoke test asserts quote-equals-order-payable.

## Portal (frontend/) specifics

- **One app, two areas.** Admins use `/` (`app/(dashboard)/`), shop owners and staff use `/vendor`
  (`app/vendor/(portal)/`). `/vendor/signup` and the rider page `/r/<token>` are public.
- **`proxy.ts` at the app root, not `middleware.ts`** — Next 16 renamed it. It guards every page,
  sends each role back to its own area (`pathAllowed` in `lib/auth/session-cookies.ts`) and rotates
  the access token *before* rendering, forwarding new cookies to both the browser and the current
  render.
- Tokens live only in httpOnly cookies (`haat_at` / `haat_rt` / `haat_admin`, contract in
  `lib/auth/session-cookies.ts`) and never reach client JS. Concurrent prefetches share one
  rotation per refresh token via a 15 s dedupe map.
- `lib/server/api.ts` is the only module that talks to the backend (`server-only`); a 401 or a
  missing token `redirect("/session-expired")`. Server Actions re-authorize themselves with
  `requireAdmin()` / `requireVendor()` / `requireSuperAdmin()` from `lib/server/session.ts` — they
  do not trust the page that rendered them —
  and wrap work in `runAction()`, which converts `ApiError` into `{ ok: false, message, fieldErrors }`
  for forms while letting `redirect()`/`notFound()` propagate.
- Shared views take Server Actions as props (`OrderView`, `TicketView`, `PayoutPage`), so admin
  and vendor pages reuse one component and differ only in which endpoints their actions call.
  Marketplace shapes live in `lib/marketplace-types.ts`; badge colours in `lib/status-tones.ts`
  (not in a `"use client"` file, or server pages cannot read them).
- Files (PDF, `.xlsx`) go through `app/download/route.ts` and `app/vendor/download/route.ts`, which
  only forward allow-listed backend paths with the session token.
- Path alias is `@/*` → project root. `cacheComponents: true`, so request-time data must sit behind
  `<Suspense>`. Server Action bodies are capped at 6 MB for image uploads.

## Web store (web/) specifics

- Tokens are httpOnly cookies (`haat_web_at`/`haat_web_rt`) written by Server Actions; client
  components call the same-origin `/api/*` pass-through, never the backend. A new shopper endpoint
  must be added to `lib/server/forward-rules.ts` (allow-list) or it 404s.
- Guest actions go through `useRequireAuth().guard(action, intent)`; the intent survives login in
  `?intent=` and `PendingIntent` completes it.
- `cacheComponents` is on: anything reading cookies **or the clock** must be behind `<Suspense>`,
  and `Date.now()` after `await connection()` (see `lib/server/session.ts`), or Next errors at runtime.
- Next keeps the previous page mounted but hidden (React `<Activity>`). In Playwright use role
  queries or `field()` from `tests/e2e/support/helpers.ts`, not bare `getByLabel`.
- Pure helpers in `lib/` are copies from `mobile/src/lib`; fix both when one changes.

## Mobile specifics

- Tokens live in the Zustand store (`src/lib/auth-store.ts`, backed by SecureStore).
  `src/lib/api.ts` refreshes on 401 and retries once, with single-flight `refreshOnce()` so parallel
  React Query calls don't race the same refresh token.
- Routes in `src/app/` (Expo Router); hooks, components and lib stay outside it under `src/`.
  Server state goes through the React Query hooks in `src/hooks/`; guest-protected actions through
  `useRequireAuth().guard(...)`.
- `EXPO_PUBLIC_API_URL` must be your machine's LAN IP for a physical device. With scrcpy, use
  `adb reverse tcp:8081 tcp:8081 && adb reverse tcp:4000 tcp:4000` then
  `npx expo start --localhost -c`.
- **Voice search needs a native build.** `expo-speech-recognition` is not in Expo Go. Permission
  flow, on-device model checks and transcript cleanup live in `src/hooks/use-voice-search.ts` and
  the pure `src/lib/voice-query.ts`; `src/components/search/voice-search-modal.tsx` renders it.
  Jest tests put the native module behind `tests/mocks/speech.ts` — note RNTL v14's `renderHook`
  and `act` are both **async**, so every call must be awaited or renders interleave across tests.

## Gotchas

- **Agent hooks enforce AGENTS.md's guardrails.** `.cursor/hooks.json` runs `shell-guard.sh` and
  `write-guard.sh` against `.cursor/hooks/policy.json`: writes outside `write.allow` or into any
  `.env*` (except `.env.example`) are refused, as are `rm`, `mv`, `sudo`, `git reset --hard`,
  `git clean` and force pushes. If one blocks you, ask — don't route around it.
- **`backend/src/generated/` is gitignored.** Prisma 7 emits the client there
  (`provider = "prisma-client"`, ESM). `pnpm install` generates it via postinstall, but a schema
  change leaves it stale until `pnpm db:generate`.
  Import models from `src/generated/prisma/client.js` and enums from
  `src/generated/prisma/enums.js` — **not** `@prisma/client`.
- **Backend is ESM with `moduleResolution: NodeNext`: every relative import needs a `.js`
  extension**, even from `.ts` files (`./cart.service.js`). Omitting it fails at runtime.
  `verbatimModuleSyntax` is on, so type-only imports need `import type`.
- **TypeScript 7 and Oxlint everywhere, no ESLint** (ADR 0018); rules are in each app's `.oxlintrc.json`. In `mobile/`, `typescript` is
  still 6 because Expo pins it, and `yarn typecheck` runs the `typescript7` alias: do not use bare `npx tsc` there.
- **`no-console` is a lint error in backend src** (allowed in `prisma/seed.ts` and `tests/`).
  Use the pino `logger` from `infra/logging/logger.ts`.
- `no-explicit-any` is an error in backend; the repo-wide rule is no `any` anywhere.
- Neon connections occasionally stall on some networks; `infra/db/db-pool.ts` and `infra/db/prisma.ts` retry
  and set deadlines. Rerun a failed suite once before debugging it (see docs/TESTING.md §3a).
- Next 16 APIs may postdate your training data — read `frontend/node_modules/next/dist/docs/`
  before using an unfamiliar one.
