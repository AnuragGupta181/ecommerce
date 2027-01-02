# Deployment

## 0. Live (Vercel)

| What | URL | Vercel project | Root |
|---|---|---|---|
| API | https://api.groloindia.com/api/v1, also https://haat-api7.vercel.app/api/v1 (health: `/api/v1/health`) | `haat-api` | `backend/` (`api/index.ts`, `vercel.json` with the daily cron) |
| Admin and shop portal | https://admin.groloindia.com, also https://haat-admin7.vercel.app (shops: `/vendor`, sign-up: `/vendor/signup`) | `haat-admin` | `frontend/` |
| Customer web store | https://groloindia.com (`www.` redirects to it), also https://haat-store-omega.vercel.app | `haat-store` | `web/` (see [WEB.md](WEB.md) §7) |
| Customer app, web build (testing only) | https://app.groloindia.com | `haat-web` | `mobile/` (`vercel.json`: Yarn 4 via corepack, `expo export --platform web`, SPA rewrite) |

DNS for `groloindia.com` is in Cloudflare: all web records point to Vercel. The store, `www.` and `api.` are **DNS only** (grey cloud); `admin.` and `app.` are **proxied** (orange cloud) for the human check ([RATE_LIMITING.md](RATE_LIMITING.md) §1c). Leave the mail records (MX, SPF, DKIM, DMARC) alone.

Since 2027-01-02 the live API uses the `production` branch of the new database (§0a), and `launch-test` belongs to staging (§0c). Neither has demo data. The logins in [TEST_ACCOUNTS.md](TEST_ACCOUNTS.md) no longer work there; they are for development databases.

- **Redeploy:** `npx vercel deploy --prod` from each root. Environment variables live in each Vercel project (never in git): the API needs the keys in `backend/.env.example` with `NODE_ENV=production`, `PUBLIC_URL`, `PORTAL_URL` and `CORS_ORIGINS` (the portal and app origins); the portal needs `API_URL`; the app needs `EXPO_PUBLIC_API_URL` and `ENABLE_EXPERIMENTAL_COREPACK=1`.
- **Redeploy every app without touching code:** run `gh workflow run CI --ref main` (or Actions -> CI -> Run workflow on `main`). For one app, for example after changing its environment variables, add `-f app=backend` or choose it in the form. Do not add a dummy comment or space to a file to force it. A normal push deploys only the apps whose own folder changed, so a web-only commit leaves the API, the portal and the mobile web export as they were. A manual run tests every app, then deploys all of them. Use it after an environment-variable change, after a push that started no CI run (Dependabot merges made with the Actions token never do), or whenever the live apps look older than `main`. Check the result under Actions, or with `gh run list --workflow ci.yml --branch main`.
- **Region:** the API and the portal run in `sin1` (Singapore, `regions` in each `vercel.json`), next to the Neon database in `ap-southeast-1`. Every query is a network round trip, so a function in another region (Vercel's default is `iad1`, Washington) adds roughly 200 ms per query. Keep the functions in the database's region if either moves.
- **Same-origin API for the web app:** `mobile/vercel.json` rewrites `/api/*` to the API, and the app's `EXPO_PUBLIC_API_URL` is `https://app.groloindia.com/api/v1`, so the API address is not in the bundle. Browser calls are then same-origin and need no CORS preflight. Other origins still get CORS, with preflights cached for 2 hours.
- **Edge caching:** `/categories` and `/settings` are identical for everyone and send `s-maxage=300`, so the CDN answers them. Admin changes to categories or settings can take up to 5 minutes to show in the apps.
- **Web build of the app:** sessions use `localStorage` on web (the keychain on phones, `src/lib/secure-storage.ts`); voice search is phone-only.
- **Later on Render / AWS:** the same API runs as a long-lived server (`pnpm build && node dist/server.js`); set `ENABLE_SCHEDULER=true` or call `/api/v1/cron/daily` from a cron, and choose `STORAGE_DRIVER=s3` if wanted (docs/MARKETPLACE.md §14). The AWS design and step-by-step move are in [AWS.md](AWS.md), and the Terraform is ready on the branch `feat/aws-phase-1`.

## 0a. Moving to the production database

> Owner's plan, 31 Dec 2026. **Steps 2 to 4 and 7 are done: the live API has used `production` since 2 Jan 2027** (owner's decision, because shops now enter
> real products). Testing (step 5) continues on staging (§0c), and `launch-test` stays as the staging database instead of being deleted.
> Both branches have the tables, 20 categories, 26 products, the admin and the settings. Domains were connected on 1 Jan 2027.

The new Neon project `grolo-india` (Singapore, Postgres 18) replaces the old one. `backend/` is linked to it, and its
`production` URLs are in `backend/.env.grolo` (gitignored).

**What goes in**

| Data | New database |
|---|---|
| Admin account and store settings | Yes, with a real email and phone number |
| Categories and products | Yes: 3 main categories, 17 sub-categories and 26 products (owner decision, 31 Dec 2026). No brands |
| Other users, riders, shops and locations | No |
| Orders, reviews, coupons, banners, sold counts | No |
| Stock, batches and expiry dates | No. Each shop enters its own |
| Prices | As a reference only. Each shop sets its own price on its listing |

Keep catalogue products **active**. Customers see a product only when an approved shop lists it, but an inactive
product is also hidden from the shops, so they could not pick it.

**Steps**

1. Look through the old database for real products or photos added by hand that are not in
   `backend/prisma/seed-data/catalog.json`, and copy only those. Its Free quota resets on 1 January.
2. Run the migrations on the new database, then add the admin, the settings (`pnpm db:seed --admin-only`) and the clean catalogue
   (`backend/prisma/seed-data/catalog-grocery.json`, loaded with `backend/scripts/load-launch-catalog.ts`). Do not run the
   normal `pnpm db:seed`: it adds demo data.
3. Create a Neon branch called `launch-test` from `production`. From here `production` stays clean.
4. Point the live API at `launch-test`, connect the domains and deploy.
5. The owner tests everything by hand: create a shop, approve it, list products, order, deliver and cancel.
6. Fix what fails. Run every new migration on both branches.
7. Point the live API at `production` and redeploy. The test shops and orders stay behind on `launch-test`.
8. Clear the cache and rebuild the search index if they are in use, and delete test photos from the photo storage.
9. Check that no test shop, user or order is visible, then open to customers. Keep `launch-test` for staging.

Do not take real orders before step 9, because orders made on `launch-test` are not carried over. Keep the old Neon
project until the store has run well for a few weeks.

## 0b. Vercel billing: Flat Rate CDN and spending alert

Steps from Vercel's own pages, checked 2027-01-01. The account needs the **Owner** or **Billing** role for the budget.

**Flat Rate CDN**

1. Open vercel.com and choose the `khaira-digital` team, not a personal account.
2. Open **Billing** in the team's navigation and find **Flat Rate CDN**.
3. If it is already on with the tier **Included with Pro**, stop here. Vercel turns it on by default for new Pro teams (since September 2026).
4. Otherwise turn on the toggle and choose **Included with Pro** (1 million CDN requests and 1 TB a month, no extra cost). Do not choose the $20, $100 or $300 tier.
5. Check that the review shows no extra charge, then apply. The button is **Continue** in the docs and **Enable** in the announcement.

If use stays above the tier, Vercel moves the team to the next one ($20 a month) at the start of the next billing cycle. Occasional
spikes do not trigger this. **The Pro trial does not offer the toggle**
(owner's dashboard, 2027-01-01), so do this once paid Pro starts, about 2027-01-14.

**Which plan:** plain **Pro, $20 a month**. The card is on file, so the trial becomes Pro by itself. The Holiday Bundle ($10 for the
first month, then $25) ends on 2027-01-03 at 11:59 pm PST, starts billing at once, gives up the rest of the free trial and adds Token
Pass, an AI subscription this project does not use. Its free domain is not needed either: we own `groloindia.com`
([bundle terms](https://vercel.com/docs/plans/pro-plan/holiday-bundle), checked 2027-01-01).

**Spending alert of $20**

1. In the team, open **Settings**, then **Billing**, then **Spend Management**.
2. Choose **Add Budget**, then **Team**, and enter `20`.
3. Leave **Pause production deployments** off and the webhook empty. If pausing is on, the live site shows a 503 error at the limit.
4. Save. Emails and web alerts come at 50%, 75% and 100%. A team budget counts only what goes beyond the monthly Pro credit.

Sources: [Flat Rate CDN](https://vercel.com/docs/pricing/flat-rate-cdn), [announcement](https://vercel.com/changelog/flat-rate-cdn-is-now-ga-for-pro-teams), [Spend Management](https://vercel.com/docs/spend-management).

## 0c. Staging, and the release button

Decision: [ADR 0017](adr/0017-staging-and-release-button.md).

| | Staging | Production |
|---|---|---|
| Git branch | `staging` | `main` |
| Store | https://staging.groloindia.com | https://groloindia.com |
| Portal | https://staging-admin.groloindia.com | https://admin.groloindia.com |
| API | https://staging-api.groloindia.com | https://api.groloindia.com |
| Neon branch | `launch-test` | `production` |
| Vercel environment | `staging` (custom) in `haat-api`, `haat-admin`, `haat-store` | Production |

**Release, for the owner**

1. Look at the new work on the staging sites.
2. Open GitHub, **Actions**, **Release to production**, **Run workflow**, and press the green button.
3. Wait for the **CI** run on `main` to turn green. It tests again, updates the production database and deploys the changed apps.

Everything on `staging` goes out together, so put one feature there at a time. The button refuses when the newest staging run has not passed.

**Good to know**

- The staging sites open only after a Vercel login with access to the `khaira-digital` team, and search engines cannot read them. The store and the portal
  reach the staging API with `API_BYPASS_SECRET`; GitHub's check uses the same value as `STAGING_API_BYPASS`. It comes from `haat-api`, Settings, Deployment Protection.
- Vercel previews of the store and the portal use the staging API too. Preview links made before 2027-01-02 still use the live API: do not open those for testing.
- Staging sends real emails ("GroLo Staging"), but no WhatsApp messages. It has its own login keys, no Redis, no AI and no Turnstile.
- Photos uploaded on staging go to the same Blob store. The API never deletes photos, so staging cannot remove a live one.
- Data never moves between the two databases. Real shops and products belong on the live portal.
- The phone app's web build and Vercel's daily job run in production only.
- The button cannot release a change to `.github/workflows/`: GitHub does not let its own token push those. Merge and push `main` by hand then.
- Each custom environment is included in Vercel Pro, one per project ([docs](https://vercel.com/docs/deployments/custom-environments), checked 2027-01-02).

## 1. Topology

| Component | Recommended host | Alternative |
|---|---|---|
| PostgreSQL | **Neon** (serverless Postgres, branching for test/preview). Use the Launch plan for real traffic: the Free quota ran out on 29 Dec 2026 and took the site down | RDS ([AWS.md](AWS.md)), Supabase |
| Backend API | **Vercel** (Pro plan) now, EC2 + Docker later ([AWS.md](AWS.md)) | Render / Railway / Fly.io, ECS Fargate |
| Admin dashboard and web store | **Vercel** | Docker on the same host as the API |
| Mobile app | **EAS Build** → Play Store / App Store, EAS Update for OTA JS updates | — |
| Email | **Resend Free** for the initial phase | Any SMTP service, Amazon SES first ([EMAILS.md](EMAILS.md#other-providers)) |
| WhatsApp | Meta WhatsApp Cloud API (approved templates) or Twilio WhatsApp | `log` provider + manual `wa.me` links |
| Images | **Vercel Blob**, store `grolo-photos` in Mumbai ([ADR 0014](adr/0014-product-photos-vercel-blob.md)). Vercel's optimizer resizes photos for the web store | Cloudinary, S3 or Cloudflare R2 (each has a driver). No Azure Blob driver |

```
             ┌──────────── Vercel ────────────┐
Admin user ─►│ Next.js (SSR + Server Actions) │──┐
             └────────────────────────────────┘  │ HTTPS + Bearer
Mobile app ──────────────────────────────────────┼─► API (Docker, 1+ instances) ─► Neon (pooled URL)
                                                 │        │
                                                 │        ├─► SMTP
                                                 │        └─► WhatsApp API
```

## 2. Environment variables

### Backend (`backend/.env`, see `.env.example`)

| Variable | Notes |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | `4000` |
| `DATABASE_URL` | Neon **pooled** URL (`-pooler` host). Used at runtime |
| `DIRECT_URL` | Neon **direct** URL. Used by `prisma migrate deploy` |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | 64+ random chars each, different values |
| `CORS_ORIGINS` | comma list of browser origins, e.g. `https://admin.haat.in`. Native apps send no Origin and need nothing. To run Expo web locally, add `http://localhost:8081` to your local `.env`, and start Metro with `EXPO_PUBLIC_API_URL=http://localhost:4000/api/v1 npx expo start -c` (the URL is inlined at bundle time) |
| `PUBLIC_URL` | public base for invoice links and locally stored images. Live: `https://app.groloindia.com`, whose `/api` leads to the API, so responses do not name the API host |
| `SMTP_HOST/PORT/SECURE/USER/PASS`, `MAIL_FROM` | email. **Required in production: nobody can sign up without the emailed code.** Live: Resend (`smtp.resend.com`, 465, secure, user `resend`, a sending-only key), from `no-reply@mail.groloindia.com`. Templates and events: [EMAILS.md](EMAILS.md) |
| `WHATSAPP_PROVIDER` | `meta` \| `twilio` \| `log` |
| `WHATSAPP_META_TOKEN`, `WHATSAPP_META_PHONE_ID` | if `meta` |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM` | if `twilio` |
| `ADMIN_SEED_EMAIL`, `ADMIN_SEED_PASSWORD` | first admin created by seed |
| `AI_PROVIDERS`, `AI_TAG_CHAIN`, `AI_EMBED_CHAIN` | search tags and embeddings (ADR 0007). Empty = no generated tags. Chains list provider names in fallback order |
| `<NAME>_BASE_URL`, `<NAME>_API_KEYS`, `<NAME>_CHAT_MODEL`, `<NAME>_EMBED_MODEL`, `<NAME>_EXTRA_BODY` | one set per name in `AI_PROVIDERS`. `EXTRA_BODY` is optional JSON merged into chat requests (`{"reasoning_effort":"low"}` for gpt-oss). Keys are comma separated and rotated; empty for keyless local servers. Current choice: `groq` (`openai/gpt-oss-120b`), `groq_qwen` (`qwen/qwen3.8-27b`, same Groq keys, separate rate limit), `openrouter` (`google/gemma-3-27b-it`, embeddings `baai/bge-m3`). A wrong value stops the API at boot |
| `TYPESENSE_URL`, `TYPESENSE_API_KEY` | search index (ADR 0007). Admin key, backend only, never in a client. Empty = Postgres search. Local: `docker compose up -d typesense`, `http://localhost:8108`, key `local-typesense-key`; production: the Typesense Cloud node URL. After the first deploy run `pnpm search:reindex` once (with production env); the daily cron rebuilds it after tagging |
| `SEARCH_EMBED_DIM` | vector size of the embedding model (default 1024 for BGE-M3). A change needs `pnpm search:reindex` |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | shared cache, rate limits, login lockout (ADR 0002). Optional: unset means a per-instance memory store. Create the database in **`ap-southeast-1`** next to the API and Neon. Locally, `docker compose up -d redis redis-http` and use `http://localhost:8079` with token `local-dev-token` |

### Admin (`frontend/.env.local`)

| Variable | Notes |
|---|---|
| `API_URL` | server-side base URL of the API, e.g. `https://api.haat.in/api/v1` |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `TURNSTILE_HOSTNAMES` | bot check on the public forms ([RATE_LIMITING.md](RATE_LIMITING.md) §1b). Empty turns it off |
| `NEXT_PUBLIC_API_ORIGIN` | used only for `next/image` remote patterns |

### Mobile (`mobile/.env`)

| Variable | Notes |
|---|---|
| `EXPO_PUBLIC_API_URL` | e.g. `https://api.haat.in/api/v1`. In dev use your LAN IP: `http://192.168.x.x:4000/api/v1` |

## 3. Release steps

### Backend

```bash
cd backend
pnpm install --frozen-lockfile
pnpm prisma migrate deploy     # uses DIRECT_URL
pnpm build
node dist/server.js
# There is no Dockerfile yet; it is phase 1 of docs/AWS.md
```

`pnpm db:seed` creates the admin user and the default settings, **but also demo products, shops, riders and orders**. `--catalog-only` still adds demo shops. Do not run either on a real store; an admin-and-settings-only mode is planned in [AWS.md](AWS.md) §6.

### Smart search (ADR 0007), first release

Search works without any of this (Postgres fallback); each step turns on a layer.

> **The live Typesense Cloud cluster no longer exists** (seen 1 Jan 2027: its host name does not resolve). On 2 Jan 2027 the owner emptied
> `TYPESENSE_URL` and `TYPESENSE_API_KEY` on `haat-api` and redeployed, so live search runs on Postgres, which reads the tags too. To use
> Typesense again, follow step 1 with a new cluster, then run CI by hand.

1. **Typesense Cloud:** create a cluster near the API (Singapore or Mumbai). Use the **Admin** API key
   in `TYPESENSE_API_KEY` and the node URL (`https://<id>.a1.typesense.net`) in `TYPESENSE_URL`.
   The search-only key is not needed: clients never call Typesense.
2. **AI env** on the API project: `AI_PROVIDERS`, `AI_TAG_CHAIN`, `AI_EMBED_CHAIN` and each
   provider's `<NAME>_*` lines (see `.env.example`). Several keys go in one value: `KEY="k1,k2"`.
   A wrong value stops the API at boot, so check with `pnpm dev` and the same values first.
   OpenRouter needs a small credit balance; Groq free tiers allow about 8,000 tokens per minute per model.
3. Deploy, then run the migration (`pnpm db:deploy`): it adds `ProductSearchProfile` and marks every
   existing product PENDING.
4. From a machine with the production env: `pnpm search:backfill` (tags every product; waits out
   per-minute rate limits; safe to stop and rerun), then `pnpm search:reindex` (fills Typesense).
   About 250 products take 15 to 30 minutes on free tiers.
5. Afterwards new and edited products tag and index themselves; the daily cron retries failures,
   rebuilds the index and rolls trending searches into Postgres. The admin **Search** page shows
   index health, tag counts and searches that found nothing.

**Tags without an AI provider.** The 26 launch products use hand-written tags from
`backend/prisma/seed-data/search-tags.json`, saved on both `launch-test` and `production` on 1 Jan 2027.
`tsx --env-file=<env file> scripts/load-search-tags.ts` shows what it would save, `--apply` saves it. All groups are locked,
so product edits do not replace them; "Regenerate" in the portal unlocks a group. Products that already have a locked
group are skipped unless `--force` is given. Then rebuild the search index, or wait for the daily cron.

### Admin

```bash
cd frontend
pnpm build && pnpm start        # or push to Vercel with env vars set
```

### Mobile

```bash
cd mobile
npx eas build --profile production --platform android
npx eas submit --platform android
npx eas update --branch production   # JS-only hotfixes
```

## 4. Security checklist

- [ ] Strong unique JWT secrets, rotated on compromise
- [ ] `CORS_ORIGINS` restricted to the admin domain. The mobile app does not need CORS.
- [ ] HTTPS everywhere. Admin cookies are `Secure`, `HttpOnly` and `SameSite=Lax`.
- [ ] Neon role with least privilege and the password rotated after it has been shared in any chat or ticket
- [x] Rate limiting on `/auth/*`, plus Vercel Firewall on `haat-store` ([RATE_LIMITING.md](RATE_LIMITING.md))
- [ ] Upload size and type limits (images only, 5 MB)
- [ ] `helmet` enabled, `x-powered-by` disabled
- [ ] Database backups. Neon point-in-time restore is enabled.
- [ ] Logs do not contain passwords, tokens or OTPs (pino redaction configured)

## 5. Scaling notes

- The API is stateless, so add instances behind a load balancer. Shared state that must hold across instances (rate limits, cache versions) lives in Redis; correctness (order idempotency, daily cron single-run) lives in Postgres.
- Check `GET /api/v1/health` for `cache: degraded`, and `GET /api/v1/admin/health/deep` for a live Redis round trip.
- Use Neon's pooled connection string for the app. Keep Prisma's pool small per instance (`connection_limit`).
- Move notification sending to a queue (BullMQ + Redis) when volume grows. The `notify` service is already isolated behind one interface.

## 6. Cost analysis

Monthly and first-year costs, the AWS and Azure comparison, and AI API vs. self-hosting: [DEPLOYMENT_COST.md](DEPLOYMENT_COST.md). Azure on its own: [cost.md](cost.md).
