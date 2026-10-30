# 0003. Move the backend from Express 5 to Fastify 5

- Status: Deferred (owner decision 2026-10-30: stay on Express 5 for now; revisit when type-safe routes or Fastify features are needed)
- Date: 2026-10-30
- Deciders: repository owner

## Context

The owner wants the whole backend on Fastify. The folder structure (ADR 0001) is done, so the framework can now change without mixing in file moves.

## Observed facts

- 32 `*.routes.ts` files with about 215 handlers.
- Only 43 files import `express`. They are routes, two controllers (`auth`, `settings`), `vendors/vendor-guard.ts`, `geo/geo.ts`, `shared/middleware/*`, `shared/http/http.ts` and `bootstrap/*`. **Services do not touch `req` or `res`**, so business code does not change.
- Handler surface in use: `res.json` (158), `req.params` (99), `req.body` (76), `res.status` (55), `req.query` (54), `req.auth` (13), `res.setHeader` (6), `req.get` and `req.header` (5), `req.file` (3), `res.end` (2).
- Express-only libraries: `helmet`, `cors`, `compression`, `pino-http`, `express-rate-limit`, `multer` (uploads), `express.static` (uploads).
- Express 5 already forwards async errors, so handlers just `throw AppError`. Errors map to one envelope in `shared/middleware/error-handler.ts` (Zod 422, Prisma P2002/P2025/P2003, Multer and bad JSON 400).
- Tests call `createApp()` and use supertest. 44 integration tests plus `tests/smoke/run.mjs` act as the API contract.
- Deployment: Vercel (`backend/api/index.ts` exports `createApp()`), plus a long-running mode (`bootstrap/startServer`).
- Current npm versions (checked 2026-10-30): `fastify` 5.12.7, `@fastify/express` 4.0.9, `@fastify/helmet` 13.2.0, `@fastify/cors` 11.3.1, `@fastify/compress` 9.3.0, `@fastify/rate-limit` 11.2.1, `@fastify/multipart` 10.1.6, `@fastify/static` 10.1.8, `fastify-type-provider-zod` 7.0.0 (needs Zod >= 4.1.5; we use Zod 4).

## Decision

Migrate in small steps while the API keeps working, using `@fastify/express` as a temporary bridge, then remove it.

Target stack: Fastify 5, Zod through `fastify-type-provider-zod`, the `@fastify/*` plugins above, Fastify's built-in pino logger. Same response envelope, status codes and error codes. Services, schemas, Prisma and integrations are not touched.

## Plan

| Phase | Work | Done when |
|---|---|---|
| F0 | Add dependencies. `bootstrap` builds a Fastify instance and mounts the existing Express app through `@fastify/express`. `server.ts` and the Vercel entry start Fastify. | All 99 tests and the smoke test pass unchanged |
| F1 | Native plugins in `bootstrap/`: helmet, cors, compress, rate-limit, static uploads, multipart, logger. One error handler and one 404 handler that produce the same envelope. `req.auth` through `decorateRequest`, `authenticate`, `optionalAuth`, `adminOnly`, `vendorOnly` as `preHandler` hooks. | Same tests pass; Express middleware list is empty except the bridge |
| F2 | Port modules one PR each: routes become Fastify plugins with Zod schemas on `params`, `querystring`, `body`. Order: health, settings, categories, brands, banners, home, products, auth, users, addresses, wishlist, cart, coupons, coins, orders, vendors and branches, listings and stock, subscriptions, tickets, chat, payouts, reports, documents (streams), uploads (multipart) last. | Per PR: that module's integration tests pass and the route table is unchanged |
| F3 | Remove the bridge and `express`, `helmet`, `cors`, `compression`, `pino-http`, `express-rate-limit`, `multer`. Tests use `app.inject` or `supertest(app.server)` after `app.ready()`. Update docs. | No `express` import left |

Safety nets (added in F0): a test that lists every method and path of the old and new router and fails on any difference, plus the existing 44 integration and smoke tests unchanged.

## Risks and open points

- **Vercel runtime.** Fastify needs a small handler (`await app.ready(); app.server.emit("request", req, res)`). Confirm in Vercel's current docs before F0, and test on a preview deploy.
- **Hybrid period.** `@fastify/express` is documented as a temporary path; keep F2 short and do not ship it as the final design.
- **Behaviour differences.** Express 5 and Fastify differ on trailing slashes, query parsing (`qs` versus Fastify's `querystring`), body size errors and header casing. The contract tests must pass before each merge; the mobile and frontend clients are checked against a preview deploy.
- **Rate limit.** Per-instance counters (same as today); the shared store comes with Redis (separate ADR).
- **Benefit.** Request handling is not the bottleneck (database latency is). Gains are schema-based validation and serialization, built-in logging and lifecycle hooks. State this honestly in the PR.

## Consequences

- Good: one validation source per route (Zod to types and runtime), typed `req`, plugin encapsulation.
- Bad or risky: about 215 handlers touched over 25 or more PRs; two frameworks live side by side until F3.
- Follow-up: Redis ADR for shared rate limit and cache; frontend and mobile need no change if the contract holds.

## Alternatives considered

- Stay on Express 5: lowest risk, already deployed. Rejected by the owner's direction.
- Big-bang rewrite in one PR: rejected, cannot be reviewed or rolled back.
- NestJS or Hono: not requested.
