# Customer web store (`web/`)

The shopping app in a browser: same backend, same features, same server-computed prices.
Decision record: [ADR 0008](adr/0008-customer-web-store.md).

## 1. Shape

```
browser ──► web (Next.js 16, Vercel)                      ──► backend /api/v1
            ├─ Server Components  → lib/server/backend.ts ─┤   (token + X-Location + shopper IP)
            ├─ Server Actions     → login/signup/logout ───┤   tokens → httpOnly cookies
            └─ Client components  → /api/* pass-through ───┘   allow-listed, CSRF-checked
```

| Piece | File | Notes |
|---|---|---|
| Cookie contract, token refresh | `lib/auth/session.ts` | `haat_web_at`, `haat_web_rt` (httpOnly), `haat_web_user` (display name). 15 s shared refresh per token |
| Route guard | `proxy.ts`, `lib/auth/routes.ts` | Refreshes before render; guests on `/cart`, `/checkout`, `/orders`, `/account`… go to `/login?next=` (open-redirect safe) |
| Server API client | `lib/server/backend.ts` | For Server Components and Actions |
| Browser API client | `lib/client/api.ts` | Calls `/api/*`, adds the `x-haat-web` CSRF header on writes |
| Pass-through | `app/api/[...path]/route.ts`, `lib/server/forward-rules.ts` | Shopper endpoints only; never `admin`, `vendor`, `cron` or token-minting `auth/*` |
| Location | `lib/location.ts`, `components/location/` | `haat_loc` cookie → `X-Location` on every call. GPS, pincode, coordinates or a preset area |
| Sign in to act | `hooks/use-require-auth.ts`, `lib/intent.ts`, `components/auth/pending-intent.tsx` | A guest's add-to-basket, wishlist or "Message shop" rides through login as `?intent=` and completes on return |

Pages are partially prerendered (`cacheComponents`): the shell is static, and the shopper-specific
parts stream in behind `<Suspense>`. Anything that reads cookies, or the clock, sits inside one.

## 2. Design

Market-stall theme, used by `web/` only (the app and portal keep [DESIGN.md](DESIGN.md)'s yellow):

| Token | Value | Use |
|---|---|---|
| `awning` / `awning-deep` | `#b94b3e` / `#9a3b30` | Awning stripes / primary buttons (cream text 6.5:1) |
| `cream`, `page`, `surface` | `#f4e7cd`, `#fdf3e3`, `#fffaf1` | Backgrounds |
| `ink`, `ink-soft`, `muted` | `#3a2414`, `#6e4b2b`, `#7a5d43` | Text (13.3, 7.1, 5.5:1 on page) |
| `wood-dark`, `wood`, `wood-light`, `sign` | `#6b4a2b`, `#8a5a2f`, `#b5793f`, `#7d4e2a` | Shelves, crates, signs (cream text ≥ 5.4:1) |
| `chalk` / `on-chalk` | `#2f3a3a` / `#f6f3ea` | Price tags, offer boards (10.6:1) |
| `leaf`, `danger`, `badge` | `#336b2d`, `#a8322a`, `#d5534c` | Savings and "open" (5.2:1 even on cream), errors, basket count |

- Fonts: **Baloo 2** (display) and **Mukta** (body), both with Devanagari for Hindi names.
- Pieces (`components/market/`): `Awning`, `Bunting`, `HangingSign`, `Shelf`, `ShopkeeperNote`,
  `PriceTag`; products are `ProductCrate`s, the cart is a woven basket with a count. The home
  banner's awning has "GROLO" painted on it, one letter per stripe (`Awning letters`).
  Adapted from bonkersui's MarketStall (upstream file kept in `web/bonkersui/` for reference).
- Phones and tablets under 1024 px get the app's five bottom tabs (Market, Categories, Basket,
  Wishlist, Account); desktop puts search, account and basket in the awning header.
- Flat surfaces only (the awning's hard-stop stripes are a pattern, not a gradient). Motion respects
  `prefers-reduced-motion`; nothing autoplays.

## 3. Running

```bash
cd web
cp .env.example .env.local     # API_URL=http://localhost:4000/api/v1
pnpm install
pnpm dev                       # http://localhost:3001 (backend on :4000)
pnpm test                      # vitest: pure logic
pnpm typecheck && pnpm lint    # TypeScript 7 + ESLint
pnpm test:e2e                  # Playwright, see §4
```

## 4. Tests

- **Unit** (`tests/unit/`, Vitest): session and token rules, open-redirect guard, pass-through
  allow-list and CSRF, intents, listing links, location cookie, plus the helpers ported from mobile
  with their original tests.
- **End-to-end** (`tests/e2e/`, Playwright) against the **real backend**: `playwright.config.ts`
  resets and seeds a local schema (`haat_test?schema=web_e2e`, refused for any non-local host), boots
  the API on :4100 with an explicit env (nothing from `backend/.env`, `NODE_ENV=test`), builds and
  starts the web on :3100, and reads emails (password-reset OTP) from Mailpit. Needs
  `docker compose up -d postgres mailpit`.
  - `flows/`: user journeys on a 1366 px Chromium.
  - `layout/`: every page on 375, 412, 768, 1024, 1366 and 1920 px (`E2E_LAYOUT=quick` keeps
    only 375 and 1920; CI uses that on pushes and PRs, and the full six nightly at 03:00 IST,
    only when `web/` or `backend/` changed that day, and on "Run workflow"). No sideways scroll, the right
    navigation for the size, tap targets ≥ 24 px, axe WCAG 2.2 AA (no serious or critical issues),
    full-page screenshots in `test-results/`.
  - Parallelism: flows run first, one at a time (they share the database, build on each
    other's rows and change shop prices); layout checks then run fully parallel (4 workers in CI,
    half the cores locally, `E2E_WORKERS` to override). Locally that is about 6.5 min instead of
    16; on CI's small private-repo runner the gain is small because it has few cores. CI caches the Playwright browser and Next's build
    cache. Sharding across runners is not used: each shard would repeat the ~1.5 min setup and
    build, which costs more Actions minutes on this private repo than it saves.

## 5. Feature parity with the app

Every app screen, the web page that matches it, and the e2e spec covering it.

| App screen (`mobile/src/app`) | Web route | Status |
|---|---|---|
| `(tabs)/index` home | `/` market | Done: banners, categories, nearby stalls, shelves, daily essentials (`flows/auth`, `layout`) |
| `login`, `signup`, `forgot-password` | `/login`, `/signup`, `/forgot-password` | Done (`flows/auth`) |
| login sheet + resume | `/login?next=…&intent=…` | Done (`flows/auth`) |
| location bar / sheet | header location picker | Done (`flows/auth`) |
| `onboarding` | — | Not on web: the market is the front door |
| — | `/search?q=` | Redirects to the results listing, so search links from anywhere work |
| — | not found | Themed 404 for unknown pages and products |
| `search` | `/search` | Done: typeahead with live prices, recent searches, trending, popular categories, recently viewed, buy again, new arrivals, browser voice search EN/HI (`flows/catalog`) |
| `products` (listing + filters) | `/products` | Done: same sorts and filters as the app as real links, pagination, brand facets (`flows/catalog`) |
| `product/[slug]` | `/product/[slug]` | Done: gallery, options, shop picker (polls every 25 s), add / buy now, wishlist, share, offers, specs, reviews with sort, similar (`flows/catalog`) |
| `shop/[slug]` | `/shop/[slug]` | Done: shop, branches, delivery fees, shelf. Message shop, daily plans and membership buying come with PR 5 |
| `(tabs)/categories` | `/categories` | Done: every aisle with jump links (`flows/catalog`) |
| `(tabs)/cart` | `/cart` | Done: shop header with switch shop, quantity, save for later, remove, coupons, coins, server price details (`flows/checkout`) |
| `checkout`, `order-success` | `/checkout`, `/order-success` | Done: delivery or pickup, address, items, membership balance, payment methods (pay-later rules), note, idempotent order, price-changed / shop-unavailable / prepaid-only handling; quote total equals order total (`flows/checkout`) |
| `account/address-form` | `/account/addresses/new`, `/account/addresses/[id]` | Done (needed by checkout): GPS pin, `?next=` back to checkout (`flows/checkout`) |
| `orders/index`, `orders/[id]`, `review` | `/orders`, `/orders/[id]`, `/review` | Done: filters as links, load more; live timeline, pickup code, pay the shop by UPI for the amount still due after any membership (QR drawn locally, UPI link, "I have paid"), deliver instead, rider call/WhatsApp, invoice, bill, cancel/return with reasons; star rating (`flows/account`); "Message shop" and "Report a problem" (`flows/support`) |
| `(tabs)/wishlist` | `/wishlist` | Done (`flows/account`) |
| `(tabs)/account` | `/account` | Done: profile card, coins, menu, help, log out (`flows/account`) |
| `account/profile`, `account/addresses`, `account/coins`, `account/notifications` | `/account/profile`, `/account/addresses`, `/account/coins`, `/account/notifications` | Done: profile (a rename updates the header at once), password change, refer & earn (hidden while referrals are switched off); address list with edit/delete; coin history; notifications with mark all read (`flows/account`) |
| `account/offers` | `/offers` | Done, public like the app (`layout`) |
| `membership/[id]`, `account/memberships` | `/account/memberships`, `/membership/[id]` | Done: plan cards on the shop page (guests sign in first), pay the shop's UPI (QR drawn locally on desktop, UPI link on phones), optional UPI reference, "I have paid", cancel, polls while the shop decides; memberships with deposit, bonus, expiry and recent activity, open purchases on top (`flows/memberships`) |
| `plans/[id]`, `subscriptions/*` | `/plans/[id]`, `/subscriptions`, `/subscriptions/[id]` | Done: public plan page (period, days, start date, slot, quantity, skip dates, payment plan, address; the server prices every date), sign in to subscribe; list; delivery calendar to skip or restore a day, pause and undo, account with instalments, receipts and statement PDFs, message shop, report a problem, renew, cancel with a reason (`flows/subscriptions`) |
| `chat/*` | `/chat`, `/chat/[id]` | Done: conversations with unread counts; thread polls every 5 s while visible (`after=` cursor, merged in `lib/chat-thread.ts`), live log region, Enter sends; opened from an order the messages carry it; guests on a shop sign in through the `chat` intent (`flows/support`) |
| `tickets/*` | `/tickets`, `/tickets/new`, `/tickets/[id]` | Done: list with status and who handles it; raise about an order, a subscription, a shop or Haat (`?orderId=`, `?subscriptionId=`, `?category=` preselect); thread polls every 15 s, reply, close (`flows/support`) |

## 6. Search engines and sharing

Public pages are built to be found and shared; signed-in pages are kept out of search.

- **`app/robots.ts`**: allows the store and disallows `/api/`, the sign-in pages and every
  signed-in prefix (`PROTECTED_PREFIXES` in `lib/auth/routes.ts`, so the two lists cannot drift).
- **`app/sitemap.ts`**: home, categories, offers, every category listing, product and shop. It
  reads the catalog as a guest and is cached for an hour (`"use cache"` + `cacheLife("hours")`).
  If the API is down, that hour's sitemap holds only the fixed pages.
- **Metadata:** `metadataBase` comes from `lib/site.ts`, so canonical and Open Graph URLs are
  absolute. Product, shop, category listing, categories and offers pages set a canonical URL,
  description and share card. Searches, filtered, sorted or paged listings, `/search` and the
  sign-in pages are `noindex, follow`.
- **Structured data** (`components/seo/json-ld.tsx`): `Organization` + `WebSite` with a
  sitelinks search box on the home page, `Product` (price in rupees, stock, rating, reviews) +
  `BreadcrumbList` on product pages, `GroceryStore` on shop pages. Prices use the guest price.
- **Share card:** `app/opengraph-image.tsx` draws the logo on the wooden sign (1200 × 630). Product
  pages use the product's own photos instead. `app/manifest.ts` makes the store installable.

## 7. Deploying

Live at **https://haat-store-omega.vercel.app** (Vercel project `haat-store`, team
`anuraggupta181s-projects`, region `sin1`). `haat-store.vercel.app` belongs to another account, so
Vercel assigned the `-omega` name. `haat-web` is a different project: the Expo web export of
`mobile/`; leave it alone.

A separate Vercel project with root directory `web/`, connected to the GitHub repo, so `main`
deploys to production and every PR gets a preview (behind Vercel login). `web/vercel.json` skips
the build when `web/` is unchanged since the last deploy:

| Variable | Value |
|---|---|
| `API_URL` | the API's public base, e.g. `https://<api-project>.vercel.app/api/v1` |
| `WEB_PROXY_SECRET` | random, ≥ 32 characters; the **same** value on the API project |
| `SITE_URL` | optional; the public origin for canonical URLs, the sitemap and share cards. Unset, it falls back to Vercel's production URL. Set it when a custom domain arrives |

The backend needs no CORS change: browsers only talk to the web origin.

Both variables are set on `haat-store` (production and preview) and `WEB_PROXY_SECRET` on
`haat-api`, as `sensitive` (write-only) values. To rotate the secret, set a new value on both
projects, then redeploy both from the dashboard (or the Vercel MCP `create_deployment` with the
current production `deploymentId`). A redeploy rebuilds the same commit, and the `ignoreCommand`
lets that through; it skips only a new commit that leaves the app's folder unchanged.

Checked after the first deploy (2026-11-30): store, product, shop, listing, categories, offers and
login pages render; signed-in pages send guests to `/login?next=…`; `/api/*` returns the backend's
JSON; `POST /api/auth/login` is not forwarded (404) and a cross-site write is refused (403); the
demo customer signs in and opens orders, subscriptions, chat, tickets and memberships.
