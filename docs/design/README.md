# GroLo design kit (blue theme)

The common reference for `web/` and `mobile/`. Rules and rationale are in
[../DESIGN.md](../DESIGN.md); machine-readable values are in [tokens.json](tokens.json). The web
source of truth is the `@theme` block in `web/app/globals.css`. If they disagree, the CSS wins, then
fix these docs. The admin portal (`frontend/`) keeps its yellow theme.

## 1. Palette

| Token | Hex | Use |
|---|---|---|
| `page` | `#F0F6FC` | page background (Alice blue) |
| `surface` | `#FFFFFF` | cards, sheets, inputs |
| `cream` | `#E2EDF8` | tint, active tab pill, chips |
| `cream-strong` | `#D6E6F6` | stronger tint, selected rows |
| `line` | `#C8D9EB` | borders, dividers |
| `ink` | `#0B1F33` | primary text |
| `ink-soft` | `#2E4A66` | secondary text, inactive tabs |
| `muted` | `#4A6380` | tertiary text, MRP strike |
| `awning` (primary) | `#0B3D6B` | buttons, header band, sign |
| `awning-deep` | `#0A3560` | hover, pressed, focus ring |
| `awning-ink` (on primary) | `#FFFFFF` | text on navy |
| `wood` (mid blue) | `#0F4A80` | raised panels on navy |
| `bunting-3` (light blue) | `#5B8DC4` | flag, decor |
| `bunting-4` (pale blue) | `#9CC0E6` | flag, decor, disabled |
| `bunting-5` (deep blue) | `#1F5A94` | flag, info |
| `sprout` (tan accent) | `#D69A5E` | decorative only: heading mark, flag |
| `logo-india` (tan text) | `#9A5A1F` | "INDIA" in the logo |
| `leaf` / success | `#2E7D4F` | savings, delivered |
| `danger` / `badge` | `#B3261E` | errors, count bubble |
| placeholder | bg `#DCEAF7`, text `#0B3D6B` | missing product photo (`placehold.co/.../DCEAF7/0B3D6B/`) |

Pairings that meet WCAG AA: white on navy, white on mid blue, ink / ink-soft / muted on page and
white, navy on page / white / cream, `logo-india` on white and page, white on danger. Tan
(`sprout`), light blue and pale blue are never text.

### Old token names

Web components kept the market-stall names so nothing was renamed:

| Old name | Now means |
|---|---|
| `awning`, `awning-deep` | primary navy `#0B3D6B`, `#0A3560` |
| `wood-dark`, `sign`, `chalk` | primary navy `#0B3D6B` |
| `wood` | mid blue `#0F4A80` |
| `wood-light` | `line` `#C8D9EB` |
| `sprout` | tan accent `#D69A5E` (was a leaf green) |
| `bunting-1..5` | navy, tan, light blue, pale blue, deep blue |
| old mobile `brand-*` | see `mobileMapping` in [tokens.json](tokens.json) |

## 2. Type, spacing, radius, shadow

- Fonts: **Baloo 2** (display, headings, prices) and **Mukta** (body). Both have Devanagari.
- Scale (px, 1 rem = 16 px): display 28/34, h1 22/28, h2 18/24, h3 16/22, body 14 to 16, small 12/16,
  price 18/22 tabular.
- Spacing: 4, 8, 12, 16, 20, 24, 32, 40. Page gutter 16 on phones.
- Radius: control 12, compact card 12, stall panel 24, sheet 24, pill 999.
- Shadow: `stall` = `0 12 32 rgb(11 31 51 / 0.10)`, `crate` = `0 4 12 rgb(11 31 51 / 0.12)`.
  Cards otherwise use a 1 px `line` border, no shadow.
- Flat only. No gradients, glassmorphism or emoji. The only hard-stop stripe pattern is the awning.

## 3. Component patterns

- **Product card, compact:** white, 1 px `line` border, radius 12, padding 6. Image on `page`, ratio
  6:5, `contain`. Wishlist heart top right. 2-line name. Rating with the yellow Icons8 star. Price
  row: bold price, struck MRP in `muted`, green `% off`. Add button navy with white text. Two per
  row on a phone.
- **Section heading with tan mark:** a 4 px by 0.85em tan pill (`sprout`, full radius), 6 px gap,
  then the Baloo 2 heading in `ink`.
- **Buttons:** primary navy with white text (hover `awning-deep`), secondary `cream` with navy text,
  outline with `line` border, ghost text-only, danger red with white text. Height 48 on touch,
  focus ring 3 px `awning-deep`.
- **Chips:** `cream` fill, `ink-soft` text, full radius.
- **Bottom tabs:** white bar, 4 px navy top border, 4 tabs, min height 56. Active tab: `cream` pill
  (28 by 48) behind a 20 px icon at stroke 2.5, label `awning-deep`. Inactive: stroke 2, `ink-soft`.
- **Floating basket (phones):** fixed bottom right, 16 px from the edge and above the tab bar, red
  count bubble, shadow `0 4 8 rgb(11 31 51 / 0.25)`.
- **Nearby stalls carousel:** horizontal snap list, cards 216 px wide, snap start, with a Pause /
  Play button (see motion).
- **Header band:** navy, reversed (white) lockup, search, basket, rider along the bottom.
- **Empty states and heroes:** a line-art illustration (asset index below), short title, one action.

## 4. Motion catalogue

All of these are decoration and **must be off under reduced motion** (`prefers-reduced-motion` on
web, `AccessibilityInfo.isReduceMotionEnabled` on mobile). Web names are in `web/app/globals.css`.

| Motion | Where | Duration and easing | Details |
|---|---|---|---|
| Hanging sign swing | `HangingSign` in `components/market/decor.tsx` | 5.2 s ease-in-out, infinite | rotate -1.8 to +1.8 deg. The bunting flags hang still |
| Header courier rider | bottom edge of the header band | 30 s linear, infinite | the bike drawing rides right to left from off-screen right to off-screen left, 28 px tall, 35% opacity, passes behind logo and search |
| Line art in gutters | `components/decor/line-art.tsx` | static, a few float 6 s ease-in-out alternate | faint tilted drawings, 12% opacity, up to 160 px wide but never wider than the gutter; hidden under 1408 px. One per 26 rem of page height, so the count grows with the products. Float: translateY 0 to -8 px. Never take touches |
| Footer scene | middle of the desktop footer | static | three drawings on one baseline, 2.5 rem apart; 20% opacity, 7 rem high (5 rem under 1280 px); hidden under 1024 px |
| Nearby stalls carousel | home | advance every 3.5 s | pauses while hovered, focused or touched, has a Pause / Play button, never moves under reduced motion |
| Tab icon redraw and pop | active bottom tab, on every tap | draw 0.8 s ease-out, pop 0.45 s ease-out | strokes draw from dash offset 100 to 0; the icon scales 0.85, 1.12, 1 |
| Count bubble pop | basket count | 0.28 s ease | scale 1, 1.2, 1 |
| Section rise on scroll | home sections | linear, driven by scroll, entry 0% to 30% | opacity 0 to 1, translateY 12 px to 0 |
| Floating basket | phones | static | fixed bottom right, no animation of its own |
| Press feedback | buttons, cards | 120 ms | scale 0.97 |
| Skeleton pulse | loading | 1.4 s | opacity 55% to 100% |

## 5. Asset index

Paths are repo-relative. "Web" and "Mobile" say how each app should use the file. Mobile cannot
import from `web/`; copy the file into `mobile/assets/` (keep the file name) when you use it.

### Logos (docs/brand/)

| File | What | Web | Mobile |
|---|---|---|---|
| `docs/brand/grolo-lockup-blue.svg` | navy + tan lockup, transparent | footer, sign-in (via `Logo`) | sign-in, About, splash on white |
| `docs/brand/grolo-lockup-blue-alice.svg` | lockup on Alice blue plate | social cards, previews | store listing graphics |
| `docs/brand/grolo-lockup-blue-reversed.svg` | white lockup on navy plate | navy header band | navy header (export white-only version) |
| `docs/brand/grolo-icon-blue.svg` | white G on navy tile | source of app icons | source for `icon.png`, adaptive icon |
| `docs/brand/grolo-wordmark.svg`, `grolo-mark.svg` | single colour parts | do not use | do not use |
| `docs/brand/grolo-*-yellow / wood / stall / black / grolo-lockup.svg / grolo-lockup-reversed.svg` | yellow set | do not use | admin portal only |

In code use the `Logo` component (`web/components/brand/logo.tsx`,
`mobile/src/components/brand/logo.tsx`) instead of an image.

### Favicons and app icons

| File | What | Web | Mobile |
|---|---|---|---|
| `web/app/icon.svg` | blue tile icon | browser tab icon (Next file convention) | n/a |
| `web/app/favicon.ico` | 16/32/48 ico | legacy browsers | n/a |
| `web/app/apple-icon.png` | 180 px touch icon | iOS home screen | n/a |
| `mobile/assets/icon.png` (1024), `android-icon-foreground.png`, `android-icon-background.png`, `android-icon-monochrome.png`, `splash-icon.png`, `favicon.png` | current yellow tile | n/a | **to be regenerated** from `docs/brand/grolo-icon-blue.svg`: navy `#0B3D6B` background, white G inside the Android safe zone, same file names |

### Rating star

| File | What | Web | Mobile |
|---|---|---|---|
| `web/public/icons/star-icons8.png` | yellow Icons8 star PNG | product card, product page, reviews | copy to `mobile/assets/icons/star-icons8.png`, render with `expo-image`, keep the screen-reader text |

### Illustrations (Icons8 Ouch, "Notion Line Art", webp)

| File | Shows | Suggested use |
|---|---|---|
| `web/public/illustrations/courier-bike.webp` | courier on a bike | header rider, delivery empty state |
| `web/public/illustrations/courier-walking.webp` | courier on foot | order tracking, gutter art |
| `web/public/illustrations/grocery-cart.webp` | grocery cart | empty basket, gutter art |
| `web/public/illustrations/hand-truck.webp` | hand truck with boxes | stock, footer scene |
| `web/public/illustrations/map-route.webp` | map with a route | location, nearby shops |
| `web/public/illustrations/medicines.webp` | medicines | medicine category, upload prescription |
| `web/public/illustrations/parcel-bag.webp` | parcel bag | orders, footer scene |
| `web/public/illustrations/shopper-cart.webp` | shopper with cart | empty basket, onboarding |
| `web/public/illustrations/storefront.webp` | shop front | vendor and stalls, 404 |

On web the keys are `bike`, `walker`, `cart`, `truck`, `map`, `medicines`, `parcel`, `shopper`,
`shop` in `components/decor/line-art.tsx`. On mobile copy the webp files to
`mobile/assets/illustrations/` with the same names and render with `expo-image` at 8 to 12% opacity
for decor, full opacity for empty states. They are free-tier Icons8 and need the credit in
[../CREDITS.md](../CREDITS.md).

### Other

| File | What |
|---|---|
| `mobile/assets/backdrop/*.webp` | faint grocery photos (not part of the blue theme decor, keep at 7 to 14% opacity) |
| `docs/design/tokens.json` | machine-readable tokens, including `mobileMapping` |
