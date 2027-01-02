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
| Images | `lib/image-loader.ts` (`images.loaderFile`) | Photos in our Vercel Blob store are resized by Vercel's optimizer (`/_next/image`), which accepts that store only. Older Cloudinary photos get `f_auto,c_limit,w_,q_auto` from Cloudinary; other hosts and bundled art are served as is |
| Bot check | `components/auth/turnstile-widget.tsx`, `lib/server/turnstile.ts` | Cloudflare Turnstile on login, signup and both password-reset steps, verified in the Server Action; off without `TURNSTILE_SECRET_KEY` ([RATE_LIMITING.md](RATE_LIMITING.md)) |
| Pass-through | `app/api/[...path]/route.ts`, `lib/server/forward-rules.ts` | Shopper endpoints only; never `admin`, `vendor`, `cron` or token-minting `auth/*` |
| Location | `lib/location.ts`, `components/location/` | `haat_loc` cookie → `X-Location` on every call. GPS, pincode, coordinates or a preset area |
| Sign in to act | `hooks/use-require-auth.ts`, `lib/intent.ts`, `components/auth/pending-intent.tsx` | A guest's add-to-basket, wishlist or "Message shop" rides through login as `?intent=` and completes on return |

Pages are partially prerendered (`cacheComponents`): the shell is static, and the shopper-specific
parts stream in behind `<Suspense>`. Anything that reads cookies, or the clock, sits inside one.

## 2. Design

Blue theme, shared with the mobile app ([ADR 0011](adr/0011-blue-theme.md)). The rules are in
[DESIGN.md](DESIGN.md), the common kit (palette, motion catalogue, asset index, `tokens.json`) in
[design/README.md](design/README.md). The source of truth for values is the `@theme` block in
`web/app/globals.css`. The admin portal keeps its yellow theme.

| Token | Value | Use |
|---|---|---|
| `page`, `surface`, `cream`, `cream-strong`, `line` | `#F0F6FC`, `#FFFFFF`, `#E2EDF8`, `#D6E6F6`, `#C8D9EB` | Backgrounds, tints, borders |
| `ink`, `ink-soft`, `muted` | `#0B1F33`, `#2E4A66`, `#4A6380` | Text |
| `awning` / `awning-deep` | `#0B3D6B` / `#0A3560` | Primary navy: buttons, header band, sign (white text) / hover and focus ring |
| `wood` | `#0F4A80` | Mid blue, raised panels on navy |
| `bunting-3`, `bunting-4`, `bunting-5` | `#5B8DC4`, `#9CC0E6`, `#1F5A94` | Light, pale and deep blue for flags and decor |
| `sprout` | `#D69A5E` | Tan accent, decoration only (heading marks, flag). The logo's "INDIA" text uses `#9A5A1F` |
| `leaf`, `danger` / `badge` | `#2E7D4F`, `#B3261E` | Savings and "open", errors and basket count |

Old market-stall token names are kept, so `awning` and `chalk` now mean navy and `wood` mid blue.

- Fonts: **Baloo 2** (display) and **Mukta** (body), both with Devanagari for Hindi names.
- Pieces (`components/market/`): `Awning`, `Bunting` (navy, tan and light blue flags that hang still),
  `HangingSign`, `Shelf`, `ShopkeeperNote`, `PriceTag`. Products are `ProductCrate`s; the home page
  uses the compact white card. The home banner's awning has "GROLO" painted on it, one letter per stripe.
- Decor (`components/decor/line-art.tsx`): faint Icons8 Ouch line-art drawings in the page
  gutters (one per 26 rem of page height, so a longer page gets more; screens
  under 1408 px show none), a
  courier rider driving along the header band, and three drawings in the middle of the desktop footer. Credit in [CREDITS.md](CREDITS.md).
  They are not in the server HTML: `components/decor/after-content.tsx` mounts them after the
  `load` event once the browser is idle (2 s cap), then fades them in, so content and product
  photos load first. Data Saver skips them. Served as the 320 px source (`unoptimized`, low priority).
- Phones and tablets under 1024 px: an app-style header (bunting, navy wordmark with the tagline,
  a round notification bell with an unread dot, the location as a full-width card, a soft search
  field), four bottom tabs (the active icon redraws and pops on tap) and a floating basket
  (64 x 48) at the bottom right. Desktop keeps one row: sign logo, search, location, account,
  bell and basket.
- Sign-in pages (`/login`, `/signup`, `/forgot-password`) have no site header and no floating
  basket (`components/layout/hide-on-auth.tsx`). They keep the bottom tab bar, the navy and cream
  stripe, and the bunting. Above the card sits a scalloped navy and light-blue awning with a
  hanging GroLo sign that swings softly (`components/auth/auth-card.tsx`).
- Home shelf headings (Deals of the day, product shelves, Daily essentials) are slim navy hanging
  signs with a very soft swing (`SignTitle` in `components/market/decor.tsx`, `animate-swing-soft`),
  so the products stay the focus. "Stalls near you" and "Browse the market" still use plain titles.
- `/about` mirrors the app's About screen (features, contact from settings) and holds the only
  Icons8 credit; the footer and the account menu link to it.
- Flat surfaces only (the awning's hard-stop stripes are a pattern, not a gradient). All motion
  (rider, sign swing, carousel, rise on scroll, tab redraw) is off under `prefers-reduced-motion`; the shop
  carousel also has a pause button.

## 3. Running

```bash
cd web
cp .env.example .env.local     # API_URL=http://localhost:4000/api/v1
pnpm install
pnpm dev                       # http://localhost:3001 (backend on :4000)
pnpm test                      # vitest: pure logic
pnpm typecheck && pnpm lint    # TypeScript 7 + Oxlint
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
    only 375 and 1920). CI checks those two on pushes, PRs and "Run workflow", and all six nightly at
    03:00 IST if `web/` or `backend/` changed that day, or when "Run workflow" is started with `layout` = `full`. No sideways scroll, the right
    navigation for the size, tap targets ≥ 24 px, axe WCAG 2.2 AA (no serious or critical issues),
    full-page screenshots in `test-results/`.
  - Parallelism, locally: flows run first, one at a time (they share the database, build on each
    other's rows and change shop prices); layout checks then run fully parallel (half the cores,
    `E2E_WORKERS` to override). That is about 6.5 min instead of 16.
  - Parallelism, in CI (since 2027-01-02): two jobs for `flows`
    (`--shard`, split by file) and one for each screen size, each with its own database, API and store.
    A flow file must therefore pass without rows that another flow file made. Layout jobs use `--no-deps`, because they do
    not share a database with the flows. Split by project, not by feature: in the nightly run of
    2027-01-02 all 59 flows took 2 min and the 183 layout checks 7 min. Each job repeats the setup,
    which is free while the repository is public; if it turns private, go back to one job. CI caches the
    Playwright browser and Next's build cache.
  - Signing in: `support/fixtures.ts` signs in once per worker and reuses the session, in memory.
    `basketShopperState` (a new shopper with milk in the basket) serves the signed-in layout pages,
    `priyaState` (the demo shopper) the flows that need her seeded data. Use them only for tests that
    neither sign out nor need an empty account; a test that places an order, edits addresses or counts
    rows signs up its own shopper. `auth.spec.ts` always signs in for real.
  - Flow files all import `test` from `support/fixtures.ts`, so they stay in one worker group and keep
    their order. There is no setup project, because CI's `--no-deps` would skip it.
  - The e2e API issues 2-hour access tokens (15 minutes elsewhere). Refresh tokens work once, so a
    saved session that outlived its access token would be refreshed by one test and then look stolen
    when the next test used it, which signs the shopper out everywhere.
  - Run one suite alone: `pnpm test:e2e --project=layout-phone-375 --no-deps`.
  - While you work: `E2E_SKIP_BUILD=1 pnpm test:e2e --last-failed --no-deps` repeats only the tests that failed in the last run, and
    `--only-changed` runs only the spec files you edited. Leave out `E2E_SKIP_BUILD=1` after changing store code. Neither replaces
    the full quick run before a push.

## 5. Feature parity with the app

Every app screen, the web page that matches it, and the e2e spec covering it.

| App screen (`mobile/src/app`) | Web route | Status |
|---|---|---|
| `(tabs)/index` home | `/` market | Done: banners, categories, nearby stalls, shelves, daily essentials (`flows/auth`, `layout`) |
| `login`, `signup`, `forgot-password` | `/login`, `/signup`, `/forgot-password` | Done (`flows/auth`). Sign-up has two steps: details, then the emailed code |
| login sheet + resume | `/login?next=…&intent=…` | Done (`flows/auth`) |
| location bar / sheet | header location picker | Done (`flows/auth`) |
| `onboarding` | — | Not on web: the market is the front door |
| — | `/search?q=` | Redirects to the results listing, so search links from anywhere work |
| — | not found | Themed 404 for unknown pages and products |
| `search` | `/search` | Done: typeahead with live prices, recent searches, trending, popular categories, recently viewed, buy again, new arrivals, browser voice search EN/HI (`flows/catalog`) |
| `products` (listing + filters) | `/products` | Done: same sorts and filters as the app as real links, pagination, brand facets (`flows/catalog`) |
| — | `/category/[slug]` | A category's landing page: name, breadcrumb and sub-category links from `GET /categories/:slug`, same shelf and filters. Old `/products?category=x[&title=]` URLs answer 308 here (`proxy.ts`) |
| `product/[slug]` | `/product/[slug]` | Done: gallery (hover zoom with a mouse, swipe on touch, full-screen viewer with click-to-zoom), options, shop picker (polls every 25 s), add / buy now, wishlist, share, offers, specs, reviews with sort, similar (`flows/catalog`) |
| `shop/[slug]` | `/shop/[slug]` | Done: shop, branches with address, Directions and a map that loads on tap (OpenFreeMap, [ADR 0015](adr/0015-maps-openfreemap.md)), delivery fees, shelf. Message shop, daily plans and membership buying are on the page (see the rows below) |
| `(tabs)/categories` | `/categories` | Done: every aisle with jump links (`flows/catalog`) |
| `(tabs)/cart` | `/cart` | Done: shop header with switch shop, quantity, save for later, remove, coupons, coins, server price details (`flows/checkout`) |
| `checkout`, `order-success` | `/checkout`, `/order-success` | Done: delivery or pickup, address, items, membership balance, payment methods (pay-later rules), note, idempotent order, price-changed / shop-unavailable / prepaid-only handling; quote total equals order total (`flows/checkout`) |
| `account/address-form` | `/account/addresses/new`, `/account/addresses/[id]` | Done (needed by checkout): GPS pin, or a spot chosen on a map; the area picked in the header is only an approximate pin and must be confirmed; warnings for places outside the served areas and for a pincode far from the pin; `?next=` back to checkout (`flows/checkout`) |
| `orders/index`, `orders/[id]`, `review` | `/orders`, `/orders/[id]`, `/review` | Done: filters as links, load more; live timeline, pickup code, pay the shop by UPI for the amount still due after any membership (QR drawn locally, UPI link, "I have paid"), deliver instead, rider call/WhatsApp, invoice, bill, cancel with reasons, return of chosen items with photo, code, shop address and outcome (`flows/returns`); star rating (`flows/account`); "Message shop" and "Report a problem" (`flows/support`) |
| `returns` | `/returns` | Done: public "Returns and refunds" page, linked from the footer and the product page (`layout`) |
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
- **`app/sitemap.ts`**: home, categories, offers, every `/category/<slug>`, product and shop. It
  reads the catalog as a guest and is cached for an hour (`"use cache"` + `cacheLife("hours")`).
  If the API is down, that hour's sitemap holds only the fixed pages.
- **Metadata:** `metadataBase` comes from `lib/site.ts`, so canonical and Open Graph URLs are
  absolute. Product, shop, category, categories and offers pages set a canonical URL,
  description and share card. Searches, filtered, sorted or paged listings, `/search` and the
  sign-in pages are `noindex, follow`. A category alone always links to `/category/<slug>`
  (`listingHref`), the one indexable URL for it; adding a filter or sort moves to `/products?...`.
- **Structured data** (`components/seo/json-ld.tsx`): `Organization` + `WebSite` with a
  sitelinks search box on the home page, `Product` (price in rupees, stock, rating, reviews) +
  `BreadcrumbList` on product and category pages, `GroceryStore` on shop pages. Prices use the guest price.
- **Loading order:** the first banner and the first two product photos use `loading="eager"` +
  `fetchPriority="high"` (Next 16 deprecated `priority`); decoration waits until after load.
  Plan and next steps (custom domain, Search Console, off-site work): [SEO-PLAN.md](SEO-PLAN.md).
- **Share card:** `app/opengraph-image.tsx` draws the logo on the navy sign (1200 × 630). Product
  pages use the product's own photos instead. `app/manifest.ts` makes the store installable.

## 7. Deploying

Live at **https://groloindia.com** and https://haat-store-omega.vercel.app (Vercel project `haat-store`, team
`khaira-digital`, region `sin1`), and for checking new work at https://staging.groloindia.com ([DEPLOYMENT.md](DEPLOYMENT.md) §0c). `haat-store.vercel.app` belongs to another account, so
Vercel assigned the `-omega` name. `haat-web` is a different project: the Expo web export of
`mobile/`; leave it alone.

A separate Vercel project with root directory `web/`. Production deploys come from GitHub Actions
after `CI result` passes (see CLAUDE.md and [DEPLOYMENT.md](DEPLOYMENT.md)), not from Vercel's Git
integration; pull requests still get a Vercel preview (behind Vercel login). `web/vercel.json`
skips a preview build when `web/` is unchanged. To redeploy without a code change, run
`gh workflow run CI --ref main`. Environment variables:

| Variable | Value |
|---|---|
| `API_URL` | the API's public base, e.g. `https://<api-project>.vercel.app/api/v1` |
| `WEB_PROXY_SECRET` | random, ≥ 32 characters; the **same** value on the API project |
| `SITE_URL` | optional; the public origin for canonical URLs, the sitemap and share cards. Unset, it falls back to Vercel's production URL. Set it when a custom domain arrives |

The backend needs no CORS change: browsers only talk to the web origin.

`haat-store` holds `API_URL` and `WEB_PROXY_SECRET` twice: one pair for production, and one for staging
and previews, which use the staging API and its database (since 2027-01-02). `haat-api` has the matching
`WEB_PROXY_SECRET` for each. The secrets are `sensitive` (write-only) values. To rotate the secret, set a new value on both
projects, then redeploy both from the dashboard (or the Vercel MCP `create_deployment` with the
current production `deploymentId`). A redeploy rebuilds the same commit, and the `ignoreCommand`
lets that through; it skips only a new commit that leaves the app's folder unchanged.

Checked after the first deploy: store, product, shop, listing, categories, offers and
login pages render; signed-in pages send guests to `/login?next=…`; `/api/*` returns the backend's
JSON; `POST /api/auth/login` is not forwarded (404) and a cross-site write is refused (403); the
demo customer signs in and opens orders, subscriptions, chat, tickets and memberships.
