# Rate limiting

How Haat stops floods, password guessing and scrapers. There are two layers:

1. **Vercel Firewall** at the edge, before a request reaches our code. Blocked requests cost no function time.
2. **Backend limiters** in Express (`backend/src/shared/middleware/rate-limit.ts`), per route.

Every limit answers **HTTP 429** with the normal error envelope:

```json
{ "error": { "code": "RATE_LIMITED", "message": "Too many requests, try again later" } }
```

Responses also carry the IETF `RateLimit` and `RateLimit-Policy` headers (draft 8), so a client can see how much is left.

## 1. Vercel Firewall (edge)

Set on the **`haat-store`** project (customer web store) on 2026-12-13, after bots used up the
Hobby plan's 1M monthly edge requests in a few days (most traffic came from US data centres, while
real shoppers arrive through `bom1`).

| Rule | Setting | Why |
|---|---|---|
| Bot Protection (managed) | **challenge** | Unverified bots must pass a browser check. Verified crawlers such as Googlebot still pass. |
| AI Bots (managed) | **deny** | AI scrapers get no pages. |
| `Rate limit per IP` (custom) | path starts with `/`, fixed window, **300 per 60 s per IP**, then **deny** | One page load is about 50 requests (HTML, JS, images, `/api/*`), so real shoppers never reach it. |
| OWASP core rules | Vercel defaults (log only) | Unchanged. |

**`haat-api` has no challenge rules on purpose.** The mobile app and the store's server call it
directly, and neither can solve a browser challenge. A challenge there would break the app. The API
relies on the backend limiters below instead.

`haat-admin` has no custom rules: every page needs a login, and its traffic is tiny.

### Change or check the firewall

Dashboard: project, then **Firewall**. From the CLI (logged in with `vercel login`):

```bash
vercel api "/v1/security/firewall/config/active?projectId=<project id>&teamId=<team id>"
```

Changes are a `PATCH` to `/v1/security/firewall/config` with one action per call
(`managedRules.update`, `rules.insert`, `rules.update`, ...). See the Vercel WAF docs.

**If the quota runs out again:** Vercel pauses all projects on the Hobby plan until the 30-day
window resets. Turn on **Attack Challenge Mode** on `haat-store` (Firewall, top right) while you
investigate, and check **Firewall, Traffic** for the top IPs, user agents and paths.

## 2. Backend limiters

All limiters key on exactly one identity (IP or user), so a caller cannot move to a fresh bucket by
logging in or out. All are skipped under `NODE_ENV=test`.

| Limiter | Routes | Limit | Key | Shared via Redis |
|---|---|---|---|---|
| `apiLimiter` | every `/api/v1/*` call (`app.ts`) | 300 per min | IP | no, per instance |
| `authLimiter` | `POST /auth/register`, `/auth/login`, `/auth/password/forgot`, `/auth/password/reset`, `POST /vendors/signup`, `POST /vendor/profile/pin` | 30 per 15 min | IP | yes |
| `refreshLimiter` | `POST /auth/refresh` | 60 per min | IP | yes |
| `searchLimiter` | `GET /products/suggestions` | 60 per min | IP | yes |
| `suggestLimiter` | `POST /admin/products/suggest`, `POST /vendor/products/suggest` (AI calls) | 20 per min | user | yes |
| `orderLimiter` | `POST /orders` | 10 per min | user | yes |

Plus two limits that are not middleware:

| Guard | Where | Rule |
|---|---|---|
| Login lockout | `modules/auth/login-lockout.ts` | 10 wrong passwords for one account, from any IP, locks that account's login for 15 min. The account is stored as an HMAC, never in clear. |
| Password reset codes | auth service | At most 1 code per minute and 5 per hour per account. Extra requests still answer 200 but send nothing, so the response does not reveal whether the account exists. |

### Shared store and fallback

`SharedStore` counts hits in Upstash Redis with a fixed window (`haat:rl:<limiter>:<client>:<window>`),
so every serverless instance sees the same count. If Redis is unset or down, it counts in the
instance's own memory instead. That is looser (each instance has its own count) but never blocks a
real request because of an outage. The same fail-open rule applies to the login lockout.

`apiLimiter` is per instance on purpose: sharing it would cost two Redis commands on every request,
and the sensitive routes already have shared limits.

### Which IP counts

`clientIp()` in `shared/http/client-ip.ts` decides, in this order:

1. **Web store proxy.** The store's server calls the API for every shopper, so without help all
   shoppers would share one bucket. The store sends `X-Haat-Client-IP` with
   `X-Haat-Proxy-Secret`. The API believes the IP only when the secret matches `WEB_PROXY_SECRET`
   (constant-time compare). Anyone else sending the header is ignored.
2. **On Vercel** (`VERCEL=1`): `x-vercel-forwarded-for`, set by Vercel's edge, so a client cannot fake it.
3. **Elsewhere:** `req.ip`, which trusts one proxy hop.

`WEB_PROXY_SECRET` must be set, and equal, on both `haat-api` and `haat-store`. If it is missing,
every web shopper shares the store server's IP and they can hit `apiLimiter` together.

## Routes without their own limiter

These are covered only by the global 300 per minute per IP. They need a login, so abuse is tied to
an account. Candidates if abuse shows up:

| Route | Risk |
|---|---|
| `POST /auth/password/change` | Password guessing by someone holding a stolen session. |
| `POST /orders/:id/upi-paid` | Spam "paid" claims that vendors must check. |
| `POST /reviews`, `POST /tickets` | Spam content. |
| `POST /uploads/avatar` | Storage cost. |
| `POST /orders/quote`, `POST /subscriptions/quote` | Pricing work per call. |
| `POST /profile/referrals` | Referral abuse. |
| cart, wishlist, address, subscription and membership writes | Low: cheap, per-user data. |

A new limiter is one line with `sharedLimiter(name, windowMs, limit, keyGenerator)`. Mount
per-user limiters after `authenticate`, so `req.auth.userId` is set.

## Clients

- **Web store and admin portal** show the API's message from the error envelope.
- **Mobile** shows the same message. It retries only a 401 (after a token refresh), never a 429.
- Background polling (product stock every 25 s while the tab is visible, `web/hooks/use-live-interval.ts`)
  stays far below every limit.

## Related

- [API.md](API.md): error codes and the per-route limit table.
- [DEPLOYMENT.md](DEPLOYMENT.md): `UPSTASH_REDIS_REST_*` and the other environment variables.
- [ADR 0002](adr/0002-redis-upstash.md): Redis as an optional cache that never holds the truth.
