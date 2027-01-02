# 0008. Customer web store as a separate Next.js app with a same-origin API pass-through

- Status: Accepted
- Date: 2026-11-29
- Deciders: repository owner

## Context

Customers can only shop in the mobile app. We want the same store on the web: same features, same
backend, same prices, no home page (the store is the landing page), and sign-in only when the
shopper acts (add to basket, wishlist, buy). The admin/vendor portal (`frontend/`) is a private,
cookie-session BFF for staff; the customer site is public and has different caching, SEO and
release needs.

## Decision

1. **A separate app, `web/`** (Next.js 16, React 19, Tailwind 4, pnpm, its own lockfile and Vercel
   project). It shares only the backend with `frontend/` and `mobile/`. Pure helpers are copied from
   `mobile/src/lib` (pricing labels, cart conflicts, idempotency, geo, membership…) with their tests.
2. **Tokens stay on the server.** Login, signup and logout are Server Actions that write httpOnly
   cookies (`haat_web_at`, `haat_web_rt`). `proxy.ts` rotates the access token before rendering and
   sends guests on account pages to `/login?next=…`. Only `CUSTOMER` sessions are accepted.
3. **Client components call `/api/*` on the same origin**, a route handler that forwards to the
   backend with the session token and the shopper's location (`X-Location` from the `haat_loc`
   cookie). It is not an open relay: an allow-list of shopper endpoints, no token-minting auth
   routes, and writes need our `x-haat-web` header plus a same-origin `Sec-Fetch-Site`/`Origin`
   (CSRF). This lets the web reuse the app's React Query hooks almost unchanged.
4. **The shopper's IP is forwarded for rate limits.** Every web request reaches the API from the web
   server, so per-IP limits would lump all shoppers together. The web sends `X-Haat-Client-IP`
   alongside `X-Haat-Proxy-Secret`; the backend trusts the IP only when the secret matches
   `WEB_PROXY_SECRET` (timing-safe compare). Unset → the header is ignored.
5. **Design for `web/` only**: a market-stall theme in red `#b94b3e` and cream `#f4e7cd` (awning,
   bunting, wooden shelves, chalkboard price tags, woven basket), adapted from bonkersui's
   MarketStall. The app and portal keep the yellow theme of DESIGN.md. Flat surfaces, no gradients
   or glass; every text colour pair checked for WCAG AA.
6. **TypeScript 7 for type checking** (`typescript7` alias, as in the backend) with TypeScript 6 as
   `typescript` for Next's build and ESLint, which still need the JavaScript compiler API.
   Superseded by [ADR 0018](0018-typescript-7-oxlint.md): TypeScript 7 only, with Oxlint.

## Consequences

- A second public Vercel project and its env (`API_URL`, `WEB_PROXY_SECRET`); the backend needs the
  same `WEB_PROXY_SECRET`.
- New shopper endpoints must be added to `web/lib/server/forward-rules.ts` before the web can call them.
- Feature parity with the app is tracked in [WEB.md](../WEB.md) §5 and enforced by e2e tests.
