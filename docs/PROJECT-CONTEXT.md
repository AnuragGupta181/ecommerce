# Project Context

Shared context for every coding agent and human working in this repository.
Read [AGENTS.md](../AGENTS.md) first, then this file, then any relevant ADR in [adr/](adr/README.md).

## 1. Architecture

```
mobile/ (Expo, Yarn) ──┐
                       ├─► backend/ (Express 5 + Prisma, pnpm) ─► Postgres (Neon)
frontend/ (Next 16, pnpm, admin BFF) ──┘                       ├─► SMTP (Mailpit in dev)
                                                               └─► WhatsApp (meta | twilio | log)
```

| Part | Stack | Role |
|---|---|---|
| `backend/` | Node.js, Express 5, TypeScript (ESM), Prisma 7 | The only backend. Both clients use it. |
| `frontend/` | Next.js 16 | Admin and vendor portal. BFF with Server Actions and httpOnly cookies. |
| `mobile/` | Expo, Expo Router | Customer app. |
| `docs/` | Markdown | Authoritative docs. Start at [PLAN.md](PLAN.md) and [ARCHITECTURE.md](ARCHITECTURE.md). |

Request flow in the backend:

```
route (auth middleware) -> handler: schema.parse() -> service -> prisma
                                                         └─► inBackground(notify...) after commit
```

## 2. Backend and database rules

- Layers: `*.routes.ts` (thin) -> `*.service.ts` -> Prisma. Route handlers never call Prisma.
- Services throw `AppError`. Handlers never map errors.
- Every input is validated with Zod in `*.schema.ts`.
- Responses use the envelope `{ data, meta? }` or `{ error: { code, message, details? } }`. Do not change it.
- Money is integer paise. Never use floats.
- Pricing logic lives only in `backend/src/modules/pricing/pricing.ts`. Delivery fees only in `pricing/delivery.ts`. Subscription maths only in `pricing/subscription.ts`.
- Order status changes go only through `order-status.ts`.
- Shop stock changes only through `modules/branch-stock/branch-stock.service.ts`.
- Multi-write operations run in `prisma.$transaction`. Notifications run after commit through `inBackground()` and must never throw into the caller.
- Vendor routes scope every query to `req.auth.vendorId`. Record vendor and admin actions with `audit()` in the same transaction.
- Backend is ESM with `NodeNext`: relative imports need a `.js` extension. Use `import type` for types.
- Import Prisma models from `src/generated/prisma/client.js` and enums from `src/generated/prisma/enums.js`, never from `@prisma/client`. The `generated/` folder is gitignored.
- No `console` in backend src. Use the pino `logger`. No `any`.
- Schema changes need a Prisma migration and an update to [DATABASE.md](DATABASE.md). Endpoint changes need an update to [API.md](API.md).
- Never run migrations or seeds against a shared or production database without the owner's approval. CI applies migrations itself: `staging` to `launch-test`, `main` to `production` ([DEPLOYMENT.md](DEPLOYMENT.md) §0c).
- Secrets live only in `.env` files. Never print, log or commit them. Update `.env.example` when adding variables.

## 3. Allowed change policy

Agent writes are limited by one central file: [.cursor/hooks/policy.json](../.cursor/hooks/policy.json).

Current write allowlist:

| Path |
|---|
| `backend/**` |
| `backend/prisma/**` |
| `.cursor/hooks/**` |
| `.cursor/hooks.json` |
| `AGENTS.md` |
| `docs/PROJECT-CONTEXT.md` |
| `docs/adr/**` |
| `.github/workflows/**` (added in step 3, owner approved CI work) |
| `CLAUDE.md`, `docs/ARCHITECTURE.md`, `docs/PLAN.md`, `docs/TESTING.md` (added in step 7, owner approved doc updates) |
| `docs/**`, `frontend/**` (owner approved on 2026-11-01 for the stock batch work; `.env` files stay denied, including `frontend/.env.local`) |
| `mobile/**` (owner added on 2026-11-02; `.env` files stay denied, including `mobile/.env`) |

Everything else is blocked, including root config and `README.md`.
Delete is blocked for every path. `.env` files are never writable (`.env.example` is).

Shell commands that are blocked by default:

| Group | Blocked |
|---|---|
| Privilege escalation | `sudo`, `su`, `doas`, `pkexec` |
| Delete, move, overwrite | `rm`, `rmdir`, `unlink`, `shred`, `mv`, `rename`, `truncate`, `git rm`, `git mv`, `git restore` |
| Destructive git | `git reset --hard`, `git clean`, force push (`--force`, `-f`, `--force-with-lease`, `+ref`, `--mirror`) |
| Permissions | recursive `chmod`, `chown`, `chgrp`, `setfacl` |
| Hook bypass | `--no-verify`, `core.hooksPath` |
| Other | `eval`, reading `.env` files with `cat`, `grep`, `head` and similar |

How to extend the policy:

1. The repository owner approves the change (for example "frontend work is approved").
2. Add the glob to `write.allow` in `policy.json` (for example `frontend/**`).
3. Run `bash .cursor/hooks/test-hooks.sh` and add a test case for the new path.
4. Update the allowlist table above and record the decision in an ADR.

Agents must not widen the policy on their own, even though `.cursor/hooks/**` is writable. A policy change needs explicit owner approval in the same task.

Hard limitations:

- The hooks protect compliant agents that load `.cursor/hooks.json` (Cursor, in a trusted workspace). They are not an OS sandbox.
- Real removal of `sudo` must be enforced by the agent runtime or by operating-system permissions (no sudoers entry, a non-root user, a container).
- Shell checks are text based. They cannot see through variable indirection or scripts that call forbidden commands internally.
- Shell writes such as `echo > file`, `cp` or `sed -i` are not covered by the write allowlist. Only the Write and Delete tools are.
- Other agents (Codex, Claude Code) ignore `.cursor/hooks.json`. They are bound only by the rules in `AGENTS.md`.

## 4. Testing expectations

Run only the checks relevant to the change. Do not run the full suite for a one-line change.

| Change | Run (in `backend/`) |
|---|---|
| Pure logic (pricing, status table) | `pnpm test:unit` or one file, for example `pnpm test tests/unit/pricing.test.ts` |
| Service, route or schema | `pnpm test:int` (needs `TEST_DATABASE_URL` with `?schema=<name>`) |
| Any TypeScript change | `pnpm typecheck` and `pnpm lint` |
| Hook or policy change | `bash .cursor/hooks/test-hooks.sh` |

Rules:

- New behaviour needs a test. Bug fixes need a regression test.
- Report failures honestly, with output. If a Neon-backed suite stalls, rerun once before debugging.
- Run the root smoke test only against a dev database. It creates real rows.

## 5. Recording architecture decisions

Write an ADR for any decision that is hard to reverse or changes a rule in this file or in `AGENTS.md`:
new dependency, schema shape, auth or pricing change, new module boundary, policy change.

- Format and steps: [adr/README.md](adr/README.md).
- Files are `docs/adr/NNNN-short-title.md`.
- Update this file and the matching docs (`ARCHITECTURE.md`, `API.md`, `DATABASE.md`) in the same change.
