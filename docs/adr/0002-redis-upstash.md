# 0002. Redis (Upstash) as an optional shared cache

- Status: Proposed
- Date: 2026-10-30
- Deciders: repository owner

## Context

The API runs on Vercel serverless (`sin1`). Every per-instance in-memory structure is weak there:
rate limits count per instance, the 30 s settings cache refreshes only the instance that saved,
the road-distance cache is a per-instance `Map`. The home feed runs about 11 queries per call.
`POST /orders` has no idempotency, and the daily cron has no single-run guard.

## Decision

1. **Upstash Redis over REST** (`@upstash/redis`), behind a small `KvStore` port in
   `backend/src/infra/cache/`. A memory driver is used when `UPSTASH_*` is unset and always in tests.
2. **Redis only where losing it is harmless.** Every call goes through `tryCache()`, which logs,
   opens a 10 s breaker and returns a fallback. Request timeout is 300 ms in production.
3. **Correctness lives in Postgres**, not Redis:

   | Feature | Store | If Redis is down |
   |---|---|---|
   | Rate limits | Redis | Per-instance memory limiter (pre-Redis behaviour) |
   | Read cache | Redis + short in-process L1 | Read the database |
   | Road distance | Redis | Call ORS / haversine |
   | Revocation hint (blocked users, suspended shops) | Redis | Access-token expiry (15 min) and refresh checks still apply |
   | Login lockout | Redis | Per-IP auth limiter still brakes |
   | AI key health (ADR 0007) | Redis, by key hash | Each instance rediscovers dead or rate-limited keys |
   | Search tag lock, 2 min (ADR 0007) | Redis `SET NX` | A rare double generation (tokens, not correctness) |
   | Query embedding, 7 days (ADR 0007) | Redis | Embed again (~1 s), only on thin keyword results |
   | Trending and zero-result searches (ADR 0007) | Redis sorted set per IST day, 8-day TTL; daily roll-up into Postgres `SearchTerm` | Trending reads all-time `SearchTerm`; that day's counts are lost |
   | OTP send throttle | Postgres (`PasswordReset.createdAt`) | n/a |
   | Order idempotency | Postgres unique `(userId, idempotencyKey)` | n/a |
   | Cron single-run | Postgres `CronRun` row with a lease | n/a |

4. **Invalidation by version counters.** A cached key embeds the current version of what it
   depends on (`settings`, `catalog`, `shops`); a write sets a new version after commit. A reader
   that loaded old data stores it under the old version, so there is no stale-overwrite race.
   A version is a timestamp, not `INCR`, so a lost counter can never reuse an old number.
5. **TTL is the staleness contract.** If a process dies between commit and bump, readers can see
   old data for at most that key's TTL. Each cached call states its TTL next to the code.
6. **Never cached:** product detail, product list and search, cart, quotes, orders, anything
   inside the `placeOrder` transaction. Prices and stock are always read live.
7. `/health` makes no network call; it reports `memory`, `upstash` or `degraded` (this instance
   saw a cache error in the last 60 s). `/admin/health/deep` pings Redis.

## Consequences

- Upstash must sit in `ap-southeast-1` next to the API and Neon; a cross-region hop costs more
  than the query it saves.
- Key prefix carries `NODE_ENV`, so local dev and the live API can share one database safely.
- Trending searches stay in Postgres until the search redesign.
- Background notifications (`inBackground`) are still not durable on Vercel; a queue is a separate decision.
