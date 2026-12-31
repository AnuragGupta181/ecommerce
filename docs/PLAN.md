# Haat: Master Build Plan

> Living document. Finished phases are kept as one line each; the detail lives in the linked docs, the ADRs and git history. Only open work keeps its checkboxes.
> Last updated: 2026-12-03. Test logins: [TEST_ACCOUNTS.md](TEST_ACCOUNTS.md).
> **Live on Vercel:** API https://haat-api7.vercel.app, admin and shop portal https://haat-admin7.vercel.app, web store https://haat-store-omega.vercel.app, mobile web export https://haat-web.vercel.app.

Legend: `[x]` done, `[~]` in progress, `[ ]` todo.

The admin portal (`frontend/`) stays on the yellow theme for good. It is not part of the blue theme work, so there is nothing to migrate.

---

## Done

| Phase | What shipped | Detail |
|---|---|---|
| 0 to 3 | Foundation, backend core, commerce (cart, pricing, coupons, coins, referrals, orders) and operations (riders, notifications, reviews, banners, settings, uploads, dashboard stats) | [ARCHITECTURE.md](ARCHITECTURE.md), [API.md](API.md) |
| 4 | Admin dashboard (Next.js): every catalog, order, rider, customer, coupon, banner, review and settings screen | [ARCHITECTURE.md](ARCHITECTURE.md) §4 |
| 5 | Mobile app (Expo): browse, search, product, cart, checkout, orders, account, referrals, reviews | [DESIGN.md](DESIGN.md) |
| 6 | Quality: backend unit and integration tests, type-check and lint for all apps, root smoke script | [TESTING.md](TESTING.md) |
| 8 (voice) | On-device voice search in the app, search-term cleanup in the backend | PRD §5.6 |
| Marketplace 8 to 11 | Vendors, shops, per-shop stock, per-km delivery, single-shop cart, subscriptions, tickets, chat, PDFs, payouts, Excel reports, counter bills | [MARKETPLACE.md](MARKETPLACE.md) |
| Marketplace 12 to 14 | Vendor and super-admin portal, mobile location and shop offers, plans, tickets and chat, tests and docs | [MARKETPLACE.md](MARKETPLACE.md) |
| 15 | Performance: API and portal in `sin1`, same-origin API for the web app, cached settings and categories, skeleton loaders | [DEPLOYMENT.md](DEPLOYMENT.md) |
| 16 | Backend structure refactor, agent guardrails, Redis (Upstash) and Typesense layers, TypeScript 7 for the backend | [ADR 0001](adr/0001-backend-feature-structure.md), [ADR 0002](adr/0002-redis-upstash.md) |
| 17 | Stock batches, expiry, cost and batch offer prices | [ADR 0003](adr/0003-stock-batches.md) |
| 18 | Counter POS: loose goods, GST, offline queue, shifts, returns, owner PIN, hardware printing | [ADR 0005](adr/0005-counter-pos.md) |
| 19 | Customer trust and shop memberships (pay-later risk, customer tags, counter and online memberships) | [ADR 0006](adr/0006-customer-trust-and-membership.md) |
| 20 | Smart search: AI tagging, Typesense, Redis keys, app, admin and vendor search; production env and the `TYPESENSE_API_KEY` are set on Vercel | [ADR 0007](adr/0007-smart-search-typesense-ai.md) |
| 21 | Customer web store `web/`: catalog, basket, checkout, orders, account, memberships, plans, chat, tickets; live | [WEB.md](WEB.md), [ADR 0008](adr/0008-customer-web-store.md) |
| 23 | GroLo India brand: logo, icons, copy, store names and codes | [ADR 0010](adr/0010-grolo-brand.md), [brand/](brand/README.md) |
| 24 | Blue theme for web and mobile, GroLo codes, navy emails and PDFs | [ADR 0011](adr/0011-blue-theme.md), [DESIGN.md](DESIGN.md) |
| 25 | Web SEO and loading order: deferred decoration, `/category/[slug]` pages, eager hero images | [SEO-PLAN.md](SEO-PLAN.md) |

The old single-branch plan (`branch_management_plan.md`) was replaced by the marketplace model, where vendors own the branches. Its unfinished tasks (branch context header, mobile branch store, admin branch pages) were dropped, not postponed.

## Open work

### Security: full-page Cloudflare challenge (TOP PRIORITY, domain ready)

Owner decision 2026-12-14: the admin portal (`frontend/`) and the Expo web export (`mobile/`,
`haat-web`) get Cloudflare's own full-page "Verify you are human" challenge in front of every page,
so a leaked public link cannot be scraped or flooded. The customer web store (`web/`) is **not**
included; it keeps its form-level Turnstile and Vercel Firewall rules. SEO does not matter for these
two apps. The domain now exists: `groloindia.com`, on Cloudflare since 2026-12-30. Design and steps:
[RATE_LIMITING.md §1c](RATE_LIMITING.md#1c-full-page-cloudflare-challenge-admin-and-expo-web-planned).

- [x] Domain bought and added to Cloudflare: `groloindia.com` (nameservers checked 2026-12-31)
- [ ] Custom subdomains on Vercel for `haat-admin` and `haat-web`, DNS records proxied (orange cloud) in Cloudflare
- [ ] Cloudflare WAF custom rule: Managed Challenge on those two hostnames, skipping `/api/*`; Challenge Passage 24 hours
- [ ] Cloudflare rate limiting rule on the same hostnames: 100 requests per 10 s per IP, then block
- [ ] Lock the old `*.vercel.app` links so the challenge cannot be bypassed
- [ ] Smoke check bypass for the deploy workflow, update `ci.yml` smoke URLs
- [ ] Verify in a browser and with curl, then update RATE_LIMITING.md, DEPLOYMENT.md and the live links above

### Quality (manual checks)

- [ ] Mobile: first run on an Android emulator or device (fonts, splash, onboarding, API reachability via LAN IP) and a manual pass of every flow against the seeded API
- [ ] Mobile voice search: walk the manual QA matrix on a physical Android device (grant, deny, deny permanently, Hindi, aeroplane mode, no on-device model) and confirm `/api/v1/products/trending-searches` stays clean afterwards
- [ ] Admin UI click-through against a running API (login, CRUD, order status, rider assignment)
- [ ] Mobile typed routes: run `yarn start` once so `.expo/types` is generated, then `yarn typecheck`

### Deployment

- [ ] **Live site down since 29 Dec 2026:** the Neon Free quota ran out (about 110 of 100 CU-hours). Upgrade to Launch or wait for the reset on 1 Jan, then find what keeps the database awake
- [ ] `/api/v1/health` checks the database (it said `ok` during that outage)
- [ ] Seed mode that creates only the admin and settings (`--catalog-only` still adds demo shops)
- [ ] Separate production, staging and local databases, credentials and test data before the first real order ([AWS.md](AWS.md) §4)
- [ ] Mobile: use `https://api.groloindia.com` from the first store release and add a minimum-version check
- [x] Hosting decided (2026-12-31): Vercel Pro and Neon Launch now, AWS later ([DEPLOYMENT_COST.md](DEPLOYMENT_COST.md) §2, [ADR 0012](adr/0012-aws-hosting-terraform.md))
- [ ] Upgrade Neon to Launch: scale-to-zero on, autoscaling capped at 1 CU, spending alert
- [ ] Upgrade Vercel to Pro: one seat, on-demand budget about $10. Hobby is already over its CPU limit and does not allow business use
- [ ] **Later:** AWS move, phases 0 to 4 in [AWS.md](AWS.md) (domain ready: `groloindia.com`). Phase 1 is written on the branch `feat/aws-phase-1`, not merged. The Docker, Terraform, `infra/**`, health check, seed mode, version check and `CF-Connecting-IP` items in this list are done there
- [ ] App email from `@groloindia.com`: add the provider's DKIM records first, because the domain's DMARC policy is `reject` ([AWS.md](AWS.md) §3)
- [ ] Dockerfiles for backend, web and frontend, and a production compose file (AWS phase 1)
- [ ] Web: read the shopper's IP from `CF-Connecting-IP` before moving behind Cloudflare (AWS phase 1)
- [ ] EAS build profiles for mobile
- [ ] Owner approves adding `infra/**` to the write allow list in `.cursor/hooks/policy.json`
- [ ] Terraform for staging and production, with sizes as variables ([AWS.md](AWS.md) §5)
- [ ] GitHub Actions: Terraform `fmt`, `validate` and `plan` on pull requests, and an AWS deploy workflow to replace `vercel-deploy.yml`
- [ ] Expo web build: move it to the AWS server or retire it
- [ ] Switch the live API to the new `grolo-india` Neon database: only the admin, settings and a clean catalogue, then a full test on the `launch-test` branch, then `production` ([DEPLOYMENT.md](DEPLOYMENT.md) §0a)
- [ ] Clean the catalogue before that: real photos, better descriptions, Hindi and Hinglish tags, and no wrong details such as a warranty on rice
- [ ] Pickup sweep: on Vercel Hobby it runs once a day with the daily cron. Point an external cron (or Vercel Pro) at `/api/v1/cron/pickups` every 10 to 15 minutes, with the `CRON_SECRET` bearer
- [ ] Live API: `GET /` alone returns 500 `FUNCTION_INVOCATION_FAILED` (every other unknown path is a JSON 404, and `/` is a 404 locally). Likely Vercel's Express preset picking `src/app.ts`, which exports a factory, as an entry for `/`. Harmless (nothing calls the bare root); check on a preview before changing the `haat-api` framework setting
- [x] Real support address (`support@groloindia.com`), company details in the web footer and both About pages
- [ ] Typesense key mismatch locally (HTTP 401): recreate the container with `docker compose --env-file backend/.env up -d --force-recreate typesense`, then `pnpm search:reindex`. Search falls back to Postgres meanwhile

### Backend and product follow-ups

- [ ] Fastify 5: deferred, staying on Express 5 for now (the migration plan was removed from the repo; see git history, PR 10)
- [ ] Counter bills default to the batch price instead of the listing price
- [ ] Stock Phase 6 (optional): suppliers and purchase entry, invoice photo, physical stock count, batch reports
- [ ] Counter returns of a bill paid from a membership refund to the membership
- [ ] Auto-cancel unpaid UPI-first deliveries like pickups
- [ ] Cache home product rails keyed by the set of nearby shops; durable background notifications (`waitUntil` or QStash)
- [ ] Web: a guest who taps a membership plan signs in and comes back to the shop page, but has to tap the plan again (needs a `membership` pending intent)
- [ ] Web: the customer ticket detail has `orderId` but no order number, so the ticket links "View the order" rather than "Order #..."

### SEO (web)

- [ ] Custom GroLo domain: set `SITE_URL`, Search Console, Bing (steps in SEO-PLAN.md §4)
- [ ] Google Business Profile, directory listings, reviews (SEO-PLAN.md §5)

## Phase 22: CI/CD, run and deploy only what changed

Done: path filters with a single `CI result` check, per-app deploy skips, deploy from Actions after CI passes (staged, promoted, smoke-tested, rolled back on failure), Dependabot with auto-merge of patch and minor PRs, Playwright browser cache, and a nightly full web layout run. How it works: [CLAUDE.md](../CLAUDE.md) (CI section) and [DEPLOYMENT.md](DEPLOYMENT.md).

Decided against: sharding Playwright across runners. Each shard repeats about 1.5 minutes of setup and build, which costs more Actions minutes than it saves (reasoning in [WEB.md](WEB.md) §4).

Still open, in a suggested order (5, 6, 9, then the rest as needed):

- [ ] 5. **Protect `main`.** Require PRs and the `CI result` check, block force pushes (GitHub reports `main` as not protected)
- [ ] 6. **Migrations as their own step.** `prisma migrate deploy` against production before the API deploy, so a failed migration stops the release before new code meets an old schema
- [ ] 9. **Split the web job**: fast checks (typecheck, lint, unit) and e2e as two parallel jobs, so lint errors show in about 2 minutes, not 10
- [ ] 10. **Split backend unit and integration** into two jobs. Unit needs no Postgres service
- [ ] 13. **Pin GitHub Actions to commit SHAs** instead of `@vN` tags, kept fresh by Dependabot
- [ ] 14. **Dependency audit job** (non-blocking): `pnpm audit --prod` per pnpm app, `yarn npm audit` for mobile
- [ ] 15. **Secret scanning on push**: turn on GitHub push protection alongside GitGuardian on PRs
- [ ] 16. **Reports as artifacts**: backend coverage (Playwright traces on failure already exist)
- [ ] 17. **One PR comment with preview links** per app, or "skipped" when the folder did not change

## Multiple product photos (2026-12-06)

- [x] Admin and vendor portals: one photo manager (`frontend/components/products/photo-manager.tsx`). Pick one or many files or drop them, drag or arrow to reorder, "Make cover", remove, or paste a link. Up to 10 photos, the first is the cover. Uploads go one by one through the existing single-file upload endpoints (Cloudinary in use).
- [x] Vendors edit photos of products their shop created (`/vendor/stock/products/[id]`, `PATCH /vendor/products/:id`); catalog products stay read-only for them.
- [x] Web: hover zoom with a mouse, swipe on touch, full-screen viewer with click-to-zoom and arrow keys (`web/components/product/gallery.tsx`, `lightbox.tsx`).
- [x] Mobile: tap opens a full-screen viewer with swipe, pinch and double-tap zoom (`mobile/src/components/product/photo-viewer.tsx`, `zoomable-image.tsx`).
- [x] Seed: 12 home-page products got extra angles (Wikimedia Commons, credited in [CREDITS.md](CREDITS.md)). `pnpm db:sync-photos --apply` copies them to a database seeded earlier and never overwrites photos changed in a portal.
- Photos are the same for every variant (owner decision: no per-colour photos).

## Handoff (2026-12-03)

All phases above are live. Production and dev share one database, so data migrations applied locally are already live. To redeploy every app without a code change, run `gh workflow run CI --ref main` ([DEPLOYMENT.md](DEPLOYMENT.md)).

Standing owner decisions:

- Commit straight to `main` unless asked otherwise; stop after each phase and wait for the owner's OK.
- Tests use only the local Docker Postgres (`haat_test?schema=web_e2e` for web e2e) and Mailpit, never Neon.
- Admin portal (`frontend/`) stays yellow; web and mobile are blue.
- Mobile checks cannot run locally without Corepack (Yarn 4); CI's Mobile job is the check. Locally use `npx eslint .` and `npx tsc --noEmit`.
- Keep `.codex/config.toml` out of commits.
