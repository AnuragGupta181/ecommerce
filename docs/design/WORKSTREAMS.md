# Blue theme rollout: who owns what

Two Claude Code sessions roll out the blue theme at the same time, in the **same working tree**
(`/home/ubuntu/Anurag/Coding/Projects/Khaira/ecommerce`, branch `main`). Each session may run
several sub-agents. This file keeps them from colliding. Read it before every work block.

## Status (2026-12-02)

| Area | State |
|---|---|
| Shared design kit: `docs/DESIGN.md`, `docs/design/README.md`, `docs/design/tokens.json`, `docs/brand/*-blue*.svg` | done (web session) |
| Database: yellow placeholder image URLs turned blue (migration `20261202000000_blue_placeholder_images`, applied to the dev DB) | done |
| Backend colours: emails, invoice PDF, Excel reports | done |
| Web store `web/`: home page, global tokens, header, footer, line art | done |
| Web store `web/`: catalog, cart/orders, account/support pages | done |
| Web e2e run and review (`E2E_LAYOUT=quick`: flows plus 375 and 1920 layout with axe) | done, all green |
| Brand name and codes: customer-facing "Haat" is "GroLo" on web and in the backend. Coupon `GROLO50`, referral codes `GROLO4X8K` (old HAAT codes still resolve), new order numbers `GL...`. Migrations `20261202010000`, `20261202020000`, `20261202030000`. Slugs, cookies, headers and app IDs keep "haat" | done for web and backend; mobile: see [MOBILE-PROMPT-BRAND.md](MOBILE-PROMPT-BRAND.md) |
| Mobile app `mobile/` | blue theme, Baloo 2 + Mukta, GroLo name, decor and motion done; GroLo codes, Icons8 credit and taller basket done (mobile session, not pushed); notes in [mobile-notes.md](mobile-notes.md) |
| Admin portal `frontend/` | still yellow, later |

## Ownership

| Path | Owner | Others |
|---|---|---|
| `web/**` | web session | never edit |
| `backend/**` (code, schema, migrations, seed) | web session | never edit; ask the owner if the app needs an API change |
| `docs/DESIGN.md`, `docs/design/README.md`, `docs/design/tokens.json`, `docs/brand/**`, `docs/adr/**`, `docs/WEB.md`, `AGENTS.md` | web session | read only |
| `mobile/**` | mobile session | never edit |
| `docs/design/mobile-notes.md` | mobile session | read only. The mobile session writes its decisions and any request for the shared kit here |
| `docs/PLAN.md` | each session edits only its own section | |
| `docs/design/WORKSTREAMS.md` (this file) | either, status table rows of its own area only | |

If a session needs a change in a path it does not own, it writes the request (in
`docs/design/mobile-notes.md` for mobile, or in its final report for web) and asks the owner.
It never edits the file itself.

## Git rules (both sessions, every agent)

- Commit small and often, so the other side can follow along with `git log --oneline -15`.
- Commit **only your own paths**: `git add <paths>` then `git commit -m "<scope>: ..." -- <paths>`.
  Never `git add -A`, `git add .`, `git commit -a`, `git stash`, `git checkout -- .`, `git restore .`,
  `git reset`, `git rebase`, `git clean`. Those touch the other session's files.
- Scope prefixes: `web(...)`, `backend(...)`, `docs(...)` for the web session; `mobile(...)` and
  `docs(mobile)` for the mobile session.
- On `index.lock`, wait a few seconds and retry. Do not delete the lock.
- **Never push.** A push to `main` deploys to production. The owner pushes when ready.
- No `rm` or `mv` (repo guardrail). Copy with `cp`; leave old files in place and mark them legacy.

## Runtime rules

- The backend dev server (:4000) and web dev server (:3001) are already running. Do not restart
  or stop them. Mobile uses Metro on :8081 against the same backend.
- Web e2e uses its own ports (:3100, :4100) and a local `web_e2e` schema; only the web session runs it.
- Do not run backend migrations, seeds or `prisma migrate dev` from the mobile session.

## Shared values

The palette, type, motion and asset paths live in [README.md](README.md) and
[tokens.json](tokens.json). Both apps take values from there; neither invents new colours. A new
token is added by the web session on request.
