# Prompt: blue theme for the mobile app

Paste everything below the line into a new Claude Code chat opened in
`/home/ubuntu/Anurag/Coding/Projects/Khaira/ecommerce`.

---

You are the **mobile session**. Your job: move the GroLo Expo app in `mobile/` from the old yellow
theme to the approved **blue theme**, the same one the web store now uses. Use multiple sub-agents
running on the **Sonnet** model, one per area listed below, in parallel. You review their work
yourself before you report.

## Another session is working at the same time

A second Claude session (the **web session**) is working in this same folder and on the same branch
(`main`). It owns `web/`, `backend/` and the shared design docs, and it is restyling the web store
pages right now. You must not collide with it:

1. Read `docs/design/WORKSTREAMS.md` first and follow it exactly. You own `mobile/**` and
   `docs/design/mobile-notes.md` only. Everything else is read only for you.
2. Commit only your own paths: `git add <paths>` then `git commit -m "mobile(...): ..." -- <paths>`.
   Never `git add -A`, `git add .`, `git commit -a`, `git stash`, `git restore .`, `git reset`,
   `git rebase` or `git clean`. These would touch the web session's files.
3. Commit after every small finished piece, so both sessions can follow progress with
   `git log --oneline -15`. Run that before each commit. End each commit message with a blank line
   and the Co-Authored-By line for the model that wrote it.
4. **Never push** (a push to main deploys). No `rm`/`mv`. Never read or print `.env` values.
5. Do not restart the backend (:4000) or web (:3001) servers. Do not run migrations or seeds.
   The database is already blue: placeholder product images are now light blue `#DCEAF7` with navy
   text.
6. If you need a new token, an API change or a change in a shared doc, write the request under
   "Requests to the web session" in `docs/design/mobile-notes.md` and ask the owner. Do not edit
   it yourself.

## Read before you start

- `AGENTS.md`, `CLAUDE.md` (mobile section), `mobile/AGENTS.md` (Expo SDK 57: check versioned docs,
  add packages only with `npx expo install`, Yarn not pnpm, routes in `src/app/`, everything else
  outside it).
- `docs/DESIGN.md`: the blue design spec, common to web and mobile.
- `docs/design/README.md`: palette, component patterns, the **motion catalogue** and the
  **asset index** (exact file paths for logos, app icons, the star icon and the illustrations).
- `docs/design/tokens.json`: all values, including `mobileMapping`, which maps every key of
  `mobile/src/lib/theme.ts` to its new blue value.
- Reference implementation on web (read only): `web/app/globals.css`, `web/components/market/decor.tsx`
  (bunting flags), `web/components/decor/line-art.tsx`, `web/components/store/nearby-stalls.tsx`
  (auto carousel), `web/components/layout/bottom-tabs.tsx` (tab redraw), `web/components/layout/basket-link.tsx`
  (floating basket), `web/components/product/product-crate.tsx` (compact card). The web store runs on
  http://localhost:3001 if you want to look at it.

## Scope and rules

- **Recolour and add the listed motion. Do not redesign.** Keep screens, layouts, flows, copy, routes
  and component APIs as they are. Do not rewrite or merge files that only need new colours.
- Same approach as web: change values in `mobile/src/lib/theme.ts` and keep its key names, so most
  components update without edits. Then fix only the places that break the new rules.
- The old rule "ink on yellow, never white on yellow" is inverted: on navy `#0B3D6B` text is
  **white**. Find every place that draws text or icons on `brand500`/`brand600` and make it white,
  and every place that draws ink on a navy surface.
- Fonts: `docs/DESIGN.md` and `tokens.json` (`mobileMapping.fonts`) say the app moves to Baloo 2
  (headings) and Mukta (body) to match web. Ask the owner first, before you start, whether to
  switch now. Until they say yes, keep Plus Jakarta Sans. Spacing scale stays.
- Tan `#D69A5E` is decoration only, never body text. Text tan is `#9A5A1F`.
- Accessibility: WCAG AA contrast, touch targets of at least 44 pt, screen-reader labels unchanged,
  every motion off when `AccessibilityInfo.isReduceMotionEnabled()` (or Reanimated
  `useReducedMotion`) is true.
- No emoji, no gradients, no glass effects. Lucide icons (`lucide-react-native`) stay; Icons8 only
  for the star PNG and the line-art illustrations.
- Animations with `react-native-reanimated` 4 (installed) and `react-native-svg` (installed).
  Animate transform and opacity only.

## Work split (one Sonnet agent each, run in parallel, disjoint files)

1. **Theme and brand.** `mobile/src/lib/theme.ts` (new values from `mobileMapping`),
   `mobile/src/components/brand/logo.tsx` (word navy `#0B3D6B`, "INDIA" tan text `#9A5A1F`, white
   variant on navy), `mobile/app.json` (`backgroundColor` `#0B3D6B` for the adaptive icon and splash).
   App icons: regenerate `mobile/assets/icon.png` (1024), `android-icon-foreground.png`,
   `android-icon-background.png`, `android-icon-monochrome.png`, `splash-icon.png` and
   `favicon.png` from `docs/brand/grolo-icon-blue.svg` (navy tile, white G inside the Android safe
   zone), same file names and sizes as today. `web/app/apple-icon.png` shows the finished look.
   Render with any available SVG renderer (cairosvg, rsvg-convert, Inkscape or headless Chrome) and
   look at every PNG before committing.
2. **Assets and decor components.** Copy (with `cp`) `web/public/illustrations/*.webp` to
   `mobile/assets/illustrations/` and `web/public/icons/star-icons8.png` to
   `mobile/assets/icons/`. Build, as new files under `mobile/src/components/decor/`:
   - `bunting.tsx`: a string of triangular SVG flags (navy, tan, light blue `#5B8DC4`, pale
     `#9CC0E6`) across the top of the home header that sways like web (`sway` 4.2 s ease-in-out,
     rotate -1.3 to +1.3 deg, alternate flags on the `swing` 5.2 s timing).
   - `line-art.tsx`: faint, tilted illustrations (8 to 12% opacity, tilts between -10 and +10 deg,
     a few floating 6 s, translateY 0 to -8) placed behind screen content at the edges, half
     off-screen allowed, never taking touches (`pointerEvents="none"`).
   - `header-rider.tsx`: the courier bike drawing riding right to left along the bottom edge of
     the home header, 30 s linear loop, 35% opacity.
   Use them on Home, Categories, Search, Shop and Offers-style screens only. Not on cart, checkout,
   login, orders, tickets or account (forms stay calm). `mobile/src/components/ui/page-backdrop.tsx`
   (grocery photo backdrop) stays as it is unless it clashes; say so in mobile-notes.md.
3. **Home and catalog screens.** `mobile/src/components/home/*`, `product/*`, `shop/*`, `search/*`
   and their routes. Nearby shops become an auto-advancing carousel like web (advance every 3.5 s,
   pause while touched, a Pause/Play button, no movement under reduced motion). Banner carousel
   keeps its behaviour, recoloured. Product cards match the web compact card: white card, thin line
   border `#C8D9EB`, light blue image area, bold price, struck MRP, green % off, the yellow star
   image for ratings, navy "Add to basket" button with white text, wishlist heart.
4. **Navigation and basket.** `mobile/src/components/navigation/pill-tab-bar.tsx`: active tab on a
   soft `#E2EDF8` pill, navy icon and label; on every tap the icon redraws stroke by stroke and pops
   (draw 0.8 s, pop 0.85 to 1.12 to 1 over 0.45 s), as on web. Basket count bubble pops (0.28 s).
   Press feedback scale 0.97 over 120 ms on buttons and cards.
5. **Everything else.** `mobile/src/components/ui/*` (button, chip, card, input, sheet, rating-chip,
   price, skeleton, state-view, stack-header), `cart/*`, `orders/*`, `account/*`, `auth/*`,
   `location/*`, `subscriptions/*` and the remaining routes: recolour only, fix contrast on navy.

Agents 3 to 5 import from the theme and decor files; agent 1 and 2 commit first, so start them
first and the others a few minutes later, or tell 3 to 5 to read `git log` and wait for those
commits.

## Checks

- After each piece: `cd mobile && yarn typecheck && yarn lint && yarn test`. Fix failures.
- Look at the result: run the app if a device or emulator is connected (`yarn start`, press a),
  otherwise use `npx expo start --web` only if the project supports it; if you cannot see the app,
  say so plainly in the report.
- Grep `mobile/src` for leftover yellow values (`FFC727`, `FFD43B`, `E6A800`, `9A6B00`, `FFF3C4`,
  `FFFBEB`, `FFE68A`, `1C1A14`) and remove them.

## Finish

- Write `docs/design/mobile-notes.md`: what changed, what was skipped and why, requests to the web
  session.
- Update the "Mobile app" row in `docs/design/WORKSTREAMS.md` (that row only).
- Report to the owner in Hinglish (Roman script), short bullets: commits, what changed per area,
  checks run with results, open questions. Ask the owner whenever something is unclear instead of
  guessing.
