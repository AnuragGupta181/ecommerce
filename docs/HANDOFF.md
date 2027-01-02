# Handoff: continue on another computer

> Written 2027-01-01, updated 2027-01-02, for the next chat and computer. Tasks live in [PLAN.md](PLAN.md); this page says where things
> stand and what Git does not carry. The repository is public: no passwords, keys or tokens here.

## State of the branches on 2027-01-02

| Work | Where | State |
|---|---|---|
| Search by tags, address pins, shop maps, GST on orders | `main` | Live. The GST migration has run on both Neon branches |
| Maps in the phone app | `main` | Live in the browser version. Phones need an Android build: an Expo account of the business, or the Android SDK |
| Return policy by category | `main`: [ADR 0016](adr/0016-return-policy-by-category.md) | Built and tested on 2027-01-02, pushed to `main` for deploy. The migration has run on both Neon branches and set the categories' starting rules. The phone app needs a new Android build |
| Online payments (Razorpay), backend for orders | `feat/razorpay-payments` | Pushed, **not merged or deployed**. The code is older than the final rules and needs correcting: [RAZORPAY.md](RAZORPAY.md), "Code to correct". It conflicts with `main` in `schema.prisma` and `orders.service.ts` |
| AWS hosting, phase 1 | `feat/aws-phase-1` | Deferred ([ADR 0012](adr/0012-aws-hosting-terraform.md)) |

**The documents are final, the Razorpay code is not** (owner, 2027-01-02). Returns: the admin sets rules by category, a shop's own rule wins, and everything is
settled at the shop counter with a new item, cash or an online refund. Returns are built; **Razorpay is next.** Correct the code on the branch before merging it.

**Typesense is off** (2027-01-02): the owner emptied `TYPESENSE_URL` and `TYPESENSE_API_KEY` on `haat-api` and redeployed. Search runs on Postgres.

## Where things stand

- **Live and working:** API, store, admin and the Expo web build ([DEPLOYMENT.md](DEPLOYMENT.md) §0). The API uses the
  new Neon project `grolo-india`, branch `production` since 2027-01-02. `launch-test` is the staging database ([DEPLOYMENT.md](DEPLOYMENT.md) §0c).
- **Shops enter real products** on the live portal since 2027-01-02. Never test there; use staging.
- **Tested on the live API (2026-12-31):** sign-up code by email, registration, login, home and product pages.
- **Not tested:** sign-up in the store's own page (the security check blocks automated browsers), Gmail and Outlook
  delivery.
- **Products do not show on the store yet.** That is expected: customers see a product only after an approved shop lists it.
- **Catalogue:** 20 categories and 26 products in both branches, matching `backend/prisma/seed-data/catalog-grocery.json`.
  All photos came from Pexels, none from Wikipedia, and are now in our Vercel Blob store. The cooking oil, tissue paper and winter gloves photos were replaced.
  Categories have no photos, and 7 innerwear sub-categories have no products.
- **Never run plain `pnpm db:seed` on the new database.** It adds demo users and the old Wikipedia photos. Use `pnpm db:seed --admin-only`.

## Next steps, in order

1. **Photos to Vercel Blob:** done on 2027-01-01. Left: upload a test photo in the admin portal and check it on the store. [ADR 0014](adr/0014-product-photos-vercel-blob.md).
2. **Owner:** sign up on https://groloindia.com with a Gmail address. The admin password is set, and the domains were connected on 2027-01-01.
3. **Owner, once paid Pro starts (about 2027-01-14):** turn on Flat Rate CDN with a spending alert (steps: [DEPLOYMENT.md](DEPLOYMENT.md) §0b).
4. **Dev:** copy the owner's own products and photos from the old Neon database. Its limit resets on 1 January.
5. **Dev, if the owner wants it:** photos for the 20 categories; a test shop and a first test order on `launch-test`.
6. **Return policy by category:** the remaining open tasks in [PLAN.md](PLAN.md#backend-and-product-follow-ups).
7. **Payments** with Razorpay, after the returns, in their own chat and branch: first correct the code ([RAZORPAY.md](RAZORPAY.md)).
8. The rest of the [launch checklist](PLAN.md#launch-checklist-work-through-it-in-order).

## Set up the new computer

1. Install Git, Node 24, pnpm, Yarn (through corepack) and, for tests, Docker.
2. Clone the repository and check out `main`.
3. Copy the environment files by USB or a password manager, never by chat, email or Git:
   `backend/.env`, `backend/.env.grolo`, `frontend/.env.local`, `web/.env.local`, `mobile/.env`. Names only are in each `.env.example`.
   `backend/.env` was checked on 2027-01-02 and points at the local Docker database, which starts empty: run `pnpm db:deploy`, then `pnpm db:seed`. `backend/.env.grolo` holds the new project's `production` URLs, so take care with it.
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
- No pull requests for our own work: test locally, merge into `staging` locally, push `staging` once ([TESTING.md](TESTING.md) §2a). The owner releases to `main` with the button.
- Look prices, limits and dashboard steps up online every time, on the official page. Never answer them from memory.
- Reply to the owner in Hinglish (Hindi in Roman letters), short and clear.
- Check costs and limits on official pages before stating them, and say what was not checked.
- A push to `staging` or `main` applies new migrations to its own database, then deploys the apps whose folders changed.

First message for the new chat: "Read docs/HANDOFF.md and docs/PLAN.md, then continue with the next step."
