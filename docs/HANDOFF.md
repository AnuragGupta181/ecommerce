# Handoff: continue on another computer

> Written 2027-01-01 for the next chat and computer. Tasks live in [PLAN.md](PLAN.md); this page says where things
> stand and what Git does not carry. The repository is public: no passwords, keys or tokens here.

## Where things stand

- **Live and working:** API, store, admin and the Expo web build ([DEPLOYMENT.md](DEPLOYMENT.md) §0). The API uses the
  new Neon project `grolo-india`, branch `launch-test`. The `production` branch stays clean until launch.
- **Tested on the live API (2026-12-31):** sign-up code by email, registration, login, home and product pages.
- **Not tested:** sign-up in the store's own page (the security check blocks automated browsers), Gmail and Outlook
  delivery, and the admin's "Forgot password".
- **Products do not show on the store yet.** That is expected: customers see a product only after an approved shop lists it.
- **Catalogue:** 20 categories and 26 products in both branches, matching `backend/prisma/seed-data/catalog-grocery.json`.
  All photos came from Pexels, none from Wikipedia, and are now in our Vercel Blob store. The cooking oil, tissue paper and winter gloves photos were replaced.
  Categories have no photos, and 7 innerwear sub-categories have no products.
- **Never run plain `pnpm db:seed` on the new database.** It adds demo users and the old Wikipedia photos. Use `pnpm db:seed --admin-only`.

## Next steps, in order

1. **Photos to Vercel Blob:** done on 2027-01-01. Left: upload a test photo in the admin portal and check it on the store. [ADR 0014](adr/0014-product-photos-vercel-blob.md).
2. **Owner:** sign up on the live store with a Gmail address, and set the admin password with "Forgot password".
3. **Owner, once paid Pro starts (about 2027-01-14):** turn on Flat Rate CDN with a spending alert (steps: [DEPLOYMENT.md](DEPLOYMENT.md) §0b).
4. **Dev:** copy the owner's own products and photos from the old Neon database. Its limit resets on 1 January.
5. **Dev, if the owner wants it:** photos for the 20 categories; a test shop and a first test order on `launch-test`.
6. **Payments** with Razorpay, in their own chat and branch: [ADR 0013](adr/0013-online-payments-razorpay.md).
7. The rest of the [launch checklist](PLAN.md#launch-checklist-work-through-it-in-order).

## Set up the new computer

1. Install Git, Node 24, pnpm, Yarn (through corepack) and, for tests, Docker.
2. Clone the repository and check out `main`.
3. Copy the environment files by USB or a password manager, never by chat, email or Git:
   `backend/.env`, `backend/.env.grolo`, `frontend/.env.local`, `web/.env.local`. Names only are in each `.env.example`.
   `backend/.env` still points at the **old** database. `backend/.env.grolo` holds the new project's `production` URLs, so take care with it.
4. Run `pnpm install` in `backend/`, `frontend/` and `web/`, and `yarn install` in `mobile/`.
5. Sign in to the command-line tools:

| Tool | Command | Account |
|---|---|---|
| Vercel | `npx vercel login` | The one that can open the `khaira-digital` team |
| Neon | `neon login --profile grolo` | The GroLo business account. The old account's project is only for step 4 above |
| GitHub | `gh auth login` | One with write access. Pushes are made in its name |

## Claude Code connections (MCP)

Plugins and MCP servers belong to a computer, so a new one needs both the install and the login. A new Claude
account on the same computer needs only the logins.

| Server | Install in a terminal, or in Claude chat for `/plugin` | Needed for |
|---|---|---|
| Vercel | `/plugin install vercel@claude-plugins-official` | Projects, logs, Blob |
| Resend | `/plugin install resend@claude-plugins-official` | Email delivery checks |
| Neon | `/plugin marketplace add neondatabase/agent-skills`, then `/plugin install neon-postgres@neon` | Database |
| GoDaddy | `claude mcp add --transport http godaddy https://mcp.godaddy.com` | Domain work only |
| Cloudflare | `claude mcp add --transport http cloudflare https://mcp.cloudflare.com/mcp` | DNS and Turnstile only |

Then type `/mcp`, choose a server and press **Authenticate**. Check the account in the browser before allowing it.
On 2027-01-01 all five were waiting for a login. The Vercel and Neon command-line tools can do the same work.

## Working rules agreed with the owner

- The owner commits and pushes. Agents do not, unless asked.
- No pull requests for our own work: test locally, merge into `main` locally, push `main` once ([TESTING.md](TESTING.md) §2a).
- Look prices, limits and dashboard steps up online every time, on the official page. Never answer them from memory.
- Reply to the owner in Hinglish (Hindi in Roman letters), short and clear.
- Check costs and limits on official pages before stating them, and say what was not checked.
- A push to `main` deploys the apps whose folders changed, but it never runs migrations. Run each new migration on both Neon branches first.

First message for the new chat: "Read docs/HANDOFF.md and docs/PLAN.md, then continue with the next step."
