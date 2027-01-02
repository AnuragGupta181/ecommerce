# AGENTS.md

Guidance for AI coding agents (and humans) working in this repository.

## Project

**Haat** is a Flipkart-style e-commerce platform for a local business:

- `backend/`: Node.js, Express 5, TypeScript (ESM), Prisma 7, PostgreSQL (Neon). This is the **only** backend. Both clients use it.
- `frontend/`: Next.js 16 admin dashboard and inventory management. It uses a BFF pattern: SSR Server Components, Server Actions and httpOnly cookie sessions.
- `mobile/`: Expo (React Native) customer app with Expo Router.
- `web/`: Next.js 16 customer web store, the app in a browser. Same backend, blue theme shared with the mobile app ([docs/WEB.md](docs/WEB.md), ADR 0008).
- `docs/`: PRD, architecture, design, flows, API, database, testing and deployment. **Read [docs/PLAN.md](docs/PLAN.md) first.** It is the living task list. Tick tasks as you finish them.

## Commands

| Where | Command | Purpose |
|---|---|---|
| backend | `pnpm dev` | API with watch on :4000 |
| backend | `pnpm db:migrate` / `pnpm db:seed` | Prisma migrate (dev) / seed |
| backend | `pnpm test`, `pnpm typecheck`, `pnpm lint` | quality gates |
| frontend | `pnpm dev`, `pnpm build`, `pnpm typecheck`, `pnpm lint` | admin |
| mobile | `yarn start`, `yarn typecheck`, `yarn lint` | Expo app (add native deps with `npx expo install`) |
| web | `pnpm dev`, `pnpm test`, `pnpm test:e2e`, `pnpm typecheck`, `pnpm lint` | customer web store on :3001 (e2e needs Docker Postgres + Mailpit) |
| root | `node --env-file=backend/.env tests/smoke/run.mjs` | end-to-end smoke against a running API (dev DB only) |

Use **pnpm** in `backend/`, `frontend/` and `web/` (shared store at `D:/.pnpm-store`, set globally with `pnpm config set store-dir D:/.pnpm-store --location=global`), and **Yarn** in `mobile/`. Each app has its own `package.json` and lockfile.

## Rules

1. **Money is integer paise.** Never use floats for money. Format only at the edges (`formatINR`).
2. **Backend layering:** `*.routes.ts` (thin handlers) → `*.service.ts` → Prisma. Services throw `AppError`. Route handlers never call Prisma. Side effects such as notifications go through `inBackground()` after the transaction commits.
3. **Validate every input with Zod** in `*.schema.ts`. Inferred types are the source of truth.
4. **Multi-write business operations run in `prisma.$transaction`.** Notifications are sent *after* commit and must never throw into the caller.
5. **Pricing logic lives only in `backend/src/modules/pricing/pricing.ts`.** It is pure and unit tested. Clients display server-computed numbers. They never compute totals themselves.
6. **Order status changes go through `order-status.ts`** (the transition table). Do not set `order.status` directly anywhere else.
7. **Marketplace** (design: [docs/MARKETPLACE.md](docs/MARKETPLACE.md)):
   - Shop stock changes only through `modules/branch-stock/branch-stock.service.ts`. Admins never edit vendor stock.
   - Delivery fees come only from `modules/pricing/delivery.ts`, and subscription maths only from `modules/pricing/subscription.ts`. Both are pure and unit tested.
   - Vendor routes are mounted under `/vendor`, guarded by `vendorOnly`, and scope every query to `req.auth.vendorId`. Use `tradingForWrites` so suspended shops become read-only.
   - Record vendor and admin actions with `audit()` inside the same transaction.
   - Location comes from the `X-Location` header (`requestPoint`). Never trust a client-sent price or fee.
8. **Admin and vendor portal (Next.js):**
   - All backend calls go through `lib/server/api.ts` (`server-only`).
   - Mutations are Server Actions that re-check the session.
   - Request-time data sits behind `<Suspense>`, because `cacheComponents` is on.
   - Read `frontend/node_modules/next/dist/docs/` before using unfamiliar Next 16 APIs. Your training data may be outdated.
9. **Mobile:**
   - Code lives under `mobile/src/`: routes in `src/app/`, everything else outside it.
   - Server state uses React Query hooks in `src/hooks/`.
   - Session state uses the Zustand store in `src/lib/auth-store.ts`.
   - Guest-protected actions go through `useRequireAuth().guard(...)`.
10. **Design:**
   - Follow [docs/DESIGN.md](docs/DESIGN.md) and the common kit in [docs/design/](docs/design/README.md): the blue theme. Alice blue page `#F0F6FC`, white cards, navy `#0B3D6B` actions with white text, ink `#0B1F33`, one tan accent `#D69A5E` (decoration only, never body text). Applies to `web/` and `mobile/`. The admin portal (`frontend/`) keeps the yellow `#FFC727` for good; it is not being moved to blue.
   - Text on navy is white, text on light surfaces is ink or navy. Every text pairing must meet WCAG AA.
   - No gradients, glassmorphism or emoji decoration.
   - No emoji in code or what it outputs: UI copy, notifications, seed and log output. Docs may use emoji. Icons are Lucide (`lucide-react` / `lucide-react-native`); use Icons8 only for the rating star, the line-art illustrations, and where Lucide has no fitting icon ([ADR 0009](docs/adr/0009-icons-lucide-no-emoji.md), credit in [docs/CREDITS.md](docs/CREDITS.md)).
11. **Secrets** live only in `.env` files, which are gitignored. Never commit or print credentials. Update `.env.example` when adding variables.
12. **Code style:**
    - Small focused files, named exports, no default exports except where frameworks require them.
    - No `any`.
    - Comments explain *why*, not *what*.
13. **Keep docs in sync.** When you add an endpoint, update [docs/API.md](docs/API.md). When you change the schema, update [docs/DATABASE.md](docs/DATABASE.md).

## Agent guardrails

Binding for every coding agent. Full detail: [docs/PROJECT-CONTEXT.md](docs/PROJECT-CONTEXT.md). Decisions: [docs/adr/README.md](docs/adr/README.md).

1. **Read first.** Before changing code, read `AGENTS.md`, `docs/PROJECT-CONTEXT.md` and any relevant ADR in `docs/adr/`.
2. **Write allowlist.** Write only to paths in `.cursor/hooks/policy.json` (`write.allow`). Never edit the policy yourself without explicit owner approval. If a path is blocked, stop and ask. Do not work around it.
3. **No destructive ops.** No delete, rename, move or overwrite of files unless the policy is updated. Never run `rm`, `git reset --hard`, `git clean` or a force push.
4. **No privilege escalation.** Never use `sudo`, `su`, `doas` or `pkexec`.
5. **Never bypass hooks.** No `--no-verify`, no `core.hooksPath` changes, no disabling `.cursor/hooks.json`.
6. **Secrets.** Never print secrets or read `.env` values into output. Use `.env.example` for names only.
7. **Branches.** Use a feature branch. Never make implementation changes directly on `main`. Do not commit unless asked.
   - **Staging first, no pull requests for our own work** (owner decisions, 2027-01-01 and 2027-01-02). Run the checks locally, merge the feature branch into `staging` locally and push `staging` once, when the owner asks. It deploys to the staging sites with the `launch-test` database. The owner checks it there and presses "Release to production" in GitHub Actions, which merges `staging` into `main` and deploys. Never push `main` yourself unless the owner asks for it. Put one feature on `staging` at a time. Steps: [docs/TESTING.md](docs/TESTING.md) §2a, decision: [ADR 0017](docs/adr/0017-staging-and-release-button.md). Dependabot still uses PRs to `main`.
8. **Verify narrowly.** After a change, run only the relevant checks (see testing table in PROJECT-CONTEXT). Report failures with their output.
9. **Docs.** Update docs in the same change when architecture, API or schema changes. Record hard-to-reverse decisions as an ADR.
10. **Pull first, before every task.** Before starting any work, run `git pull --ff-only` on the current branch, so you build on what is already on the remote (Dependabot and other sessions push to `main` often). If it fails, or the working tree has uncommitted changes that block it, stop and tell the owner. Do not force it with a reset, stash or rebase on your own.

<!-- codex-notification:instructions -->
## Codex notification signals

For the Codex notification extension, put exactly one of these hidden Markdown comments on its own line at the end of a final reply when applicable:

- <!-- codex-notification:question --> only when you have asked a question and are waiting for the user's answer before you can proceed.
- <!-- codex-notification:task-complete --> only when the entire requested task is complete, relevant checks have passed, and no required work, approval, clarification, deployment or external verification remains pending.

Do not emit a completion signal merely because a turn ended, a plan step finished, a subagent finished, work was interrupted, or you are blocked or waiting for input. If you are continuing independently, emit neither signal. These signals declare your status; they do not independently verify correctness. Never put them inside code fences or quote them as examples in the final reply.
<!-- /codex-notification:instructions -->
