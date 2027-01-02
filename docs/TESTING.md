# Testing Strategy

## 1. Pyramid

| Level | Tool | Scope | Location |
|---|---|---|---|
| Unit | Vitest | Pure logic: pricing engine, coupon rules, coin math, order status machine, search-term normalisation, slug/money helpers | `backend/tests/unit` |
| Unit (mobile) | Jest (`jest-expo`) | Voice-search permission/recognition state machine and transcript cleanup, with the native speech module mocked | `mobile/tests` |
| Integration | Vitest + Supertest | HTTP → service → real Postgres: auth, catalog, cart → order, cancel, rider assignment | `backend/tests/integration` |
| Unit and e2e (web) | Vitest, Playwright | Session and pass-through rules; user flows and layout at six screen sizes on the real backend (details in [WEB.md](WEB.md) §4) | `web/tests` |
| Static | `tsc --noEmit` (TypeScript 7), Oxlint | All four apps | each app |
| Smoke / E2E | Node script against a running API | Guest browse → register → cart/coupon → order → admin confirm/pack/assign rider/deliver → coins, review, return → buy-now cancel; checks the response fields both clients read | `tests/smoke/run.mjs` |
| Manual | Checklist below | Mobile UX on Android/iOS, admin flows | — |

## 2. Running

```bash
# backend
cd backend
pnpm test            # all tests
pnpm test:unit       # unit only, no DB needed
pnpm test:int        # integration, needs TEST_DATABASE_URL
pnpm test:coverage   # both, with a coverage report in backend/coverage; CI shows the same table on each run's page
pnpm typecheck && pnpm lint

# admin
cd frontend && pnpm typecheck && pnpm lint && pnpm build

# mobile
cd mobile && yarn typecheck && yarn lint
yarn test                              # jest-expo unit tests
yarn test tests/voice-query.test.ts    # one file
yarn test -t "never re-prompts"        # one case by name

# customer web store (docker compose up -d postgres mailpit)
cd web && pnpm test && pnpm test:e2e    # see WEB.md §4

# smoke, from the repo root (API must be running and seeded)
node --env-file=backend/.env tests/smoke/run.mjs
```

## 2a. Before merging to staging (local, no pull request)

Owner decisions, 2027-01-01 and 2027-01-02: our own work is tested and merged locally, then `staging` is pushed once. That one push runs CI and
deploys the changed apps to the staging sites. The owner releases to production with a button ([DEPLOYMENT.md](DEPLOYMENT.md) §0c). A pull request would run the same checks a second time.
GitHub does not charge for standard runners in public repositories ([GitHub docs](https://docs.github.com/en/billing/concepts/product-billing/github-actions), checked
2027-01-01), so today this saves time; it saves money if the repository becomes private.

1. Start the test services: `docker compose up -d postgres mailpit`.
2. For each app you changed, run what CI runs:
   - `backend/`: `pnpm typecheck`, `pnpm lint`, `pnpm test:unit`, `pnpm test:int`. A backend change also needs the web e2e run.
   - `web/`: `pnpm typecheck`, `pnpm lint`, `pnpm test`, then `E2E_LAYOUT=quick pnpm test:e2e`. On a computer with 8 GB of memory add `E2E_WORKERS=2`.
   - `frontend/`: `pnpm typecheck`, `pnpm lint`. `mobile/`: `yarn typecheck`, `yarn lint`, `yarn test`.
3. New migration? CI applies it before the deploy: to `launch-test` from `staging`, to `production` from `main`. Keep it additive, because the old API runs on the new schema for some minutes.
4. Commit on the feature branch, then: `git switch staging`, `git pull --ff-only`, `git merge origin/main`, `git merge <branch>`, `git push origin staging`.
   If the pull brought new commits that touch the same app, run its checks again after the merge and before the push.
5. Push as **AnuragGupta181** only. Before pushing, check `git remote get-url --push origin` and `git config --local user.name`. On a
   shared computer never push with another person's GitHub login, and do not switch the computer's default account.
6. Watch the CI run on `staging`. After the owner's release, watch the run on `main`: it tests again and rolls back if the live check fails.

`pnpm test:unit` also connects to the database when `TEST_DATABASE_URL` is set. Without Docker, run it with that variable empty.

## 3. Test database

Integration tests use `TEST_DATABASE_URL`. **Never point it at production.** Two options:

- A **Neon branch** created from the main branch, e.g. `test`. It is cheap and isolated.
- Local Postgres from `docker compose up -d postgres`: `postgresql://haat:haat@localhost:5432/haat_test`.

For example: `TEST_DATABASE_URL="postgresql://haat:haat@localhost:5432/haat_test?schema=haat_test"`.

Tests never use Redis: `vitest.config.ts` blanks `UPSTASH_*`, so the in-memory cache driver is used, and read-through caching is off (tests write rows straight through Prisma, which bumps no version). `tests/integration/cache.test.ts` switches it on to cover invalidation.

`TEST_DATABASE_URL` must carry `?schema=<name>`. Before the run the suite applies migrations to that schema (`prisma migrate deploy`) and truncates every table (see `tests/setup/global-setup.ts`). Each test file creates its own users and products with unique suffixes, so files can run in sequence without cross-talk.

Tests never call real AI providers or Typesense: `vitest.config.ts` blanks `AI_*` and `TYPESENSE_*`. Search tests inject a fake provider (`setAiConfig`) and an in-memory index (`setSearchIndex(new MemorySearchIndex())`); `tests/unit/typesense-driver.test.ts` checks the HTTP calls the real driver makes. To try ranking by hand against Docker Typesense: `docker compose up -d typesense`, set `TYPESENSE_*` in `.env`, then `pnpm search:reindex`.

## 3a. Smoke test (`tests/smoke/run.mjs`)

Plain Node (no dependencies). It plays guest, customer and admin against a running, seeded API:

1. **Guest:** home feed, category tree, listing filters, facets, suggestions, trending, product detail, settings, offers. `/cart` must return 401.
2. **Customer:** register, login by phone, refresh-token rotation, address, wishlist heart, add to cart, cart count, server price summary (payable must add up), coupon apply and invalid coupon, checkout quote, place a COD order (payable must equal the quote), cart cleared, stock reserved.
3. **Admin:** customer token gets 403, dashboard, find order by number, PLACED → CONFIRMED → PACKED, an illegal jump is rejected with 409, assign rider, notification log rows written, OUT_FOR_DELIVERY → DELIVERED.
4. **Customer again:** full timeline, rider details, coins credited, in-app notifications, review, return approved by admin.
5. **Cancel flow:** buy-now order, then cancel. Stock must be restored. Logout must revoke the refresh token.

Every request has a 30 s deadline, so a hung endpoint fails with its path instead of stalling. Admin steps read `ADMIN_SEED_EMAIL` / `ADMIN_SEED_PASSWORD` (hence `--env-file=backend/.env`). Each run creates a throwaway `smoke+<timestamp>@haat.test` customer and two orders, so **run it against a dev database only**. Override the target with `API_URL`.

**Flaky network to Neon.** On some networks, opening Postgres connections to Neon occasionally stalls (reproduced with bursts of 10 parallel connects). The API guards against it: `infra/db/db-pool.ts` retries stalled connects, and `infra/db/prisma.ts` keeps connections warm and sets connect/query deadlines. If a run still fails with 500s or a `prisma migrate deploy` error in global setup, rerun before debugging.

## 4. What must always be covered

- The pricing engine handles every combination: no coupon, percent with cap, flat, below the min order, coins cap, the free-delivery threshold, and a coupon combined with coins.
- Order placement is atomic. When stock is insufficient for one line, nothing is written.
- Stock is restored on cancel. Returned goods do not go back on sale by themselves, and a replacement takes stock.
- A returned unit is refunded or refused only once, and a part refund never pays more than the customer paid.
- Coupon per-user and total limits are enforced.
- Coins are credited only on DELIVERED and reversed for refunded items.
- Illegal status transitions are rejected.
- Assigning an inactive or unknown rider is rejected. A valid assignment writes NotificationLog rows.
- Guest calls to protected endpoints return 401. A customer calling admin endpoints gets 403.
- Voice search asks the OS for microphone access only when the dialog will actually appear, and
  never re-prompts once the permission is blocked.
- A refused microphone permission ends in a cancelled sheet with a Settings action, never a crash.
- Spoken filler and punctuation are stripped from a transcript, and the query is capped at 100
  characters; prose is never recorded as a trending search term.

## 5. Manual QA checklist (release)

On a phone (by hand, adb or Maestro), sign in once and keep that session: the app stores it and
refreshes it by itself.

- Run everything that needs a signed-in shopper on that one session. Leave sign-up, logout and
  password checks for the end.
- Clear the app's data (`adb shell pm clear`, Maestro `clearState`) only for the checks that need a
  fresh install or a guest. Resetting the database also ends the session.
- In a Maestro flow, run the login steps only when the login screen shows (`runFlow` with
  `when: visible`).
- Never copy a session to another device or script. Refresh tokens work once, so both get signed out.

- [ ] Fresh install: splash → onboarding → home as guest
- [ ] Guest taps Add to cart → login sheet → after login the item is in the cart
- [ ] Search suggestions, filters and sort combinations
- [ ] Voice search: allow the mic prompt → partial text appears → transcript fills the box and suggestions render, with no automatic navigation
- [ ] Voice search: deny the prompt → sheet cancels, inline alert appears; deny permanently then reopen → no second OS prompt, **Open Settings** reaches the Haat app settings page
- [ ] Voice search: switch to हिन्दी and dictate Hindi; and dictate in aeroplane mode to prove recognition is on-device
- [ ] Product with variants: switching variant updates the price, MRP and stock
- [ ] Coupon apply and remove, invalid coupon message
- [ ] Coins toggle shows the correct deduction and cap
- [ ] Place a COD order and see the success screen and order in the list
- [ ] Admin: confirm → pack → assign rider → the customer gets email/WhatsApp, the rider's name and phone show in the app
- [ ] Mark delivered → coins credited in the app
- [ ] Cancel flow restores stock (check the admin inventory)
- [ ] Return flow: ask with a photo, open the code at the counter, then an exchange, a cash refund, a UPI refund and a refusal
- [ ] Admin CRUD for every entity; image upload
- [ ] Android back button behaviour, keyboard avoiding on forms, small screens (360 dp)
