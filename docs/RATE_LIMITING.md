# Rate limiting

How Haat stops floods, password guessing and scrapers. There are two layers:

1. **Vercel Firewall** at the edge, before a request reaches our code. Blocked requests cost no function time.
2. **Cloudflare Turnstile** on the web store's login, signup and password-reset forms. A full-page
   Cloudflare challenge for the admin portal and the Expo web export is planned (§1c).
3. **Backend limiters** in Express (`backend/src/shared/middleware/rate-limit.ts`), per route.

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
| `Limit SE Ranking crawler` (custom) | user agent contains `SERankingBacklinksBot`, **2 per 10 min per IP**, then **deny for 1 h** | Added 2027-01-01. This SEO backlink crawler is a verified bot, so Bot Protection lets it through. It sent about 13,700 requests a day to `/products` filter pages, and each one queried the database. |
| OWASP core rules | Vercel defaults (log only) | Unchanged. |
| `CI smoke check bypass` (custom, first) | header `x-haat-smoke` equals the `SMOKE_BYPASS_TOKEN` GitHub secret, then **bypass** | Bot Protection answers curl with a 429 challenge, which made every deploy's smoke check fail and roll back. The deploy workflow sends this header. |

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

**Rotating the smoke token:** make a new random value, save it with `gh secret set SMOKE_BYPASS_TOKEN`, then update the bypass rule's header value to match. Until both match, deploys of the store roll back.

**If the quota runs out again:** Vercel pauses all projects on the Hobby plan until the 30-day
window resets. Turn on **Attack Challenge Mode** on `haat-store` (Firewall, top right) while you
investigate, and check **Firewall, Traffic** for the top IPs, user agents and paths.

## 1b. Cloudflare Turnstile (web store auth forms)

Added on 2026-12-13. The store is on `groloindia.com` with DNS only, so Cloudflare does not sit in
front of the whole site. Turnstile guards the forms bots care about instead.

| Form | Action name |
|---|---|
| Login | `login` |
| Signup | `signup` |
| Forgot password, send code | `reset_request` |
| Forgot password, set new password | `reset_confirm` |
| Checkout, place order (`POST /api/orders`, token in `x-haat-bot-check`) | `checkout` |

- **Widget:** `grolo-store-auth` in the GroLo Cloudflare account (since 2027-01-01), mode **managed**,
  domains `groloindia.com`, `haat-store-omega.vercel.app`. Local keys in `web/.env.local` belong to the older widget. Most visitors see a short spinner; doubtful
  traffic gets a checkbox.
- **Browser:** `web/components/auth/turnstile-widget.tsx` renders it above the submit button and resets
  it after every failed submit, because a token works only once.
- **Server:** the Server Actions in `web/app/(auth)/actions.ts` call `verifyTurnstile()`
  (`web/lib/server/turnstile.ts`) before they call the backend. It requires `success`, the form's own
  action name and a hostname from `TURNSTILE_HOSTNAMES`. It fails closed: no token, a Cloudflare error or
  a mismatch answers "Please complete the security check and try again."
- **Not covered:** the mobile app and the backend API, which the app calls directly. They keep the
  backend limiters below. The homepage and product pages stay open so Google can crawl them; page
  scraping is the Vercel Firewall's job.
- **Admin and shop portal** (since 2027-01-01): sign in (`login`), shop sign-up (`signup`) and forgot password (`reset`) have the same check, from `frontend/lib/server/turnstile.ts`,
  with their own widget `grolo-portal-auth` (domain `admin.groloindia.com`) and the same three variables on `haat-admin`.
- **Online payments:** when Razorpay is added, add its "create payment" endpoint to `needsBotCheck()` in `web/lib/server/forward-rules.ts`. Never put the check on Razorpay's webhook.
- **Off switch:** with no `TURNSTILE_SECRET_KEY` the widget is hidden and the check is skipped. That is
  the case in local dev without keys, in preview deployments and in the Playwright e2e run.

| Variable (haat-store) | Where |
|---|---|
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Vercel Production, public |
| `TURNSTILE_SECRET_KEY` | Vercel Production, Sensitive |
| `TURNSTILE_HOSTNAMES` | Vercel Production: `groloindia.com,haat-store-omega.vercel.app`. Locally `localhost,127.0.0.1`. Never put `localhost` in production. |

`NEXT_PUBLIC_*` values are baked in at build time, so a changed site key needs a redeploy. Rotate the
secret in the Cloudflare dashboard (Turnstile, the widget, Rotate secret), then update the Vercel value.

## 1c. Full-page Cloudflare challenge (admin and Expo web)

**Status:** live since 2027-01-01 on `admin.groloindia.com` (haat-admin) and `app.groloindia.com` (haat-web), both
proxied through Cloudflare with SSL/TLS **Full (strict)**. What is set in the `groloindia.com` zone:

- **Custom rule:** Managed Challenge on both hosts, except `/api/*` and `/.well-known/acme-challenge/*` (Vercel renews its certificates there).
- **Rate limiting rule:** 100 requests per 10 s per IP, then block for 10 s. **Challenge Passage:** 24 hours.
- **Old links:** `haat-admin7.vercel.app` and `haat-web.vercel.app` redirect to the new hosts, so they do not skip the check.
- **Deploy check:** the Expo web smoke check calls `https://app.groloindia.com/api/v1/health`, which needs no bypass.
- **Not done:** the secret header in step 7. Someone who knows Vercel's address could still reach it directly and skip the challenge; Vercel's own DDoS protection covers that path.

The rest of this section is the original design.

**Goal:** anyone opening the admin portal (`frontend/`, `haat-admin`) or the Expo web export
(`mobile/`, `haat-web`) first sees Cloudflare's own full-page "Verify you are human" screen. The app
loads only after it passes. These two apps are not for the public, so SEO does not matter. The
customer web store (`web/`, `haat-store`) is **out of scope**: it keeps §1 and §1b.

**Why it waits for a domain:** Cloudflare can only show its challenge page for traffic that flows
through Cloudflare, which means a hostname on a Cloudflare zone with a proxied (orange cloud) DNS
record. `*.vercel.app` names cannot be put behind Cloudflare. A home-made full-page Turnstile gate
(option A) was considered and rejected in favour of the real thing.

**Steps when the domain exists** (use the `cf` CLI or the Cloudflare MCP; this repo has no Wrangler config):

1. Add the domain to Cloudflare, switch the registrar's nameservers, wait for the zone to be active.
2. Pick two hostnames, for example `admin.<domain>` (haat-admin) and `app.<domain>` (haat-web).
   Add each to its Vercel project, then create the DNS records in Cloudflare as Vercel shows them
   (CNAME to Vercel's target). Keep them **DNS only** until Vercel shows the domain as valid and the
   certificate is issued, then turn the proxy on. Set SSL/TLS mode to **Full (strict)**.
3. WAF, Custom rules, one rule, action **Managed Challenge**:
   `(http.host in {"admin.<domain>" "app.<domain>"}) and not starts_with(http.request.uri.path, "/api/")`
   Static files need no exception: the browser fetches them after it passed, with the `cf_clearance`
   cookie. `/api/*` is skipped because it is called by `fetch`, which cannot show a challenge.
4. Security, Settings: **Challenge Passage** 24 hours, so a person is asked at most once a day.
   Kept long on purpose: `cf_clearance` is tied to the browser and IP, so a shorter time adds no real
   protection, and the vendor counter POS is open all day and must not be challenged mid-sale.
5. WAF, **Rate limiting rules** (the Free plan allows one rule, counted per IP over 10 s): same
   hostnames as step 3, **100 requests per 10 s per IP**, then **Block** for the shortest timeout.
   This, not the challenge, is what stops a flood from a browser that already passed. A page load is
   about 50 requests, so real users never reach it. If staff get blocked, raise the number.
6. Smoke check: a **Skip** rule placed before the challenge rule when header `x-haat-smoke` equals the
   `SMOKE_BYPASS_TOKEN` secret. Change `smoke-url` for `mobile` in `.github/workflows/ci.yml` to the new
   hostname; the admin keeps no smoke check.
7. Close the side door, otherwise bots just use the old `.vercel.app` link:
   - In each Vercel project, set the `.vercel.app` production domain to **redirect** to the new hostname.
   - Stronger: a Cloudflare Transform rule adds a secret request header on these hostnames, and a
     Vercel Firewall rule on `haat-admin` and `haat-web` denies requests without it.
8. Update env: `EXPO_PUBLIC_API_URL` for the web build becomes `https://app.<domain>/api/v1`;
   `API_URL` and cookie settings of the admin need no change. Add the new hosts to backend CORS if the
   web export calls the API cross-origin.
9. Check: a fresh browser sees the full-page challenge on both hostnames, passes, and the app works
   (login, `/api` calls). `curl` without the bypass header gets a 403 challenge. Then update this
   section, [DEPLOYMENT.md](DEPLOYMENT.md) and the live links in [PLAN.md](PLAN.md).

**Not covered:** the backend `haat-api` stays outside the challenge, because the native mobile app
and the store's server call it directly; it keeps §2.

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
