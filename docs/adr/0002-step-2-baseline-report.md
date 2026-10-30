# 0002. Step 2 baseline report

- Status: Accepted (a record, not a decision)
- Date: 2026-10-30
- Branch: `codex/step-2-baseline-architecture` (created from `chore/agent-guardrails`, clean tree, `main` untouched)

## Context

Before restructuring, record what passes today. No source code was changed to make checks pass.

Environment: Node v24.14.1 through nvm. `pnpm` refuses to run here because `/home/ubuntu/package.json` (outside the repo) sets `"packageManager"` to yarn.
So the underlying binaries from each app's `node_modules/.bin` were run directly. They are the same tools the package scripts call.

## Results

| App | Command | Result | Time |
|---|---|---|---|
| backend | `pnpm install --frozen-lockfile` | PASS. Installed the 4 missing packages. No tracked file changed. | 94 s |
| backend | `pnpm typecheck` | PASS. (Before install and `prisma generate`: 400 errors, then 4 missing-module errors.) | 7 s |
| backend | `pnpm lint` | PASS | 3 s |
| backend | `vitest run tests/unit` | PASS, 5 files, 55 tests | 25 s |
| backend | `vitest run tests/integration` | PARTIAL: 1 of 4 files passed, 36 tests passed, **8 failed**. Failures seen were 30 s test timeouts (subscriptions tests in `marketplace-ops.test.ts` and two other files). The full list of failing names was not captured. | 791 s |
| frontend | `next typegen` then `tsc --noEmit` | PASS | 8 s |
| frontend | `eslint` | PASS | 11 s |
| frontend | tests | none exist (no test script) | n/a |
| mobile | `tsc --noEmit` | PASS | 4 s |
| mobile | `jest` | PASS, 3 suites, 40 tests | 5 s |
| mobile | `expo lint` | PASS | 9 s |
| root | `tests/smoke/run.mjs` | SKIPPED. No API runs on `localhost:4000`, and the only configured database is remote. | n/a |

## Environment limits and findings

- Database connect problem: from this machine the Neon host takes about 560 to 820 ms to accept a TCP connection. Node 24 gives each address only 250 ms (`autoSelectFamilyAttemptTimeout`), so every attempt fails with `ETIMEDOUT`, and IPv6 gives `ENETUNREACH` (no IPv6 route). Prisma CLI and plain TCP are fine.
  Workaround used for test runs only, no file changed: `NODE_OPTIONS=--network-family-autoselection-attempt-timeout=3000`.
- Integration failures are timeouts at 30 s. With a round trip of more than 500 ms per query, multi-query tests are likely too slow here. This is a likely cause, not a proven one. Re-run from a machine near the database (or a local Postgres from `docker-compose.yml`) to confirm.
- `pnpm` through corepack is blocked by a `packageManager` field in `/home/ubuntu/package.json` (outside the repo). The standalone pnpm at `~/.local/share/pnpm/pnpm` works.
- Once, `pnpm test:unit` failed in global setup (`prisma migrate deploy`) and passed on direct re-run. Treat as a transient Neon stall (see docs/TESTING.md 3a).
- The Prisma client in `backend/src/generated/` was regenerated (gitignored, no tracked file changed).

## Consequences

- Typecheck, lint and unit tests are green for all three apps. This is the baseline for later steps.
- Backend integration is not green here (8 timeouts). Compare against this number after each restructuring step, ideally from a machine close to the database.
- Smoke is unverified in this environment.
