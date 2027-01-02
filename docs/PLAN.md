# Haat: Master Build Plan

> Living document. Finished phases are kept as one line each; the detail lives in the linked docs, the ADRs and git history. Only open work keeps its checkboxes.
> Last updated: 2027-01-02. New computer or new chat: read [HANDOFF.md](HANDOFF.md) first. **Start with the [launch checklist](#launch-checklist-work-through-it-in-order).** Test logins: [TEST_ACCOUNTS.md](TEST_ACCOUNTS.md).
> **Live on Vercel:** web store https://groloindia.com, admin and shop portal https://admin.groloindia.com, API https://api.groloindia.com (the old `.vercel.app` links still work), mobile web export https://app.groloindia.com. Staging, for checking new work first: [DEPLOYMENT.md](DEPLOYMENT.md) §0c.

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

### Launch checklist (work through it in order)

Added 2026-12-31. **Owner** means only the owner can do it: accounts, cards, documents. **Dev** means code or setup.
Never put passwords, API keys, PAN or TAN in this file: the repository is public.

**Done so far**

- [x] New Neon project `grolo-india` (Singapore) linked to `backend/`, with tables, 20 categories and 26 products. The live API used its `launch-test` branch from 2026-12-31 and uses `production` since 2027-01-02
- [x] Company details, GSTIN, WebP uploads and the bigger logo merged. Web store and API deployed 2026-12-31
- [x] All four Vercel projects moved to the `khaira-digital` team (Pro trial until 2027-01-14), GitHub `VERCEL_ORG_ID` and `VERCEL_TOKEN` updated, and all four apps live on the current `main` (2026-12-31)
- [x] Resend account, with `mail.groloindia.com` verified for sending. DNS records are in Cloudflare
- [x] `admin@groloindia.com` created as an alias of the support mailbox
- [x] Email code at sign-up (web and app), and one template folder for every email ([EMAILS.md](EMAILS.md)). Deployed and working live since 2026-12-31
- [x] Live API email settings switched to Resend. A sign-up code was delivered to Resend's test address on 2026-12-31

**Fix before launch** (found in the live API logs, 2026-12-31)

- [x] Request logs held credentials: Vercel tokens, the store-to-API secret and rider links. Fixed and checked in the live logs on 2026-12-31
- [x] `EmailVerification` migration applied to the new database, on both branches (2026-12-31). Deploys do not run migrations, so run each new one on both branches first
- [ ] Update `tests/smoke/run.mjs` for the sign-up code (the folder is outside the agents' write list)
- [x] `WEB_PROXY_SECRET` changed on `haat-api` and `haat-store` together, because old logs contained it (2027-01-01)
- [ ] Meta's crawler (Facebook, WhatsApp) opens the store home page about once a minute, and `/home` queries the database each time. That can keep Neon awake all day, about Rs 1,800 a month instead of Rs 1,100. Limit that crawler in the Vercel Firewall without breaking link previews, cache the guest home feed, then compare Neon compute hours
- [ ] The Redis cache (Upstash) sometimes misses its 300 ms limit, so `/health` shows `degraded` and the API reads Postgres instead. Check again on the new database, then its region and response times, before changing the limit
- [x] GitHub deploys go live by themselves again: `vercel promote` now names the team with `--scope` (2026-12-31)

**Step 1. Accounts and plans**

- [x] Card added to the `khaira-digital` Vercel team (seen 2027-01-01). The Pro trial ends on 2027-01-14 and then becomes paid Pro, $20 a month, by itself. One developer seat; viewers are free
- [ ] Owner, **pending until paid Pro starts (about 2027-01-14)**, because the trial does not offer it: in Vercel Billing, turn on Flat Rate CDN ("Included with Pro") and a $20 spending alert. Leave "Pause production deployments" off unless the site may go down at the limit. Steps: [DEPLOYMENT.md](DEPLOYMENT.md) §0b
- [ ] Owner: upgrade the new Neon organization to Launch before real customers
- [ ] Owner: Razorpay account. Test mode works before KYC
- [ ] Owner: Meta app and business verification for WhatsApp, with a phone number that is not used on WhatsApp
- [ ] Owner: two-step login on GoDaddy, Cloudflare, Neon, Vercel and GitHub

**Step 2. Finish the new database** ([DEPLOYMENT.md](DEPLOYMENT.md) §0a)

- [ ] Owner: WhatsApp number for order alerts. It can be added later in the admin settings
- [x] `db:seed --admin-only` brought over from `feat/aws-phase-1`; admin and settings created (2026-12-31)
- [x] Owner: admin password set with "Forgot password" on the admin portal (2027-01-01)
- [ ] Dev: after the old database's limit resets on 1 January, look there for real products or photos the owner added, and copy only those
- [x] Launch catalogue checked in both branches: it matches `catalog-grocery.json`, every photo loads, none is from Wikipedia. Three weak photos replaced (2026-12-31)
- [x] Vercel Blob for photos ([ADR 0014](adr/0014-product-photos-vercel-blob.md), 2027-01-01): store created, 26 photos copied, links updated on both branches and in the JSON, web store resizes Blob photos
- [ ] Owner, after that: upload one photo in the admin portal and check it on the store
- [ ] Dev: photos for the 20 categories, if the owner wants them
- [ ] Dev, after the Neon upgrade: 7-day history, daily snapshots, autoscaling capped at 1 CU, spending alert. Also a regular `pg_dump` kept outside Neon

**Step 3. Email**

- [ ] Owner: sign up on the live store with a Gmail address. The API flow is tested, the store page is not: its security check blocks automated browsers
- [ ] Dev: after the deploy, test the sign-up and reset emails with Gmail and Outlook
- [x] Decided 2027-01-01: stay on Resend Free for the initial phase. It stops at 100 emails a day, about 10 orders, and then sign-up codes stop too
- [ ] Owner: watch Resend's daily usage. At about 70 emails a day, move to Amazon SES (about $0.10 per 1,000) or Resend Pro ($20 a month). Apply for SES early, because AWS must approve it. Comparison and steps: [EMAILS.md](EMAILS.md#other-providers)

**Step 4. Payments** (design: [ADR 0013](adr/0013-online-payments-razorpay.md); built in its own chat and branch)

- [x] Decided 2026-12-31: Razorpay. Changed 2027-01-01: the company collects everything and pays shops by payout; Route comes last, because Razorpay asks for Rs 40 lakh turnover
- [x] First version of the backend for orders, on the branch `feat/razorpay-payments` (pushed, not merged, not tried against Razorpay)
- [ ] **Dev: correct that code, after the return policy is built** (owner, 2027-01-02). It is older than the final return rules of 2027-01-02. The list is "Code to correct" in [RAZORPAY.md](RAZORPAY.md), which also has all decisions and next steps
- [ ] Owner: ask Razorpay and the CA the questions under "Before going live" in [RAZORPAY.md](RAZORPAY.md)

- [ ] Dev: Razorpay in test mode for the API, web store and app, with a Turnstile check on starting a payment ([RATE_LIMITING.md](RATE_LIMITING.md) §1b), sending the ready `payment_received`, `payment_failed` and `refund_issued` emails from its webhook. No gateway exists today: customers pay by cash or UPI on delivery, at the shop, or to the shop's UPI
- [ ] Owner: Razorpay KYC, then live keys. The fee is 2% plus GST on the fee

**Step 5. Food licence and tax**

- [ ] Owner: get the FSSAI number, and confirm with FSSAI or a CA whether the platform needs a Central licence
- [ ] Dev: FSSAI number at shop sign-up, on shop and product pages, on bills, and the platform's own in the footer. Food shops cannot be approved without one
- [x] GST on online orders (2027-01-01): a default rate and HSN per category, a "GST to check" list for products, GST saved on every order line, and a tax invoice, bill of supply or bill by the shop's GST type
- [x] Shops without a GSTIN: GST enrolment number asked at sign-up and needed for approval; they and composition shops deliver only inside their own state
- [ ] Owner: confirm GST rates with a CA. Dev: set them on categories, then on the catalogue, where every product is unset today. Until then a registered shop's online invoice stays a plain one
- [ ] Owner, ask the CA: GST on the delivery fee and who pays it; GST on our commission; TCS once we collect payments; whether shops selling only GST-free goods need an enrolment number; whether orders need one invoice series per shop, and the 16-character limit on bill numbers (counter numbers such as `SHARMA/2026-27/000123` are longer)

**Step 6. Hosting and domain**

- [x] `groloindia.com` (store), `admin.` and `api.` connected; `SITE_URL`, `PORTAL_URL`, `PUBLIC_URL`, `CORS_ORIGINS` and Turnstile set (2027-01-01)
- [ ] Dev: Search Console and Bing, and redirect the old store link to the new domain ([SEO-PLAN.md](SEO-PLAN.md) §4)
- [ ] Dev: run the pickup sweep (`/api/v1/cron/pickups`) every 10 to 15 minutes. Vercel Pro allows it; Hobby runs jobs once a day. Check its effect on Neon cost, because it keeps the database awake
- [ ] Dev: lower the Vercel on-demand budget to about $10

**Step 7. Test, then open**

- [x] `launch-test` Neon branch created and the live API pointed at it (2026-12-31)
- [ ] Owner: test everything by hand: sign-up, shop approval, listing products, order, payment, delivery, cancel and refund
- [x] The live API switched to the clean `production` branch (2027-01-02), earlier than planned because shops enter real products now
- [x] Staging sites on `launch-test`, and a "Release to production" button ([DEPLOYMENT.md](DEPLOYMENT.md) §0c)
- [x] First release with the button: this line itself went to `main` that way (2027-01-02, documents only, so no deploy)
- [ ] Owner: open the staging store in a browser after the Vercel login; its bot check stops automated tests there
- [ ] Dev: fix what fails on staging, then release
- [ ] Owner: check that no test shop, user or order is visible, then open to customers

**After launch**

- [ ] WhatsApp alerts through approved message templates. The code sends plain text only, which Meta allows only within 24 hours of the customer's last message
- [ ] Mobile OTP by SMS or WhatsApp
- [ ] Android and iOS store releases

### Security: full-page Cloudflare challenge (TOP PRIORITY, domain ready)

Owner decision 2026-12-14: the admin portal (`frontend/`) and the Expo web export (`mobile/`,
`haat-web`) get Cloudflare's own full-page "Verify you are human" challenge in front of every page,
so a leaked public link cannot be scraped or flooded. The customer web store (`web/`) is **not**
included; it keeps its form-level Turnstile and Vercel Firewall rules. SEO does not matter for these
two apps. The domain now exists: `groloindia.com`, on Cloudflare since 2026-12-30. Design and steps:
[RATE_LIMITING.md §1c](RATE_LIMITING.md#1c-full-page-cloudflare-challenge-admin-and-expo-web-planned).

- [x] Domain bought and added to Cloudflare: `groloindia.com` (nameservers checked 2026-12-31)
- [x] `admin.groloindia.com` (haat-admin) and `app.groloindia.com` (haat-web), proxied, SSL/TLS Full (strict) (2027-01-01)
- [x] Managed Challenge on both hosts except `/api/*`, Challenge Passage 24 hours, 100 requests per 10 s per IP
- [x] Turnstile on the portal's sign in, shop sign-up and forgot password, and on placing an order in the store
- [x] API address kept out of the browser: Expo web calls its own `/api`, invoice links open through the store
- [x] Old `.vercel.app` links of both apps redirect to the new hosts; Expo web smoke URL updated
- [ ] Optional: secret header from Cloudflare checked by the Vercel Firewall, so nobody can go around Cloudflare
- [ ] Owner: check by hand in a browser: admin sign in, Expo web, an order in the store, an invoice

### Location: detect it and show nearby shops (check before launch, in a new chat)

Asked by the owner on 2027-01-01. Goal: the store finds the customer's location by itself and shows only shops nearby, and shop
owners can detect their shop's location too. Design: [MARKETPLACE.md](MARKETPLACE.md) §4.

How it works today (read from the code, not tested on a device):

- **Customer, web and app:** location is read only after the customer taps the detect button in the location picker. It is not automatic.
- **Nearby shops:** the API lists active branches of approved shops, open ones first and then by distance, and leaves out those beyond the branch's `deliveryRadiusKm` (5 km by default). Distance is a straight line times 1.3.
- **Shop owner:** a "Use my location" button in the shop form fills latitude and longitude, or they are typed in. It shows the accuracy, or why it failed, and refuses a fix rougher than 1 km.
- **Areas to pick by hand:** Rath, Gohand, Sarila, Muskara and Hamirpur (`PRESET_AREAS` in `web/lib/geo.ts` and `mobile/src/lib/geo.ts`). A detected place up to 4 km away takes the town's name, up to 15 km "Near" it.
- **Detection:** tries GPS first, then the quicker network fix, and never selects a fix rougher than 5 km by itself. Pincodes come from OpenStreetMap's Nominatim through `/geo` (free, 1 request a second for the whole app, [policy](https://operations.osmfoundation.org/policies/nominatim/)); past launch volume, move to a paid geocoder by adding a driver in `backend/src/integrations/geocode/`.
- **Outside the served areas** (more than 15 km from each town): the picker says we do not deliver there and lists the nearest areas first.
- [x] Owner: set `GEOCODE_USER_AGENT` on `haat-api` to name the store, as OpenStreetMap asks

To do:

- [x] Launch areas named by the owner, and the Bengaluru list replaced (2027-01-01)
- [ ] Test detection on a real phone and a laptop: permission allowed, denied and switched off, and GPS off. Compare the point with a map
- [ ] Test nearby shops with two test shops on staging, one inside and one outside the delivery range: home, search, product page, cart and checkout
- [ ] Before any location is set, the API shows shops from everywhere, with only their minimum delivery fee. Decide if that is right, and check the screen when no shop is nearby
- [x] Decided 2027-01-01: keep the button, no prompt on page load. [web.dev](https://web.dev/articles/permissions-best-practices) reports 12% of unprompted requests allowed on desktop, against 30% after a tap
- [ ] Shop form: test "Use my location" on a phone at the shop (the map pin is planned in the next section)

### Next chat: database search with tags, and maps for shops and addresses

Asked by the owner on 2027-01-01. Parts 1 to 3, and part 4 for the web store and the portal, went live on 2027-01-01. The app part went live in its browser version on 2027-01-02; phones need a new build. Each can ship alone.

**1. Database search reads the search tags**

Why: the live Typesense Cloud cluster is gone (its host name no longer resolves, probably expired credits), so "Reindex all" fails
and every search uses Postgres. Before part 1 that search read only the name, category, brand and the short `Product.tags`, not the 26 sets of
hand-written tags in `ProductSearchProfile`. "chaur" and "चावल" found nothing.

- [x] Fallback also matches the six tag groups in all places that search products: the store list (`buildWhere`) and suggestions in `products.service.ts`, `products.admin.service.ts`, `listings.service.ts`, `branch-stock.service.ts`. Written once in `modules/search/search-postgres.service.ts`
- [x] Match half-typed words ("nimb"), ignore case, and rank a name match above a tag match, misspellings last. Speed: 0.11 to 0.17 s with 5,000 fully tagged products on a laptop
- [x] Integration tests: Hindi, Hinglish, local word, listed misspelling, half word, no match
- [x] Owner: `TYPESENSE_URL` and `TYPESENSE_API_KEY` emptied on `haat-api`, then CI run by hand and all four apps deployed (2027-01-02). The names are still listed on Vercel; an empty value means off
- [ ] Owner: check that the admin Search page now says the index is off, not "Down"

**2. Addresses: fix what is there** (found by reading the code)

- [x] **New delivery address, web and app:** the pin silently started at the area picked in the header, so the distance and fee followed the town centre. Now it is shown as approximate, and saving needs GPS or a tick on "Use this approximate pin". Starting with no pin would not help: checkout then uses the same picked area
- [x] "Update pin to my current location" offers to replace a city, state or pincode that differs from the pin
- [x] `/geo/place` returns the state, and the web address form fills it
- [x] Say when an address is outside the served areas, as the location picker does. Saving may stay allowed; checkout has the final say
- [x] Warn when the typed pincode and the pin are more than 20 km apart (`GET /geo/pincodes/:pincode` gives the pincode's point)
- [x] **Shop branch form** (signup and portal): "Use my location" also fills city, state and pincode when they are empty
- [x] **Shop branch form:** an empty latitude or longitude, and points outside India, are refused in the form and in the API schema
- [ ] Old addresses saved without any pin: checkout silently uses the picked area or another address's pin. Ask for a pin there. Also check whether any live branch has latitude and longitude 0
- [ ] Existing app code to reuse: the app already has the new areas, pincode and "we do not deliver" message (`mobile/src/hooks/use-location.ts`, `location-sheet.tsx`). Owner checks it on `app.groloindia.com`; a phone app needs a new build

**3. Show the shop on a map**

`GET /vendors/:slug` now also returns each branch's address and point, and a pickup order its `shopPoint`. No database change.

- [x] Shop page, web and app, for each branch: show the address and a **Directions** button. Link: `https://www.google.com/maps/dir/?api=1&destination=<lat>,<lng>`. It opens the Google Maps app on a phone and needs no key or billing
- [x] Add `geo` to the shop's schema.org data, so search engines know the place (only for a shop with one branch)
- [x] Web: a small map that loads only after a tap ("Show map"), so the page stays fast. OpenFreeMap ([ADR 0015](adr/0015-maps-openfreemap.md))
- [x] Admin vendor page: the same map, so the admin can check the place before approving a shop. It also warns when the location is missing or outside India
- [x] Same Directions link for pickup orders
- [ ] Try the Directions button on a phone, in the app and on the web store

**4. Choose the exact spot on a map** (shop owner and delivery address)

- [x] Web address form and portal branch form (also shop signup): "Choose on map" opens a map that moves under a fixed pin, then "Confirm this spot". Arrow keys work too. Typing the address and "Use my location" keep working when the map fails (`components/map/spot-picker.tsx` in both apps)
- [x] The branch form asks the owner to stand at the shop door, shows the accuracy of the location and opens the map there to check the pin
- [x] App: "Show map" on the shop screen and "Choose on map" in the address form, full screen (`mobile/src/components/map/`)
- [ ] App: make a new Android build, because the map is a native library, and try both maps on a phone. So far they were tried only in the browser version of the app

**Which map service** (checked online 2027-01-01)

| Need | Google Maps | Free alternative |
|---|---|---|
| Directions link | free, [no key or billing account](https://developers.google.com/maps/architecture/maps-url) | not needed |
| Map on the shop page | Embed API, [unlimited free in India](https://developers.google.com/maps/billing-and-pricing/pricing-india), needs a key | MapLibre with OpenFreeMap |
| Moving map to choose a spot | Dynamic Maps, 70,000 loads a month free, then $2.10 per 1,000 | MapLibre with [OpenFreeMap](https://openfreemap.org): no key, commercial use allowed, no uptime promise |
| Point to address | Geocoding, 70,000 a month free, then $1.50 per 1,000 | what we use now: Nominatim, 1 request a second |

- [x] Owner chose OpenFreeMap on 2027-01-01: no Google account, card or key ([ADR 0015](adr/0015-maps-openfreemap.md))
- [ ] Check the map around Rath, Gohand and Sarila: small-town roads and shops may be missing

### Help: an "i" button that explains hard terms

Asked by the owner on 2027-01-01. Goal: a new admin, shop owner or customer understands every term and setting without asking
anyone. Nothing is built yet: no app has a shared help button or tooltip today.

How it should work:

- A small `Info` icon (Lucide) beside the term. Click or tap opens a short box. Not hover only, because phones have no hover. It opens and closes by keyboard, and screen readers get a name such as "What is commission?"
- Each text says what it is, an example in rupees where money is involved, and, for a setting, what changes when it is turned on or off. Two or three short sentences, simple words
- Only on terms a new person may not know. An icon on every label would be noise
- A warning that matters before acting (a refund, an irreversible step) stays visible on the page, never only behind the icon
- Examples are fixed sample numbers. Real amounts still come only from the server

To do:

- [ ] Owner decides the language of the texts: simple English, Hindi, or both
- [ ] One `InfoTip` component each in `frontend/`, `web/` and `mobile/` (a bottom sheet on phones), in that app's own theme, added to [DESIGN.md](DESIGN.md)
- [ ] All texts of an app in one file, so wording is easy to review and the same term reads the same everywhere
- [ ] Admin portal: commission, payouts and settlement, COD risk and "COD off", coins and their limit, memberships, delivery radius and fees, stock batches, search tags and "Reindex all", and each switch in the settings
- [ ] Shop portal and shop sign-up: commission, what the shop receives, payout dates, batch and expiry, counter bills, delivery radius, GSTIN, FSSAI
- [ ] Web store and app: delivery fee, coins, coupons, membership, pickup, and paying on delivery or to the shop's UPI
- [ ] With Razorpay (Step 4): the Route switch, who receives the money, the shop's share and commission, the gateway fee, "shop not verified yet", settlement time and refunds. Show one worked example of a split. Write it after the open questions in [ADR 0013](adr/0013-online-payments-razorpay.md) are answered
- [ ] GST texts after the GST work is finished, checked by the CA
- [ ] Tests: opens by tap and by keyboard, closes with Escape, fits a 375 px screen
- [ ] Owner: ask one person who has never seen the portal to use it, and add help where they get stuck

### Quality (manual checks)

- [ ] Mobile: first run on an Android emulator or device (fonts, splash, onboarding, API reachability via LAN IP) and a manual pass of every flow against the seeded API
- [ ] Mobile voice search: walk the manual QA matrix on a physical Android device (grant, deny, deny permanently, Hindi, aeroplane mode, no on-device model) and confirm `/api/v1/products/trending-searches` stays clean afterwards
- [ ] Admin UI click-through against a running API (login, CRUD, order status, rider assignment)
- [ ] Mobile typed routes: run `yarn start` once so `.expo/types` is generated, then `yarn typecheck`

### Deployment

- [ ] `/api/v1/health` checks the database (it said `ok` during that outage)
- [ ] Seed mode that creates only the admin and settings (`--catalog-only` still adds demo shops)
- [x] Separate production, staging and local databases, login keys and test data (2027-01-02, [DEPLOYMENT.md](DEPLOYMENT.md) §0c). Email and the photo store are still shared by staging and production
- [ ] Mobile: use `https://api.groloindia.com` from the first store release and add a minimum-version check
- [x] Hosting decided (2026-12-31): Vercel Pro and Neon Launch now, AWS later ([DEPLOYMENT_COST.md](DEPLOYMENT_COST.md) §2, [ADR 0012](adr/0012-aws-hosting-terraform.md))
- [ ] **Later:** AWS move, phases 0 to 4 in [AWS.md](AWS.md) (domain ready: `groloindia.com`). Phase 1 is written on the branch `feat/aws-phase-1`, not merged. The Docker, Terraform, `infra/**`, health check, seed mode, version check and `CF-Connecting-IP` items in this list are done there
- [ ] Dockerfiles for backend, web and frontend, and a production compose file (AWS phase 1)
- [ ] Web: read the shopper's IP from `CF-Connecting-IP` before moving behind Cloudflare (AWS phase 1)
- [ ] EAS build profiles for mobile
- [ ] Owner approves adding `infra/**` to the write allow list in `.cursor/hooks/policy.json`
- [ ] Terraform for staging and production, with sizes as variables ([AWS.md](AWS.md) §5)
- [ ] GitHub Actions: Terraform `fmt`, `validate` and `plan` on pull requests, and an AWS deploy workflow to replace `vercel-deploy.yml`
- [ ] Expo web build: move it to the AWS server or retire it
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

### Return policy by category, with replacement (built 2027-01-02)

Final rules, limits and money, and how it was built: [ADR 0016](adr/0016-return-policy-by-category.md). Steps of a return: [FLOWS.md](FLOWS.md) §6.

- [x] **Owner:** policies, who sets them, limits, photo, where returns happen, how money is paid back
- [x] Database: rules on `Category`, `Product` and `Settings`, a shop's own rule per category, a copy on `OrderItem`, and the tables `OrderReturn` and `OrderReturnItem`
- [x] Backend: the rule and the refund share as pure, unit-tested functions; requests with a photo and a return code that close after 2 days; "expired" refused when our record says otherwise
- [x] Shop counter: find a return by code, order number or phone; new item, cash or UPI with the owner's PIN, or a final refusal; customers who did not ask first
- [x] Cash refunds count in the shift; stock, coins, membership, commission, payouts, GST report and dashboards follow a part refund, also when the order was already settled
- [x] Admin: rules on the category, product and settings forms; see, change and remove shops' rules; decide a waiting return
- [x] Web store and app: the rule on the product page and at checkout, the return form, the shop's address with directions, the outcome, and a public "Returns and refunds" page
- [x] Emails and in-app messages, tests and docs
- [x] Migration `20270102000000_return_policies` run on both Neon branches (`launch-test` and `production`) on 2027-01-02, before the deploy
- [x] Starting rules checked in both databases: the migration set the starting rules of ADR 0016 for Grocery & Fresh, Daily Essentials, Innerwear, Nightwear and Winter Wear
- [ ] Owner: try it by hand on the staging sites: one exchange, one cash refund, one UPI refund, one refusal
- [ ] App: a new Android build. Photos need two new native modules (`expo-image-picker`, `expo-file-system`), so an older build cannot run this version. Not tried on a phone yet
- [ ] `tests/smoke/run.mjs` still sends the old whole-order return and fails at "request return". The file is outside the write allow list, so the owner has to allow the change
- [ ] With Razorpay: "Online" for an order paid online, and the shop's cash given back in its next payout
- [ ] **Owner:** a legal check of the wording, and the open points in ADR 0016

### Security warnings on GitHub (later, before launch)

- [ ] GitHub's Dependabot page listed 75 known vulnerabilities in our packages on 2027-01-02: **35 high**, 29 moderate, 11 low. Nobody has looked at them yet. Start with the high ones: see which packages reach customers or the API and which are only build or test tools, update those packages one app at a time, and run that app's tests. Merge or close Dependabot's own pull requests first

### SEO (web)

- [ ] Google Business Profile, directory listings, reviews (SEO-PLAN.md §5)

## Phase 22: CI/CD, run and deploy only what changed

Done: path filters with a single `CI result` check, per-app deploy skips, deploy from Actions after CI passes (staged, promoted, smoke-tested, rolled back on failure), Dependabot with auto-merge of patch and minor PRs, Playwright browser cache, and a nightly full web layout run. How it works: [CLAUDE.md](../CLAUDE.md) (CI section) and [DEPLOYMENT.md](DEPLOYMENT.md).

Changed 2027-01-02: the web e2e tests run as parallel jobs, one per Playwright project. This was decided against while the repository was private and minutes were billed; it is public now, and standard runners are free ([WEB.md](WEB.md) §4). "Run workflow" can test and deploy one app, and checks two screen sizes unless `layout` is `full`.

Still open, in a suggested order (5, 6, then the rest as needed):

- [ ] 5. **Protect `main`.** Block force pushes and deletion only. Do not require PRs: our own work is merged locally ([TESTING.md](TESTING.md) §2a). GitHub reports `main` as not protected
- [x] 6. **Migrations as their own step** (2027-01-02): the `migrate` job in `ci.yml` runs before every API deploy, and a failed migration stops the release
- [x] 9. **Split the web job** (2027-01-02): fast checks (typecheck, lint, unit) in their own job, and e2e in parallel jobs
- [x] 10. **Split backend unit and integration** (2027-01-02, Phase 23 item 2)
- [ ] 13. **Pin GitHub Actions to commit SHAs** instead of `@vN` tags, kept fresh by Dependabot
- [ ] 14. **Dependency audit job** (non-blocking): `pnpm audit --prod` per pnpm app, `yarn npm audit` for mobile
- [ ] 15. **Secret scanning on push**: turn on GitHub push protection alongside GitGuardian on PRs
- [x] 16. **Reports as artifacts**: backend coverage (2027-01-02, Phase 23 item 8); Playwright traces on failure already existed
- [ ] 17. **One PR comment with preview links** per app, or "skipped" when the folder did not change

## Phase 23: Testing, wider and faster

Agreed 2027-01-02. One item at a time: write its plan, build it, measure it, update CI and the docs, then tick it.

Where we are: the web store has unit, flow and layout tests, and the backend has unit and integration tests. The app has Jest
unit tests only, and the admin and vendor portal has no tests beyond typecheck and lint.

Rules for every item, so runs stay fast:

- A new suite is its own CI job, in parallel with the others, and runs only when its app or `backend/` changed.
- No job slower than the slowest one today (web flows, 3 min 14 s on 2027-01-02). Split a suite that grows past that.
- Each job has its own database, so suites never wait for or disturb each other.
- Locally, run the suite of the app you changed. An 8 GB computer uses 2 workers and runs one e2e suite at a time.
- Sign in once per worker ([WEB.md](WEB.md) §4).

In this order:

- [x] 1. **Sign in once per worker** in the web e2e tests (2027-01-02). Sign-ups in a quick run fell from 62 to 32. On a busy 8 GB laptop the signed-in pages at phone size went from 246 s to 83 s of test time, and the whole run from 9.9 to 9.3 min
- [x] 2. **Split the slow CI jobs** (2027-01-02). Backend integration tests and web flows each run in two shards with a database of their own. First CI run: backend 137 s became 90, 78 and 41 s side by side; web flows 194 s became 158 and 135 s
- [x] 2a. **TypeScript 7 and Oxlint in all four apps** (2027-01-02, [ADR 0018](adr/0018-typescript-7-oxlint.md)). Left over: the four unused `eslint.config.*` files, to be deleted once the owner agrees
- [ ] 3. **App e2e in the browser** (Playwright on the Expo web export, phone-sized): sign-up and login, search, basket, checkout, cancel, return, subscription, chat, ticket. 12 to 15 tests
- [ ] 4. **Portal e2e** (Playwright): admin login, a vendor taking an order from confirmed to delivered, stock change, return counter, payout
- [ ] 5. **Phone smoke tests** (Maestro, 5 or 6 flows, run by hand before a release): launch, login, keyboard, back button, order, deep link. These need a phone; a browser cannot check them
- [x] 6. **`no-floating-promises`** in the web e2e tests, the backend and the portal (2027-01-02, with item 2a)
- [x] 7. **Faster local loop** (2027-01-02): `--last-failed` and `--only-changed`, described in [WEB.md](WEB.md) §4. The full run before a push stays
- [x] 8. **Backend coverage report** (2027-01-02, Phase 22 item 16). The `Backend coverage report` CI job joins the unit run and both integration shards into one table per module on the run page. Report only: no minimum, and it cannot fail a run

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
- Mobile checks cannot run locally without Corepack (Yarn 4); CI's Mobile job is the check. With Node's bundled Corepack, `corepack yarn typecheck`, `lint` and `test` work without a global install.
- Keep `.codex/config.toml` out of commits.
