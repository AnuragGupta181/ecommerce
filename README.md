# GroLo India — Local E-commerce Platform

A Flipkart-style marketplace for neighbourhood shops. It has four parts:

- a **React Native mobile app** for customers,
- a **Next.js customer web store** (the app in a browser, same blue theme as the mobile app),
- a **Next.js admin and vendor portal** (inventory, orders, riders, promotions, counter POS),
- a **Node.js + TypeScript API** that all three clients share. The portal keeps its own yellow theme.

Delivery uses each shop's own registered riders. When a rider is assigned, the customer, the rider and the shop receive the order ID and the rider's name and phone by **email and WhatsApp**. There is no live tracking.

```
mobile (Expo) ─────┐
web store (Next) ──┼─► backend (Express + Prisma) ─► PostgreSQL (Neon)
portal (Next) ─────┘                              ├─► SMTP email
                                                  └─► WhatsApp API
```

> **Name:** the customer-facing brand is **GroLo India** ([ADR 0010](docs/adr/0010-grolo-brand.md), logo files in [docs/brand/](docs/brand/README.md)). Internal identifiers still say `haat`: app and package IDs, the Expo slug, cookies, headers, Vercel project names and the mobile display name. Changing them would break installed apps and sessions.

## Features at a glance

| Customer app and web store | Admin and vendor portal |
|---|---|
| Splash, onboarding, guest browsing | KPI overview, revenue chart |
| Login / signup / OTP password reset | Products + variants + images CRUD |
| Home: banners, categories, deals, nearby shops | Categories & brands CRUD |
| Search: suggestions, filters, sort, voice (on-device, EN + HI) | Inventory: stock batches, adjustments, movement log |
| Product: gallery, variants, offers, reviews | Orders: status flow, assign rider, notifications |
| Wishlist, cart, coupons, GroLo Coins | Riders registry, counter POS with GST bills |
| Checkout: addresses, COD / UPI on delivery | Customers, coins adjustment, block |
| Orders: timeline, rider contact, cancel | Coupons, banners, reviews moderation |
| Returns of chosen items at the shop: new item or money back | Return rules by category, returns at the counter (cash or UPI) |
| Memberships, subscriptions, support chat | Vendor sign-up, payouts, settlements |

## Quick start

Prerequisites:
- **Node 24.**
- **pnpm 12** for `backend/`, `frontend/` and `web/`.
- **Yarn 4** for `mobile/`, through Corepack (see the mobile step).
- **Docker** (optional), for Mailpit and the test database.
- An **Android emulator or device.**

```bash
# 1. services (email catcher + local test db)
docker compose up -d

# 2. backend
cd backend
cp .env.example .env        # put your Neon URLs in DATABASE_URL / DIRECT_URL
pnpm install
pnpm db:migrate             # create tables
pnpm db:seed                # admin user, settings, demo catalog
pnpm dev                    # http://localhost:4000/api/v1/health

# 3. admin and vendor portal
cd ../frontend
cp .env.example .env.local
pnpm install
pnpm dev                    # http://localhost:3000  (login with ADMIN_SEED_EMAIL / PASSWORD)

# 4. customer web store
cd ../web
cp .env.example .env.local
pnpm install
pnpm dev                    # http://localhost:3001  (needs the backend on :4000)

# 5. mobile app (Yarn 4 via Corepack; do not use npm or pnpm here)
cd ../mobile
cp .env.example .env        # EXPO_PUBLIC_API_URL=http://<your-LAN-IP>:4000/api/v1
corepack enable             # or, if a global Yarn 1 is in the way: alias yarn="npx -y corepack@latest yarn"
yarn install
# Voice search uses a native on-device speech module, so Expo Go will not run this app.
# Build once, then `yarn start` reuses the dev build.
yarn expo run:android       # or: eas build --profile development
yarn test                   # jest-expo unit tests

# with scrcpy / a USB device
adb reverse tcp:8081 tcp:8081
adb reverse tcp:4000 tcp:4000
yarn expo start --localhost -c   # then press a
```

Emails sent in development appear in Mailpit at http://localhost:8025.

## CI/CD

- **CI** (`.github/workflows/ci.yml`) runs only the jobs for apps whose folder changed: typecheck, lint, unit, integration and the web e2e tests. `CI result` is the single check to require on `main`. A nightly run checks the web layout at all six screen sizes.
- **Two places:** the `staging` branch deploys to the staging sites with their own test database, `main` deploys to the live sites.
- **Releasing:** merge a feature into `staging`, check it there, then run **Actions > Release to production**. It merges `staging` into `main` and starts the live deploy. Steps and addresses: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) §0c.
- **Deploys** run from GitHub Actions after `CI result` passes. New database migrations are applied first. On `main`, the API and the websites are smoke-tested and rolled back on failure (the portal has no smoke check). Vercel still makes the PR previews.
- **Redeploy everything without a code change:** `gh workflow run CI --ref main` (all tests run, then every app deploys). Add `-f app=backend` (or `frontend`, `mobile`, `web`) for one app only. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
- **Dependabot** (`.github/dependabot.yml`) opens update PRs every Monday for each app and for GitHub Actions:
  - Minor and patch updates are grouped into one PR per app.
  - Expo SDK packages are left to `npx expo install --fix`.
  - A Dependabot PR whose CI passes is squash-merged automatically (`dependabot-automerge.yml`). A failing one stays open for review.

## Documentation

| Doc | What's inside |
|---|---|
| [docs/PLAN.md](docs/PLAN.md) | Living build plan and task checklist |
| [docs/PRD.md](docs/PRD.md) | Product requirements, pricing rules, order lifecycle |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System, backend, portal and mobile architecture |
| [docs/DATABASE.md](docs/DATABASE.md) | Data model and indexes |
| [docs/API.md](docs/API.md) | REST endpoint reference |
| [docs/FLOWS.md](docs/FLOWS.md) | User and system flows |
| [docs/DESIGN.md](docs/DESIGN.md) | Design system: blue theme for web and mobile (admin stays yellow), components, logo rules |
| [docs/brand/](docs/brand/README.md) | GroLo India logo files, colour versions and usage rules |
| [docs/MARKETPLACE.md](docs/MARKETPLACE.md) | Marketplace design: vendors, shops, per-shop stock, delivery, subscriptions |
| [docs/WEB.md](docs/WEB.md) | Customer web store: architecture, theme, tests, parity with the app |
| [docs/SEO-PLAN.md](docs/SEO-PLAN.md) | Web SEO plan and next steps |
| [docs/TESTING.md](docs/TESTING.md) | Test strategy and QA checklist |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Hosting, env vars, release, security |
| [docs/DEPLOYMENT_COST.md](docs/DEPLOYMENT_COST.md) | Monthly cost estimate for 500 daily users |
| [docs/TEST_ACCOUNTS.md](docs/TEST_ACCOUNTS.md) | Seeded logins for local and live testing |
| [docs/design/](docs/design/README.md) | Shared design kit: palette, motion, asset index, `tokens.json` |
| [docs/PROJECT-CONTEXT.md](docs/PROJECT-CONTEXT.md) | Agent write policy and which checks to run |
| [docs/adr/](docs/adr/README.md) | Architecture decision records |
| [AGENTS.md](AGENTS.md) | Conventions for contributors and AI agents |

## Tech stack

- **Backend:** Express 5, TypeScript, Prisma 7 (`@prisma/adapter-pg`), Zod, JWT, bcrypt, Nodemailer, Pino, Vitest and Supertest. Optional Upstash Redis (cache, rate limits) and Typesense (search), both with a Postgres fallback.
- **Portal:** Next.js 16 (App Router, Cache Components, Server Actions), Tailwind CSS 4, Recharts, Lucide.
- **Web store:** Next.js 16 with a same-origin API pass-through, Tailwind CSS 4, TanStack Query, Lucide, Vitest and Playwright.
- **Mobile:** Expo SDK 57, Expo Router, TanStack Query, Zustand, Expo SecureStore, Expo Image, `expo-speech-recognition` (on-device voice search), `react-native-svg`, Jest (`jest-expo`).
