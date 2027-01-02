# 0001. Backend feature-based structure

- Status: Proposed
- Date: 2026-10-30
- Deciders: repository owner

## Context

The backend already groups business code by feature (`src/modules/*`, 40 modules). Shared code is spread over three buckets (`lib`, `services`, `middleware`) that mix pure helpers with infrastructure clients and third-party providers. Startup code is split between `server.ts` and `app.ts`. The owner wants a `modules` folder, per-feature types, a `bootstrap` folder, and room for Redis and Typesense, with Fastify and TypeScript 7 later.

Decisions already taken: Postgres and Prisma only (no MongoDB), per-feature `<feature>.types.ts`, no code moves in step 2.

## Observed facts

- Stack: Express 5, TypeScript ~6.0.3, ESM with NodeNext, Prisma 7.10 with `@prisma/adapter-pg`, Zod 4, pino, vitest 5, Node 22 or newer.
- Layers: route, then `schema.parse`, then service, then Prisma. Only `auth` and `settings` also have `*.controller.ts`.
- 40 modules, 122 files. Most have routes, schema and service files. Some have none of the routes (`branch-stock`, `inventory`, `pricing`, `geo`, `referrals`).
- Startup: `src/server.ts` (listen, scheduler, graceful shutdown). `src/app.ts` `createApp()` (helmet, cors, compression, 1 MB JSON, pino-http, static `/uploads`, rate limit, routes, error handlers). `api/index.ts` reuses `createApp()` for Vercel. `src/routes.ts` mounts public, `/vendor` (`vendorOnly`) and `/admin` (`adminOnly`) routers.
- Shared code: `src/lib` (16 files: prisma, db-pool, logger, errors, http, jwt, password, money, pagination, slug and others), `src/middleware` (auth, error-handler, rate-limit), `src/config/env.ts`.
- Integrations: `services/notify/*` (Nodemailer; WhatsApp meta, twilio, log), `services/storage.ts` (local, cloudinary, vercel-blob, s3), `modules/documents/pdf.ts` (pdfkit), `modules/reports` (exceljs).
- Types: no module has a `types.ts`. About 137 inline `z.infer` or `export type` matches. Global files: `src/types/express.d.ts` and `services/notify/types.ts`.
- Database: `lib/prisma.ts` and `lib/db-pool.ts` (retrying pool, deadlines). No hand-written raw SQL.
- No MongoDB, Redis, Typesense or Fastify code. `.env.example` already lists `UPSTASH_*` keys.
- Docker: only root `docker-compose.yml` (Postgres 17, Mailpit). No Dockerfile.
- CI: no `.github/workflows`. Deploy uses three `vercel.json` files.
- Tests: backend 5 unit and 4 integration files, mobile 3 files, frontend none.
- Clients share no code with the backend. API types are hand copied in `frontend/lib/types.ts`, `frontend/lib/marketplace-types.ts` and `mobile/src/lib/types.ts`. `Role` differs between frontend and mobile.
- `pg` is a devDependency but `lib/db-pool.ts` imports it at runtime.
- `lib/` is documented as pure helpers but also holds Prisma and the logger.
- The `branches` module uses `branch.*` file names.

## Proposal

Rule of thumb: `modules/` is business features. `shared/` is code every feature uses, with no outside I/O. `infra/` is database, cache and search clients. `integrations/` is third-party providers behind small interfaces. `bootstrap/` is what runs once at startup, in a fixed order.

```
backend/src/
  server.ts                 process entry, calls bootstrap only
  app.ts                    createApp() for tests and Vercel
  routes.ts                 registers module routers
  config/env.ts             Zod-validated env
  bootstrap/
    index.ts                init order and shutdown registry
    logger.ts               pino and pino-http
    security.ts             helmet, cors, trust proxy
    http.ts                 compression, body parsers, static uploads, rate limit
    database.ts             connect and disconnect Postgres
    cache.ts                connect and disconnect Redis
    search.ts               Typesense health check and collection setup
    scheduler.ts            cron scheduler
    shutdown.ts             signals, flush notifications, close connections
  infra/
    db/        prisma.ts, db-pool.ts
    cache/     redis.client.ts, cache.service.ts, cache-keys.ts
    search/    typesense.client.ts, search.port.ts, collections.ts
  integrations/
    email/     email.client.ts
    whatsapp/  whatsapp.port.ts, meta.provider.ts, twilio.provider.ts, log.provider.ts
    storage/   storage.port.ts, local.driver.ts, cloudinary.driver.ts, vercel-blob.driver.ts, s3.driver.ts
    maps/      ors.client.ts
    pdf/       pdfkit helpers
    notify/    index.ts, templates.ts
  shared/
    errors/    app-error.ts
    http/      envelope.ts, params.ts, require-user.ts, cache-headers.ts
    middleware/ auth.ts, error-handler.ts, rate-limit.ts, validate.ts
    types/     express.d.ts, common.types.ts
    utils/     money.ts, pagination.ts, slug.ts, phone.ts, crypto.ts, jwt.ts, password.ts, day-range.ts
  modules/<feature>/
    <feature>.routes.ts     thin handlers
    <feature>.schema.ts     Zod schemas and input types
    <feature>.service.ts    business rules and transactions
    <feature>.types.ts      response and domain types for this feature
    optional: <feature>.presenter.ts, <feature>.<topic>.service.ts
  generated/prisma/         unchanged, gitignored
```

New feature example, search with Typesense: `modules/search/` with `search.routes.ts`, `search.schema.ts`, `search.service.ts`, `search.types.ts`. The service depends on `infra/search/search.port.ts`. Product writes call `inBackground(indexProduct)` after commit.

Docker is dev infrastructure, not app code. It stays at the repo root (`docker-compose.yml`, with Redis and Typesense added later, and an optional `backend/Dockerfile`).

Redis uses, by value: rate limit store, catalog and home cache, cron single-run lock, refresh token dedupe, later a job queue. On Vercel use the Upstash REST client (matches the existing keys). A long-lived `ioredis` socket does not suit serverless.

## Migration order

Each step is one mechanical commit with no logic change. Use `git mv`. Keep relative imports at first. End each step with typecheck, lint and unit tests (and integration tests where the database is reachable).

1. Add `.github/workflows` CI (typecheck, lint, tests per app).
2. Move pure helpers from `lib/` and `middleware/` into `shared/`.
3. Move `services/storage.ts`, `services/notify/*` and `modules/documents/pdf.ts` into `integrations/`, one file per provider behind a port.
4. Move `lib/prisma.ts` and `lib/db-pool.ts` into `infra/db/`.
5. Extract `bootstrap/` from `server.ts` and `app.ts`. Check shutdown and the Vercel entry.
6. Add `<feature>.types.ts` module by module, starting with `orders` and `products`.
7. Split service files that mix concerns. Fix naming such as `branches`.
8. Update `ARCHITECTURE.md`, `PROJECT-CONTEXT.md` and the write allowlist for each step, with owner approval.

## Roadmap after the migration (one ADR each)

| Phase | Work | Notes |
|---|---|---|
| R1 | TypeScript 7 | **All apps done 2027-01-02, see [ADR 0018](0018-typescript-7-oxlint.md).** Before that: **Backend done** (step 9): `typescript7` (npm alias for `typescript@7.0.2`) runs `typecheck` and `build` through `node node_modules/typescript7/bin/tsc`. `typescript` stays at 6.0.3 because typescript-eslint 8.72.1 requires `<6.1.0` and TS 7.0 has no JS API (`main: null`). Typecheck went from about 7.8 s to 1.3 s with zero code changes. Frontend (TS 5) and mobile (TS 6, Expo) are not changed. Original note: 7.0 is GA with the native compiler. Its programmatic API is expected in 7.1, so typescript-eslint cannot use 7.0 yet. Use TS 7 for typecheck and build, keep TS 6 for lint tooling until 7.1. 6.0 deprecations become errors. Check package names and `.d.ts` emit status in the official announcement first. |
| R2 | Redis | `infra/cache`, `bootstrap/cache.ts`, Redis in `docker-compose` for dev, Upstash in production. |
| R3 | Typesense | `infra/search`, `modules/search`, index sync after commit, reindex script. |
| R4 | Fastify 5 | Needs its own ADR. Incremental path: `@fastify/express` bridge, then port module by module with a Zod type provider. Node 20 or newer. Do it last. |

## Suggestions (not facts)

- Add CI first, since none exists.
- Generate client API types from one contract (OpenAPI from Zod, or a shared package) to end the three copies and the `Role` mismatch.
- Move `pg` to `dependencies`.
- Add frontend tests and an envelope contract test.
- Run the daily job through Vercel cron plus a Redis lock only, instead of also keeping an in-process scheduler.

## Progress

| Step | Status |
|---|---|
| 1. CI workflow | Done (PR #1) |
| 2. Move pure helpers and middleware into `shared/` | Done on `codex/step-4-shared-folder`. 15 files moved: `shared/errors/app-error.ts`, `shared/http/http.ts`, `shared/utils/*`, `shared/middleware/*`, `shared/types/express.d.ts`. Only import paths changed. |
| 3. Move `services/*` and `pdf.ts` into `integrations/`, one file per provider | Done on `codex/step-5-integrations`: move commit, then storage (local, cloudinary, vercel-blob, s3) and WhatsApp (meta, twilio, log) split into one file per provider. Code copied verbatim. `WhatsAppProvider` stays in `notify/types.ts` for now. |
| 4. Move `lib/prisma.ts`, `lib/db-pool.ts`, `lib/logger.ts` into `infra/` | Done on `codex/step-6-infra`: `infra/db/prisma.ts`, `infra/db/db-pool.ts`, `infra/logging/logger.ts`. Only import paths changed. |
| 5. Extract `bootstrap/` from `server.ts` and `app.ts` | Done on `codex/step-7-docs-and-bootstrap`: `bootstrap/security.ts`, `http.ts`, `shutdown.ts`, `index.ts`. Middleware order unchanged. Server boot, health check, 404 and SIGTERM exit verified by hand. |
| 6. Per-feature `<feature>.types.ts` | Started on `codex/step-8-feature-types`: `orders/orders.types.ts` (`Actor`, `TransitionOptions`, `OrderWithItems`, `OrderScope`, `Checkout`). Rule: Zod-inferred input types stay in `*.schema.ts` (single source of truth, AGENTS rule 3); other domain types go to `<feature>.types.ts`. `products` was checked and left as is: its only types (`CardRow`, `ProductCard`) derive from the presenter's select and would create a circular import. Other modules follow one by one. |
| 6b. Remaining modules and `lib/` | Done on `codex/step-10-feature-types-and-lib`: 19 more `<module>.types.ts` files (plain structural types only; types built with `typeof`, `ReturnType`, `Awaited` or `z.infer` stay beside their code). `lib/numbering.ts` moved to `modules/documents/numbering.ts`, `lib/referral-code.ts` to `modules/referrals/referral-code.ts`; `src/lib/` is gone. |
| 7 to 8 | Not started (step 7 docs: `ARCHITECTURE.md`, `CLAUDE.md`, `PLAN.md`, `TESTING.md` updated) |

Still in `lib/`: `numbering.ts` and `referral-code.ts` (they use Prisma, so they belong to the orders and referrals modules; to be moved with the per-feature step).
Old paths are still mentioned in `CLAUDE.md`, `docs/PLAN.md` and `docs/TESTING.md`. They are outside the agent write allowlist, so the owner must approve updating them.
`docs/ARCHITECTURE.md` section 2 still shows the old layout. It is outside the agent write allowlist, so the owner must approve updating it.

## Consequences

- Good: each folder has one reason to change. Providers and databases can be swapped behind ports. Startup order is in one place.
- Bad or risky: large import churn across 122 files. Mitigated by one mechanical move per commit.
- Follow-up: owner approval of this ADR, then widen the write allowlist for each step.

## Alternatives considered

- One global `types.ts`: rejected, it grows without bound and mixes features.
- Path aliases now: deferred, they make move diffs harder to review.
- Keep `lib/` and `services/`: rejected, they hide the difference between pure helpers and infrastructure.
