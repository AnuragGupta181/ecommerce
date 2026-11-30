# 0010. Customer-facing brand: GroLo India, staged rollout

- Status: Accepted
- Date: 2026-11-30
- Deciders: repository owner

## Context

The owner chose a new name and logo: "GroLo" with "INDIA" underneath, in ink on yellow, with a
smile in the G. The reference was a WhatsApp image, so the logo was redrawn as vector paths in
the project's own colours. The old name "Haat" appears in about 100 UI strings across the three
apps. It is also in identifiers that are expensive to change: the app's bundle and package IDs
(`com.haat.app`), the Expo slug and scheme, cookie names (`haat_*`), headers (`X-Haat-*`), local
storage keys and the Vercel project names.

## Decision

1. **Step 1, front end only:** the logo, favicon and app icons in `web/`, `frontend/` and
   `mobile/`, and the browser tab titles ("GroLo" / "GroLo India"). The same step adds a web
   store footer with the logo. Lines that sit beside the logo ("Haat Partner", "Sell on Haat" in
   the portal) change with it. The web store uses brown-on-cream and cream-on-wood versions; the
   portal and app use ink on yellow or white. Masters are in `docs/brand/`.
2. **Step 2, later:** UI copy that names the brand ("Haat coins", "Haat support", "on Haat" and
   the like) becomes "GroLo …".
3. **Not changed:** app IDs, slug, scheme, project names, the mobile display name in `app.json`,
   cookies, headers, storage keys and anything in `backend/`. Changing these would break installed
   apps, sessions and deploys, and users never see them.
4. **Later, separate decision:** the mobile app may move from yellow to the web store's brown and
   wood theme.

## Consequences

- During step 1, screens show the GroLo logo next to copy that still says "Haat" (for example,
  "Haat coins"). Step 2 removes that mismatch.
- The logo geometry is copied into one `Logo` component per app. A change to the logo means
  updating all three components and the SVGs in `docs/brand/`.
- A new mobile icon and splash only show after a fresh native build.
