# Haat — Master Build Plan

> Living document. Every task is ticked as soon as it is finished and verified.
> Last updated: 2026-10-18. **Marketplace backend complete** (Phases 8–11): vendors, shops, per-shop stock and per-km delivery, single-shop cart, subscriptions, tickets, chat, PDFs, payouts, Excel reports. Test logins: [TEST_ACCOUNTS.md](TEST_ACCOUNTS.md).
> **Live on Vercel:** API https://haat-api7.vercel.app, portal https://haat-admin7.vercel.app, app (web) https://haat-web.vercel.app. **Next:** see TODO at the end (Redis, production database, Render/AWS).

Legend: `[x]` done · `[~]` in progress · `[ ]` todo

---

## Phase 0 — Foundation & documentation

- [x] Inspect workspace (Next.js 16 admin scaffold present, backend/mobile empty)
- [x] Decide stack and architecture (see [ARCHITECTURE.md](ARCHITECTURE.md))
- [x] Write PRD, architecture, design system, flows, testing, deployment docs
- [x] Root README.md + AGENTS.md (+ CLAUDE.md pointer)
- [x] Root `.gitignore`, `docker-compose.yml` (Postgres + Mailpit)

## Phase 1 — Backend core

- [x] Project setup: Express 5, TypeScript (ESM), tsx, ESLint, Vitest
- [x] Env validation with Zod (`src/config/env.ts`)
- [x] Prisma schema: users, addresses, categories, brands, products, variants, images
- [x] Prisma client + seed script (admin, 8 categories / 22 sub, 56 brands, ~180 products, 550 reviews, coupons, banners, riders)
- [x] Error model (`AppError`), validation middleware, async-safe handlers
- [x] Auth: register, login, refresh, logout, me, change password
- [x] Forgot / reset password via email OTP
- [x] Role guard (`CUSTOMER`, `ADMIN`) + optional auth for guest browsing
- [x] Catalog read APIs: categories tree, brands, product list (search, filter, sort, paginate), product detail, suggestions
- [x] Admin catalog CRUD: categories, brands, products + variants + images

## Phase 2 — Backend commerce

- [x] Addresses CRUD (default address)
- [x] Wishlist (add / remove / list)
- [x] Cart (add / update qty / remove / clear / summary with full price breakup)
- [x] Pricing engine (pure, unit tested): MRP, discount, coupon, coins, delivery fee, savings
- [x] Coupons: validate/apply, list available for user, admin CRUD
- [x] Coins: ledger, balance, earn on delivery, redeem at checkout, admin adjust
- [x] Referral system: unique uppercase code (`GROLO4X8K`), attribution validation (self/cyclic guards), delivery rewards, cancel/return reversal
- [x] Checkout → order placement in a DB transaction (stock decrement, coupon usage, coins debit)
- [x] Orders: list/detail for customer, cancel (restock + refund coins), return request
- [x] Inventory: stock movements log, admin adjust, low-stock list

## Phase 3 — Backend operations

- [x] Riders CRUD (name, phone, WhatsApp, email, vehicle, ID proof, active flag)
- [x] Admin order management: status transitions with history, notes
- [x] Assign rider → notifications (email + WhatsApp) to customer, rider and admin
- [x] Notification providers: SMTP email (Nodemailer), WhatsApp (Meta Cloud API / Twilio / log fallback), delivery log table
- [x] In-app notifications for customers
- [x] Reviews: verified-buyer reviews, rating aggregates, admin moderation
- [x] Banners CRUD (home carousel / offer strips)
- [x] Store settings (delivery fee, free-delivery threshold, coin rules, admin contacts)
- [x] Image uploads (local disk driver, S3-ready interface)
- [x] Dashboard stats API (revenue, orders by status, top products, low stock, chart series)
- [x] Customers admin: list, detail, block/unblock
- [x] Refresh-token rotation tolerates parallel refreshes (10 s grace via `rotatedAt`), so prefetches cannot log a user out
- [x] DB pool hardening: stalled Neon connects hung requests for minutes; now connects retry (`infra/db/db-pool.ts`) and connects/queries have deadlines

## Phase 4 — Admin dashboard (Next.js)

- [x] Theme tokens (yellow/white), layout shell (sidebar + topbar)
- [x] UI kit: Button, Field/Input/Select/Textarea, Card, Badge, Table, Modal, Pagination, StatCard, FilterBar, Switch, ImagePicker, ConfirmAction, EmptyState, Skeleton
- [x] API client + auth (login, token refresh, route guard)
- [x] Route scaffold for every admin section, with error and not-found boundaries
- [x] Dashboard overview (KPIs, revenue chart, recent orders, low stock)
- [x] Products list + create/edit (variants, images, specs) + archive/delete
- [x] Categories & brands CRUD
- [x] Inventory page (stock table, adjust dialog, movement history, low-stock filter)
- [x] Orders list (filters) + order detail (timeline, status update, assign rider, resend notifications)
- [x] Riders CRUD
- [x] Customers list/detail (block, adjust coins)
- [x] Coupons CRUD
- [x] Banners CRUD
- [x] Reviews moderation
- [x] Settings page + notification log
- [x] Referral program admin settings (active toggle, referrer bonus, referee bonus, total calculation) + customer referral relationships

## Phase 5 — Mobile app (Expo / React Native)

- [x] Expo SDK 57 + expo-router + TypeScript scaffold (yarn, `src/` layout)
- [x] Theme tokens and floating bottom pill navigation (cart count badge)
- [x] UI kit: Screen, Text, Button, Input, Card, Chip, Price, RatingChip, QuantityStepper, Sheet, OptionRow, MenuRow, SearchBar, StackHeader, Loading/Error/Empty states
- [x] API client (single-flight token refresh), React Query hooks, auth store (SecureStore)
- [x] Auth gate: `useRequireAuth().guard` opens the login sheet; the action resumes after login/signup
- [x] Splash screen + first-launch onboarding (device flag)
- [x] Login / signup / forgot password (email OTP reset)
- [x] Referral code signup input ("Enter referral code, then open your box.")
- [x] Home: search bar, category strip, banner carousel, product rails with "See all", offer strips, unread-notification dot
- [x] Categories (two-pane), product listing with sort + filters (price, brand, rating, discount, in stock), infinite scroll
- [x] Search with suggestions, recent searches and trending terms
- [x] Product detail: gallery, variants, stock hints, offers, highlights, specs, rating breakdown, all-reviews sheet, similar products, add to cart / buy now
- [x] Wishlist
- [x] Cart: line items (qty, remove, save for later), coupon sheet, coins toggle, server price details
- [x] Checkout: address select/add, payment method (from store settings), note, place order, success screen
- [x] Orders list (status filters) + detail (timeline, rider call/WhatsApp, cancel, return, price breakup)
- [x] Account: profile + password, addresses, coins history, offers, notifications, help, logout
- [x] Account Profile "Refer & earn" card (referral code, native share sheet, live referral stats)
- [x] Write review flow (from delivered order items)
- [ ] First run on an Android emulator / Expo Go: verify fonts, splash, onboarding redirect, pill bar, API reachability via LAN IP (`EXPO_PUBLIC_API_URL`)
- [ ] Manual pass of every flow against the seeded API (expect small layout/data-shape fixes)

## Phase 6 — Quality

- [x] Backend unit tests (pricing engine, order status machine, referral code & attribution integrity)
- [x] Backend integration tests (auth, catalog/inventory, cart → order → rider → delivery, cancel)
- [x] Admin type-check + lint + build
- [x] Order lifecycle verified end to end through the API both clients use (smoke script)
- [ ] Admin UI click-through against a running API (login, CRUD, order status + rider assignment)
- [x] Mobile type-check + lint + Android bundle export (`npx expo export --platform android`)
- [ ] Mobile typed routes: run `yarn start` once so `.expo/types` is generated, then re-run `yarn typecheck`
- [x] Root end-to-end smoke script `tests/smoke/run.mjs` (guest → customer → admin → delivery → review/return → cancel; 42 checks, passing)
- [x] Add `.gitattributes` to normalise line endings (LF in repo; silences CRLF warnings on Windows)

## Phase 7 — Deployment (parked)

- [ ] Backend Dockerfile + production compose
- [ ] Admin Dockerfile / Vercel notes
- [ ] EAS build profiles for mobile
- [ ] GitHub Actions CI (lint, type-check, test)

## Phase 8 — Voice search (on-device STT)

- [x] `expo-speech-recognition` installed; config plugin in `app.json` with mic + speech permission
      strings and the Android `RecognitionService` package queries
- [x] Pure transcript cleanup `mobile/src/lib/voice-query.ts` (filler, punctuation, 100-char cap,
      `en-IN`/`hi-IN` locale list)
- [x] `useVoiceSearch()` state machine: check → prompt only when the OS will show it → never
      re-prompt when blocked → on-device model availability → live partials → cleaned transcript
- [x] `VoiceSearchModal` on the shared `Sheet`: listening / requesting / denied / unavailable /
      error, language chips, Open Settings and "Type instead" fallbacks
- [x] Mic in the search screen input and in the home `SearchBar` (routes to `/search?voice=1`)
- [x] Chosen language persisted via `deviceStore.voiceLocale`
- [x] Backend `normalizeSearchTerm()` keeps spoken sentences out of `SearchTerm` / trending
- [x] Mobile test runner added (`jest-expo`, `mobile/tests/`) — 17 voice tests
- [x] Backend unit tests for search-term normalisation (`tests/unit/voice-search.test.ts`)
- [x] Docs: PRD §5.6, ARCHITECTURE §5, TESTING pyramid + QA checklist, README dev-build note
- [ ] Run on a physical Android device via `npx expo run:android` and walk the manual QA matrix
      (grant / deny / deny-permanently → Settings / Hindi / aeroplane mode / no on-device model)
- [ ] Confirm `/api/v1/products/trending-searches` stays clean after voice searches

## Phase 9 — Multi-branch & vendor management system

### 9.1 Database & schema foundation
- [x] Prisma schema models: `Branch`, `BranchVariantStock`, `BranchStockMovement`, `BranchRider`, `BranchStatusLog`
- [x] Schema relations: `Order.branchId` foreign key and `Rider.branches` many-to-many link
- [x] Prisma migration `20261015042628_add_branches` applied to Neon PostgreSQL database
- [x] Seed data: 3 active branches (Main, North, South) with realistic geo-coordinates and radius, plus `BranchVariantStock` for all active variants
- [x] Prisma client regenerated and verified

### 9.2 Backend core & branch module
- [x] Zod validation schemas (`backend/src/modules/branches/branch.schema.ts`)
- [x] Core service (`backend/src/modules/branches/branch.service.ts`):
  - Pure Haversine distance formula (`haversineKm`)
  - Nearest online branch lookup (`findNearestBranch`)
  - Distance-sorted branch listing (`listBranchesByDistance`)
  - Admin CRUD operations
  - Online/offline operational toggle with audit log (`setBranchOnlineStatus`)
  - Rider-to-branch assignment & unassignment
  - Deterministic order fallback resolution (`resolveBranchForOrder`)
- [x] Response serialization presenter (`branch.presenter.ts`)
- [x] Public router (`/api/v1/branches`) & admin router (`/api/v1/admin/branches`) in `branch.routes.ts`
- [x] Error handling: `SERVICE_UNAVAILABLE` (503) added to `AppError`
- [ ] Mount `branchesRouter` and `adminBranchesRouter` in `backend/src/routes.ts`

### 9.3 Branch-scoped inventory isolation & context
- [ ] Branch context middleware `extractBranchContext()` reading `X-Branch-Id` header or `?branchId=` query parameter
- [ ] Atomic stock mutation & audit logger `applyBranchStockChange()` in `inventory.service.ts`
- [ ] Admin branch inventory management endpoints under `/api/v1/admin/inventory/branches/:branchId/*`
- [ ] Checkout stock decrement and branch attribution in `orders.service.ts`
- [ ] Restock `BranchVariantStock` on order cancellation and returns in `orders.service.ts`
- [ ] Catalog reads (`products.service.ts`) scoped to `BranchVariantStock` when branch context is present

### 9.4 Admin dashboard (Next.js)
- [ ] Add "Branches" navigation link to admin sidebar
- [ ] Branch listing table and create/edit forms (`frontend/app/(dashboard)/branches/`)
- [ ] Branch detail page with `OnlineToggle` switch and operational status badge
- [ ] Per-branch inventory view with stock adjustment and movements modal (`branches/[id]/inventory/`)
- [ ] Branch rider assignment management interface (`branches/[id]/riders/`)
- [ ] Server Actions in `frontend/lib/server/branches.actions.ts`
- [ ] Dashboard overview "Branch Status" operational widget
- [ ] Branch filter in admin orders table and branch display in order detail

### 9.5 Mobile app (Expo / React Native)
- [ ] Geolocation integration via `expo-location` with permission guard
- [ ] Persistent branch store (`mobile/src/lib/branch-store.ts`) with Zustand + AsyncStorage
- [ ] `useBranchDetection()` hook for automatic nearest-branch detection on launch
- [ ] `BranchIndicatorBar` on Home screen showing current branch with tap-to-change action
- [ ] `BranchSelectorSheet` bottom sheet for manual branch override with live distance indicators
- [ ] `BranchOfflineBanner` alerting user when selected branch is offline
- [ ] Automatic `X-Branch-Id` header injection in `mobile/src/lib/api.ts`
- [ ] React Query hooks updated to include branch context in query keys
- [ ] Checkout flow updated to attach resolved `branchId`

### 9.6 Operational status toggles & order fallback
- [ ] Graceful fallback to nearest available branch when customer's preferred branch is offline
- [ ] `503 SERVICE_UNAVAILABLE` response when all branches are offline
- [ ] In-app notification dispatched to customers with in-flight orders when a branch toggles offline

### 9.7 Tests & quality verification
- [ ] Backend unit tests: `haversineKm`, fallback resolution, `applyBranchStockChange`, status log
- [ ] Backend integration tests: public branch endpoints, admin branch CRUD, branch order checkout & restock
- [ ] Mobile unit tests: branch detection hook and Zustand branch store
- [ ] Root end-to-end smoke test script update (`tests/smoke/run.mjs`)
- [ ] Full quality gates: `pnpm typecheck`, `pnpm lint`, `pnpm test` (backend & frontend), `yarn typecheck` (mobile)

### 9.8 Documentation sync
- [ ] Sync `docs/DATABASE.md` with branch models and relations
- [ ] Sync `docs/API.md` with public & admin branch endpoints
- [ ] Sync `docs/ARCHITECTURE.md` with branch context layering
- [ ] Sync `docs/FLOWS.md` with branch detection and offline fallback flows
- [ ] Sync `docs/TESTING.md`, `docs/PRD.md`, and `docs/DESIGN.md`

---

# Marketplace (design: [MARKETPLACE.md](MARKETPLACE.md))

Build a whole phase, then test it; run the smoke test before every push.

## Phase 8 — Data model

- [x] Roles `VENDOR`; `Vendor` (approval, commission, staff via `User.vendorId`); `Branch.vendorId` + hours, delivery pricing
- [x] Listings: `BranchVariantStock` gains `price`, `mrp`, `costPrice`; `CartItem.branchId`; `Order.vendorId`, commission snapshot, payout link
- [x] `Address.lat/lng`; `Rider.vendorId`
- [x] Subscriptions: plans, subscriptions, deliveries, pauses, payments
- [x] Payouts, tickets + messages, conversations + chat messages, document numbering
- [x] Migration + backfill (default vendor/branch owns existing catalog, stock and orders); seed vendors near each other

## Phase 9 — Backend: vendors, listings, stock, geo, cart, orders

- [x] Vendor signup / approval / staff; admin vendor management; role guards (`requireVendor`)
- [x] Branch settings (location, hours, online switch, per-km pricing) and nearby search; mount branches module
- [x] Vendor product + listing CRUD; offers per variant (distance, fee, open/closed/out of stock/too far)
- [x] `branch-stock` service: automatic (order, cancel, return, subscription) + manual adjust, movements, low-stock email
- [x] `geo` distance provider (haversine × road factor; ORS when `ORS_API_KEY`); `pricing.deliveryFeeFor`
- [x] Location-aware catalog cards; single-branch cart with conflict + switch-shop suggestions
- [x] Checkout per branch with commission snapshot; vendor order management and vendor riders; rider gets customer details

## Phase 10 — Backend: subscriptions

- [x] Plans CRUD (vendor); public plans nearby (daily essentials)
- [x] Subscription quote (pure pricing) + subscribe → schedule rows; pause range, skip date, cancel
- [x] Vendor today's deliveries: sent (stock deduct) / missed; payments ledger
- [x] Daily cron (reminders, stock-vs-subscription warnings, expiry)

## Phase 11 — Backend: support, chat, documents, payouts, reports

- [x] Counter bills (in-shop sales) and vendor dashboard; super admin manages admins and reads the audit log
- [x] Test accounts with sample data (`prisma/seed-demo.ts`, [TEST_ACCOUNTS.md](TEST_ACCOUNTS.md))

- [x] Tickets with major/minor routing, full context view, thread, email notifications
- [x] Customer ↔ vendor chat with order system messages
- [x] PDF invoice, subscription statement, payment receipt, payout statement
- [x] Payouts (create from unsettled, mark paid); Excel report export
- [x] Upload drivers chosen by `STORAGE_DRIVER`: Cloudinary (now), Vercel Blob, S3/R2 (Render/AWS later), local disk (dev)

## Phase 12 — Portal (Next.js): vendor + super admin

- [x] Role-aware session, navigation and guards (admins at `/`, shops at `/vendor`); public shop signup (`/vendor/signup`) and rider schedule page (`/r/<token>`)
- [x] Add product (shop portal): description, highlights, tags, category and the perishable flag are drafted from the name (`POST /vendor/products/suggest`); the owner edits before saving, and Hindi/Hinglish search tags still generate after save
- [x] Buy a shop membership from the app: tap a plan on the shop page, pay the shop's UPI, tap "I have paid"; the owner confirms under Memberships > Requests from the app (`MembershipPurchase`, migration `20261117000000_membership_purchases`, run `pnpm db:deploy`)
- [x] Portal password reset at `/forgot-password` (public, linked from sign-in): emails a 6-digit code, then sets a new password; uses the existing `/auth/password/forgot` and `/reset`, so shop owners and admins both get it
- [x] Vendor: dashboard, shop settings (profile, branches, hours, delivery charges, online switch, staff), products + catalog listings, stock with log, orders, counter bills, riders + schedule links, plans, deliveries, subscribers + payments, tickets, messages (polling), payouts, Excel reports
- [x] Admin: vendors (approve, reject, suspend, commission), payouts (preview, create, mark paid), all tickets (escalate / hand back), shop filter on orders, read-only shop stock, reports; super admin: admins and audit log
- [x] PDFs and workbooks stream through allow-listed download routes (`/download`, `/vendor/download`)

## Phase 13 — Mobile

- [x] Location: detect (GPS) / pick an area / pincode or "lat, lng", "Delivering to" bar, `X-Location` on every request, address delivery pin
- [x] Shop offers on product detail (pick a shop, add or buy from it), shop page, open / closed / out-of-stock / too-far labels, shop line on product cards, cart shop header + switch shop, one-shop cart conflict prompt, `SHOP_UNAVAILABLE` at checkout
- [x] Daily essentials and nearby shops on home, subscribe flow (period, days, start, slot, quantity, skip dates, payment plan, server breakdown), my subscriptions (calendar, skip / restore, pause / undo, ledger, receipts, statement, cancel, renew)
- [x] Tickets (create with order / subscription, list, thread, close), chat (inbox, thread with `after=` polling, unread badge), invoice / receipt / statement PDFs via signed links; product and cart poll while visible

## Phase 14 — Quality and docs

- [x] Unit tests: delivery fee, shop hours, subscription schedule/pricing/ledger, settlement, ticket routing
- [x] Integration: catalog and checkout rewritten for shops (listings, vendor stock, commission, rider per shop)
- [x] Integration: subscriptions, tickets, payouts (`tests/integration/marketplace-ops.test.ts`)
- [x] Smoke test extended to the marketplace flow (shop pick, cart conflict, vendor fulfilment, counter bill, chat, read-only admin stock)
- [x] Smoke test: subscriptions, tickets and payouts end to end (payouts preview only, no real settlement)
- [x] API.md, DATABASE.md, AGENTS.md, MARKETPLACE.md updated
- [x] FLOWS.md, ARCHITECTURE.md (marketplace sections)

## Phase 15 — Performance and polish

- [x] API and portal in `sin1` next to the Neon database; web app calls the API same-origin (no preflights); CDN cache for `/categories` and `/settings`
- [x] Settings read cached per instance (no write per read); home feed in two query rounds
- [x] Portal: `loading.tsx` page skeletons, show/hide password, grocery backdrop on login/signup, page-themed backdrops in admin and vendor areas
- [x] App: page-shaped skeleton loaders, show/hide password, sign-in header photos, page-themed backdrops, image fade-in, pull-to-refresh on every list, categories rail fixed on web

## Phase 16 — Backend structure refactor (ADR 0001)

- [x] Agent guardrails: write allowlist hooks, shell guard, project context, ADR format
- [x] Baseline recorded; CI workflow (backend, frontend, mobile)
- [x] `shared/` (errors, http, utils, middleware, types), `integrations/` (one file per provider), `infra/` (db, logging), `bootstrap/` (security, http, shutdown)
- [x] Per-feature `<feature>.types.ts` (20 modules; types that derive from a local `typeof` or `ReturnType` stay beside their code); `numbering.ts` moved to `documents`, `referral-code.ts` to `referrals`; `src/lib/` removed
- [x] Redis (`infra/cache`, ADR 0002)
- [ ] Typesense (`infra/search`, `modules/search`)
- [x] TypeScript 7 for backend typecheck and build (`typescript7` alias; lint stays on TS 6 until typescript-eslint supports 7). Frontend and mobile still on TS 5 and 6.
- [ ] Fastify 5: deferred, staying on Express 5 for now (the migration plan was removed from the repo; see git history, PR 10)

## Phase 17 — Stock batches, expiry and cost (ADR 0003)

- [x] Phase 1: `StockBatch` model, opening-stock migration, FEFO in `branch-stock`, returns to the source batch, receive / hold / release endpoints, unit and integration tests
- [x] Phase 2: `OrderItemBatch` (per-batch price and cost), exact `costTotal` on order, counter-sale and subscription lines, reports and stock value at batch cost, `PRICE_CHANGED` quote check at order placement
- [x] Mobile: send `expectedPayable` from checkout and show the new total on `PRICE_CHANGED`
- [x] Phase 3: batch offer price (`salePrice`) in `pricing.ts`, quote tiers and one order line per price, listing offer shown in offers and catalog price, listing price checked against batch MRP, app shows the split and the limited offer (no cache change needed: prices are never cached, ADR 0002)
- [ ] Later: counter bills default to the batch price instead of the listing price
- [x] Phase 4: daily expiry job (mark `EXPIRED`, near-expiry alerts at window / 3 / 1 / 0 days), write-off with loss at cost, recall with affected orders, `Product.tracksExpiry`, `Vendor.expiryAlertDays`, report write-off rows
- [x] Bug: Zod 4 `.partial()` kept field defaults, so a PATCH without `isActive`/`isFeatured`/`images`/`tags`… reset or wiped them. Every PATCH schema now uses `patchOf()` (`shared/utils/patch-schema.ts`)
- [x] Phase 5: portal Batches dialog on every stock row (receive with batch no / dates / cost / MRP / offer / hold, hold and release, offer price, write-off with loss, recall with affected orders, orders per batch), Expiring soon card, offer shown in the price column, batch change in the stock log, Perishable switch on admin and vendor product forms, expiry alert days on the shop profile; app badges done in phase 3
- [ ] Phase 6 (optional): suppliers and purchase entry, invoice photo, physical stock count, batch reports
- [x] Docs: `DATABASE.md`, `API.md`, `MARKETPLACE.md` (allowlist widened in ADR 0004)

## Phase 18 — Counter POS (ADR 0005)

- [x] 1. Foundations: loose goods (`unit` WEIGHT, grams, per-kg prices, counter-only), GST rate/HSN with inclusive split, vendor GST scheme, financial-year bill numbers with device series, barcodes, bill extras; portal forms
- [x] 2. POS sell screen (`/vendor/pos`): scan/search from the branch catalog, grams with live server pricing, parked bags in the browser, line price/discount and bill discount, extras, cash / UPI QR / split with change, round off, idempotent save with `PRICE_CHANGED`, 80 mm GST receipt (`/vendor/receipt/:id`), A4 PDF; F2 pay, F4 new bag
- [x] 3. POS stock in / stock out: Stock in and Stock out modes beside Sell; a supplier invoice scanned line by line (batch no, dates, cost, MRP, offer, hold) saved in one transaction; stock out by reason, first expiry first or a chosen batch, with loss; unknown scans linked to an item as the shop barcode
- [x] 4. Coins at the counter: phone lookup (short name, balance, cap), coins as a payment part, earn on money paid with a daily cap per phone, pending coins for new numbers claimed at sign-up, no coins for shop staff, WhatsApp and in-app alert, coins paid back to the shop in payouts
- [x] 5. Pickup orders: checkout choice, PAY_AT_SHOP / UPI_TO_SHOP with shop confirmation, READY_FOR_PICKUP with code by WhatsApp, hand-over with the code at the POS, reminders / auto-cancel / overdue sweep (`/cron/pickups`), deliver instead, rider sees nothing to collect when prepaid; app checkout and pickup card
- [x] 6. Offline queue: named counter (device series), POS page cached by a service worker, last catalog in the browser, offline total from `lib/offline-bill.ts` (parity-tested against the server on 500 random bills), bills numbered on the device and printed from the browser, stock in/out queued, auto-sync with retry/discard, shortfalls billed and listed as stock mismatches to reconcile
- [x] 7. Records: counter dashboard (sales net of returns, payment split, discounts, GST, online and pickups, top items), bill search by number or phone with 80 mm reprint and A4 PDF, shifts with Z-report and cash difference, returns and exchanges with credit notes back to the same batches, monthly GST workbook, admin read-only counter numbers
- [x] 8. Owner PIN (bcrypt, 5-try lock) for staff discounts over the limit, lowered prices, money refunds, late returns, stock out and write-offs; staff exchange within the window on their own; shelf labels (A4 sheet or 50 × 25 mm roll, CODE128 via `jsbarcode`, shop codes made on the spot); POS shortcuts F2 / F4 / F8 / + / - / Delete / Ctrl+P / Esc / ? with a help card
- [x] 9. Hardware (Chrome / Edge): ESC/POS receipts straight to a USB (WebUSB) or serial thermal printer at 58 or 80 mm, cash drawer kick on cash payments, weighing scale on a serial port filling the grams; per-laptop settings with connect / test buttons; print dialog stays the fallback. Not yet tried on real devices

## Phase 19 — Customer trust and membership (ADR 0006)

- [x] 1. Pay-later risk: cancel cause on every cancel (customer, refused at the door, not collected, shop), fixed rules (30 days, 5-minute grace, watch at 2, prepaid only at 3 or one refusal, back after 60 clean days), `PREPAID_ONLY` at checkout, UPI-first deliveries (shop confirms before a rider), shop block and report, admin defaulter flag (prepaid only, not blocked), reports page, lift the pause early; portal risk badge and actions, app checkout and UPI card
- [x] 2. Customer tags: per-shop and platform `CustomerStat` from orders and counter bills (counter phones merge into the account), fixed rules New / Daily / Active / Occasional / Slipping / Lost, VIP (top 10% spend over 90 days), refreshed after each sale and nightly; shown at the POS phone lookup, on orders, on a new vendor Customers page with counts and filters, and on admin customers (platform tags, filter). Member tag comes with memberships
- [x] 3a. Shop memberships at the counter: owner-made plans, sell or renew for cash or UPI (counted in the shift), deposit and bonus ledger, MEMBERSHIP payment part on counter bills (bonus first, at most 10% of a bill, no coins on the bonus), owner PIN refunds that forfeit the bonus, daily bonus expiry (`memberships` cron step), Member tag, vendor Memberships pages, admin read-only view
- [x] 3b. Memberships online: `useMembership` on quote and order (found by the phone on the account), `Order.membershipUsed`, PAID when it covers everything, the rest by the chosen method, deposit (and active bonus) back on cancel and return, rider and invoice show what is left; app checkout switch, order rows and a Shop memberships screen
- [ ] Later: counter returns of a bill paid from a membership refund to the membership
- [ ] Later: auto-cancel unpaid UPI-first deliveries like pickups

## Phase 20 — Smart search (ADR 0007)

Multilingual, typo-tolerant search for the app search bar and the admin/vendor product search.

- [x] 1. AI provider layer (`src/integrations/ai/`): providers declared by name in env, one OpenAI-compatible client, per-task fallback chains, comma-separated keys rotated round robin with shared key health in Redis, Zod-validated JSON output, boot-time config check; unit tests
- [x] 2. `ProductSearchProfile` schema + migration; tag prompt (en, hi, Hinglish, Bhojpuri/local, synonyms, misspellings); index on product save (status in the same transaction, `inBackground`), cron retry; `pnpm search:backfill [--force]`; `<NAME>_EXTRA_BODY` (e.g. `reasoning_effort: low`); daily cron part `searchTags` (15 per run)
- [x] 3. Typesense: Docker service for dev (`typesense:30.2`), thin fetch driver + memory fake, `products` alias over `products_<ts>` (blue/green `pnpm search:reindex`), sync on save/tagging/archive, nightly rebuild cron part, `GET /products?q=` and admin search ranked by the index with Postgres fallback
- [x] 4. Redis keys: tag lock (`SET NX`), query embedding cache (7 d), trending and zero-result sorted sets per IST day with daily roll-up into `SearchTerm`, `search` cache version bumped on index writes, env prefix on AI key health. No indexing queue (Postgres PENDING + cron covers it)
- [x] 5. Customer API + app: `/products/suggestions` from the index with live prices (kept the existing path), `GET /search/landing` (recently viewed, trending, popular categories, buy again, new arrivals); app search screen empty state (recent search chips with remove, rails, chips) and 200 ms debounced typeahead with prices
- [x] 6. Admin and vendor: product search ranked by the index (SKU, barcode, Hindi/Hinglish) in admin products, vendor catalog and vendor stock; search tags panel grouped by language (edit, lock, per-group and full regenerate, status, provider/model) on the admin product page and `/vendor/stock/products/:id`; tag status badge and filter; `/search` page (index health, counts, reindex button, zero-result report, trending); vendors edit own products only, audited
- [x] 7. Docs (API, DATABASE, ARCHITECTURE, TESTING, DEPLOYMENT checklist)
- [ ] 8. Production: done 2026-10-31: AI env (14 vars) and `TYPESENSE_URL` set on the `haat-api` Vercel project, Typesense Cloud cluster `t97vm5jxn2iado1rp` has alias `products` -> `products_cloud` (251 docs), merged to main. Left: set `TYPESENSE_API_KEY` on Vercel, `vercel deploy --prod` for backend and portal. The backend creates its own `products_<ts>` collections on the nightly reindex

## Phase 21 — Customer web store (ADR 0008, [WEB.md](WEB.md))

- [x] 1. Foundation: `web/` app (Next 16.4.6, React 19.3, Tailwind 4, TS 7 typecheck), market-stall theme, cookie sessions + `proxy.ts`, server and browser API clients, `/api/*` pass-through (allow-list, CSRF), location picker, login/signup/forgot-password with resume-after-login, store page from `/home`; backend trusts the forwarded shopper IP with `WEB_PROXY_SECRET`; Vitest + Playwright (real backend, seeded local schema, Mailpit, 6 viewports, axe); CI job
- [x] 2. Catalog: search with suggestions and voice, listing with filters and sort, product page (gallery, variants, shop offers, reviews), shop page, categories (shop chat, plans and membership buying move to 5)
- [x] 3. Basket and checkout: cart (shop conflict, switch shop, save for later), coupons, coins, addresses, quote, COD / UPI on delivery / pickup, idempotent order, order success. Seed now creates opening stock batches (a fresh seed sold nothing since ADR 0003)
- [x] 4. Orders and account: order list and timeline, cancel, return, reviews, invoice, pay the shop by UPI (QR), deliver instead; profile, addresses, coins, notifications, offers, referrals, wishlist, password change, logout (query cache reset per shopper). PR #6 open, CI green on 342f6da; review fixes below are uncommitted on `feat/web-account`
  - [x] 4a. Review fix: UPI QR, link and "pay at the shop" copy ask for `amountDue` (`payable - membershipUsed`, as `orders.service` computes `toPay`), not the gross `payable`
  - [x] 4b. Review fix: renaming updates the header at once. The `/api` route rewrites `haat_web_user` from the backend's `PATCH /profile` reply (`profileFromUpdate`, `writeProfile`), then the client calls `router.refresh()`
  - [x] 4c. Review fix: the "Refer & earn" card and account-menu row are hidden when `/profile/referrals` says `enabled: false`
  - [x] 4d. Verify and ship. The 11 e2e failures (order flows, basket flows, `/orders/[id]` layout) were not the network: the runs started before 06:00 IST, when every seeded shop is "Closed" (Sharma Dairy opens at 06:00), so placing an order timed out. `tests/e2e/support/prepare-db.mjs` now clears the seeded shop hours in the e2e schema (no hours = always open). 2026-11-30 05:38 IST: typecheck, lint, unit 90/90, e2e 183/183 in 7.7 min
- [x] 5. Marketplace extras: memberships (UPI QR on desktop, UPI link on phones), plans and subscriptions, chat, support tickets; "Message shop" and "Report a problem" on order and shop pages; account-menu entries. Built in three parallel slices, then mounted and checked together (parity table in WEB.md §5; flows `memberships`, `subscriptions`, `support`; layout and axe on the new signed-in pages)
  - [ ] Later: a guest who taps a membership plan signs in and comes back to the shop page, but has to tap the plan again (needs a `membership` pending intent)
  - [ ] Later: the customer ticket detail has `orderId` but no order number, so the ticket links "View the order" rather than "Order #…"
- [x] 6. Ship: parity audit, new Vercel project (working name `haat-store`, confirm first; never touch `haat-web`, the Expo export), env `API_URL` + `WEB_PROXY_SECRET` (same secret on `haat-api`), production deploy checked through the Vercel MCP (needs `authorize_team_access` for the team, link valid 10 minutes). Live 2026-11-30 at https://haat-store-omega.vercel.app (`haat-store.vercel.app` is taken by another account); checks in WEB.md §6

## Phase 22 — CI/CD: run and deploy only what changed

Today: the four CI jobs already run in parallel (no `needs`), but every job runs on every PR, and each Vercel project (`haat-api`, `haat-admin`, `haat-web`) builds on every push, in parallel with CI rather than after it. `main` has no branch protection. Items 1-3 are on `main` (#7).

- [x] 1. **CI path filters.** A `changes` job (`dorny/paths-filter`) feeds each job an `if:`. `backend/**` runs backend + web (web e2e boots the API), `frontend/**` frontend, `mobile/**` mobile, `web/**` web, `ci.yml` everything, docs nothing. A `CI result` job (`if: always()`) fails when any job failed or was cancelled, and is the one check to require
- [x] 2. **Deploy only the changed app.** Every `vercel.json` (`backend`, `frontend`, `mobile`, new `web`) has `ignoreCommand: [ -n "$VERCEL_GIT_PREVIOUS_SHA" ] && git diff --quiet "$VERCEL_GIT_PREVIOUS_SHA" HEAD -- .`. Exit 0 skips. No previous deploy, or an SHA outside the shallow clone, builds. Checked locally for all five cases
- [x] 3. Push `ci/path-filters`, open the PR (it runs every job once because it edits `ci.yml`), merge, then confirm on the next PR that only the touched jobs and deploys run. Merged as #7; confirmed on #8 (mobile only: Mobile ran, the rest skipped) and #9 (Frontend skipped)
- [x] 4. **Deploy after CI passes.** Deploy from GitHub Actions after `CI result` (`vercel pull`, `vercel build`, `vercel deploy --prebuilt [--prod]`) and turn off Vercel's Git auto-deploys. Needs `VERCEL_TOKEN`, `VERCEL_ORG_ID` and per-project IDs as GitHub secrets (owner action). Built in `vercel-deploy.yml` + `deploy-*` jobs in `ci.yml`; production only (Git deploys off for `main`); PRs never get the token (a same-repository PR's build code could read it); each deploy is staged then promoted, so a rollback never leaves later releases unassigned; IDs are repository variables, `VERCEL_TOKEN` the only secret; folder-only filters so a ci.yml or backend change does not redeploy other apps
- [ ] 5. **Protect `main`.** Require PRs and the `CI result` check, block force pushes
- [ ] 6. **Migrations as their own step.** `prisma migrate deploy` against production before the API deploy, so a failed migration stops the release before new code meets an old schema
- [x] 7. **Smoke check after deploy.** Hit `/api/v1/health` on the new API and load the store home on the new web deploy. Roll back automatically (`vercel rollback` / promote previous) on failure. Live domains for API, store and `haat-web`; none for the admin, whose only domain is behind Vercel login
- [ ] 8. **Cache Playwright browsers** (`~/.cache/ms-playwright`, keyed by the Playwright version; still run `install-deps`). Saves about 1 minute per web run
- [ ] 9. **Split the web job**: fast checks (typecheck, lint, unit) and e2e as two parallel jobs, so lint errors show in about 2 minutes, not 10
- [ ] 10. **Split backend unit and integration** into two jobs. Unit needs no Postgres service
- [ ] 11. **Shard Playwright** across 2-3 runners (`--shard=i/n`, merge reports) once e2e passes about 15 minutes
- [x] 12. **Dependabot** (`.github/dependabot.yml`): weekly PRs on Monday 06:00 IST per app folder plus GitHub Actions, minor and patch grouped, Prisma and Next/React kept in step, Expo SDK packages left to `npx expo install --fix`. `dependabot-automerge.yml` squash-merges a patch or minor Dependabot PR after its CI run passes (only the commit CI tested); majors and failing PRs stay open for the owner. Every package Expo SDK 57 pins (Babel, Jest, eslint-config-expo, React types, TypeScript, Metro) is ignored for mobile, and mobile CI now bundles the app (`expo install --check`, `expo export`): on 2026-11-30 Babel 8 passed typecheck, lint and Jest yet broke the bundle. Vercel skips `dependabot/**` branches, which had used up the Hobby plan's 100 deployments a day Such a merge is made with `GITHUB_TOKEN`, which does not start CI on `main`, so it reaches production with the next ordinary merge. Security alerts and updates are on in the repo settings
- [ ] 13. **Pin GitHub Actions to commit SHAs** instead of `@vN` tags, kept fresh by Dependabot
- [ ] 14. **Dependency audit job** (non-blocking): `pnpm audit --prod` per pnpm app, `yarn npm audit` for mobile
- [ ] 15. **Secret scanning on push**: turn on GitHub push protection alongside GitGuardian on PRs
- [ ] 16. **Reports as artifacts**: Playwright traces on failure (done) plus backend coverage
- [ ] 17. **One PR comment with preview links** per app, or "skipped" when the folder did not change
- [ ] 18. **Nightly full run on `main`** (`schedule:` trigger, ignoring path filters) to catch a filter that is too narrow and drift in outside services

Suggested order: 3, 5, 4 + 7, 8, 9, then the rest as needed (11 and 14 can wait).

## Phase 23 — GroLo India brand (ADR 0010, [brand/](brand/README.md))

Front end only. IDs, slug, project names, the mobile display name and the backend keep "Haat".

- [x] 1. Logo and icons: masters in `docs/brand/`, a `Logo` component per app, favicons, apple icons, mobile app icon, adaptive icon and splash. Browser tab titles say GroLo. Web: header sign, new footer, sign-in cards (brown on cream / cream on wood). Portal: sidebar, topbar, login, vendor signup. App: home header, sign-in mark. The Next.js starter SVGs in `web/public/` are removed
- [x] 2. Copy: "Haat coins", "Haat support", "on Haat" and the like say GroLo in web, frontend and mobile, comments included. Still "Haat" on purpose: `mobile/app.json` (display name and permission prompts), the web `applicationName`, the `X-Haat-*` headers, cookies and storage keys, the seeded "Haat Store" and test password, and everything the backend sends (emails, WhatsApp, PDFs)
- [x] 3. Superseded by Phase 24: web and mobile both moved to the blue theme
- [x] 4. Copy, store names and codes say GroLo everywhere the customer sees them (Phase 24). Still "haat" on purpose: slug `haat`, `X-Haat-*` headers, `haat_*` cookies, storage keys, app IDs, seeded `@haat.local` test logins

## Phase 24 — Blue theme and GroLo codes (ADR 0011, 2026-12-02)

Two sessions in one tree (web and mobile), split in [design/WORKSTREAMS.md](design/WORKSTREAMS.md).

- [x] Shared kit: [DESIGN.md](DESIGN.md), [design/README.md](design/README.md), `design/tokens.json` (with `mobileMapping`), blue logo set in `brand/`, ADR 0011 accepted
- [x] Web: blue `@theme` tokens, every page restyled, line-art decor, app-style phone header (logo with tagline, notification bell, location card, soft search), taller floating basket, `/about` page with the Icons8 credit
- [x] Mobile: blue theme, Baloo 2 + Mukta, decor and motion, floating basket (64 x 48), About screen with the Icons8 credit ([design/mobile-notes.md](design/mobile-notes.md))
- [x] Backend: emails, invoice PDF and Excel in navy; GroLo in customer messages; data migrations `20261202000000` to `20261202040000` (blue placeholder images, store names, coupon `GROLO50`, referral codes `GROLO....` with old `HAAT` codes still accepted, support address); new order numbers start `GL` (old ones keep `HT`)
- [x] Checked: backend unit 177 + integration 190, web unit 113 + quick e2e 110, mobile 58; CI green and deployed 2026-12-02
- [ ] Admin portal (`frontend/`) still yellow; migrate later
- [ ] Typesense key mismatch locally (HTTP 401): recreate the container with `docker compose --env-file backend/.env up -d --force-recreate typesense`, then `pnpm search:reindex`. Search falls back to Postgres meanwhile

## Phase 25 — Web SEO and loading order ([SEO-PLAN.md](SEO-PLAN.md), 2026-12-03)

- [x] Line-art decoration mounts after load + idle, fades in, skipped on Data Saver, served at source size
- [x] `/category/[slug]` landing pages with breadcrumb JSON-LD and sub-category links; old `/products?category=` URLs 308 there; sitemap and every link moved
- [x] `priority` on images replaced with `loading="eager"` + `fetchPriority="high"`
- [x] Checked: web typecheck, lint, unit 115, build, e2e 114 (quick layout)
- [ ] Custom GroLo domain: set `SITE_URL`, Search Console, Bing (steps in SEO-PLAN.md §4)
- [ ] Google Business Profile, directory listings, reviews (SEO-PLAN.md §5)

## Handoff — where the work stopped (2026-12-02)

Phase 24 is done and live (web https://haat-store-omega.vercel.app, mobile web https://haat-web.vercel.app,
API https://haat-api7.vercel.app). Production and dev share one database, so data migrations applied
locally are already live. Open: the admin portal theme, the Typesense key, and a real support
address in admin Settings (`support@grolo.local` is a placeholder). Older notes below.

## Handoff — 2026-11-30

Continue in a new chat from here. Read this section, then Phase 21 and 22. The owner installed the `karpathy-guidelines` skill (user level) and wants it used: state assumptions, keep changes minimal and surgical, define a check for each step.

**History so far**
- `/init`: CLAUDE.md rewritten (paths, backend layout, CI, agent hooks, web store notes).
- Customer web store `web/` planned and built in parts, one PR each, squash-merged so `main` stays clean (GitGuardian flagged test passwords in branch history once; fixed with Postgres trust auth and a random seed admin password):
  - Parts 1-4 are on `main`: #2, #4, #5, #6 (part 4, merged 2026-11-30 as 94b394f after the e2e shop-hours fix).
  - Part 5 is on `main` (#10); the store is live (part 6).
- 2026-11-30: #7 CI path filters and deploy skips (Phase 22 items 1-3), #8 mobile UPI amount still due, #9 no emoji in code (ADR 0009; docs keep their emoji, the owner's call).
- Owner decisions: separate `web/` folder; red-and-cream market-stall palette for the web store only (app and admin keep DESIGN.md); tests use only the local Docker Postgres (`haat_test?schema=web_e2e`) and Mailpit, never Neon; a new Vercel project for the store on a `*.vercel.app` domain for now; merging PRs is allowed; **stop after each phase's PR merges and wait for the owner's OK before the next phase**.
- CI/CD review: Phase 22 written; items 1-3 on `main`.
- Vercel: `haat-web` (https://haat-web.vercel.app) is the Expo web export of `mobile/` and is live; the API is https://haat-api7.vercel.app. The new store is not deployed yet.

**Next steps, in order**
1. The web store is complete and live (Phase 21 done). Follow-ups are the "Later" items under part 5.
2. Phase 22 in the suggested order: 5 (protect `main`, require `CI result`; owner setting), 4 + 7 (needs `VERCEL_TOKEN`, `VERCEL_ORG_ID` and per-project IDs as GitHub secrets), 8, 9.
3. Add the store to the URL table in `docs/DEPLOYMENT.md` once the owner's uncommitted edits there are in.

**Open issues found on the way**
- Mobile checks cannot run locally on Node 26 (no Corepack for Yarn 4, and `mobile/node_modules` is not installed); CI's Mobile job is the check.
- Fixed (#8): mobile asked for the full `payable` in UPI links and "pay at the shop" copy (`pickup-card.tsx`, `upi-first-card.tsx`). Both now use `amountDue` in `mobile/src/lib/upi.ts` (copy of `web/lib/orders.ts`).
- `docs/DEPLOYMENT.md` has the owner's uncommitted edits; leave it, and `docs/DEPLOYMENT_COST.md`, `docs/cost.md`, `.codex/config.toml`, `web/public/`, `web/app/favicon.ico`, out of commits.

## TODO

- [ ] Live API: `GET /` alone returns 500 `FUNCTION_INVOCATION_FAILED` (every other unknown path is a JSON 404, and `/` is a 404 locally). Likely Vercel's Express preset picking `src/app.ts`, which exports a factory, as an entry for `/`. Harmless (nothing calls the bare root); check on a preview before changing the `haat-api` framework setting
- [x] No emoji (ADR 0009): rating `★` replaced by Lucide `Star` with screen-reader text (web listing filter and product reviews, mobile review bars) or words (mobile filter chips), seed and smoke output says `ok` / `FAIL`; docs keep their emoji (owner's call); rule added to AGENTS.md rule 10 and DESIGN.md §7. Lucide stays; Icons8 SVGs only where Lucide has no fit
- [ ] Pickup sweep on Vercel Hobby runs once a day with the daily cron: point an external cron (or Vercel Pro) at `/api/v1/cron/pickups` every 10-15 minutes, with the `CRON_SECRET` bearer

- [x] **Redis (Upstash)**, ADR 0002:
  - [x] `infra/cache`: Upstash and memory drivers, fail-open `tryCache` with a breaker, version-keyed `cached()`; `/health` cache status, `/admin/health/deep` ping
  - [x] shared rate limits for auth, refresh, suggestions and orders; per-account login lockout; OTP resend throttle (Postgres)
  - [x] `Idempotency-Key` on `POST /orders` (Postgres unique index), sent by the app; `CronRun` single-run guard for the daily job
  - [x] instant refusal of blocked admins and vendor staff; vendor trading status cached
  - [x] cached settings, categories, brands, banners, active shop list and road distances, bumped on admin and vendor edits
  - [x] local Redis + REST proxy in `docker-compose.yml`
- [ ] Redis rollout: recreate the Upstash database in Singapore (`ap-southeast-1`; the current one is in Mumbai), add both keys to the API's Vercel project, run `pnpm db:deploy` for the new migration
- [ ] Later: cache home product rails keyed by the set of nearby shops; durable background notifications (`waitUntil` or QStash); trending searches in Redis (Phase 20)
- [ ] Switch the live API to a fresh production database before real use (the live site uses the dev database and public test accounts)
- [ ] Render/AWS deployment config
