# Design System

GroLo uses one **blue theme** across the customer web store and the customer mobile app. It is
**navy actions on an Alice blue page with white cards and ink-blue text**, with one small tan accent.
The style is flat and crisp, with generous whitespace and a little playful line-art motion.

The common spec lives in [docs/design/](design/README.md) (index, asset list and motion catalogue)
and [docs/design/tokens.json](design/tokens.json) (machine-readable tokens). This file is the
rulebook. Decision record: [ADR 0011](adr/0011-blue-theme.md).

> **Status.** `web/` is on the blue theme (source of truth: the `@theme` block in
> `web/app/globals.css`). `mobile/` is being moved to it (see `mobileMapping` in `tokens.json`).
> The admin and vendor portal (`frontend/`) **still uses the old yellow** (`#FFC727` on ink) until it
> is migrated. Section 9 lists the legacy values so portal work stays consistent in the meantime.

There are deliberately no gradients, glassmorphism, neon glows or emoji decoration.

## 1. Principles

1. **Navy is the action colour, Alice blue is the wallpaper.** Use navy for primary buttons, the
   header band, the awning and signs. Page backgrounds stay Alice blue or white.
2. **White on navy, navy on Alice blue.** Text on a navy surface is white. Text on a light surface is
   ink or navy. Never put light-blue or tan text on white.
3. **Tan is decoration only.** `#D69A5E` is for heading marks and the flag. It is never body text.
   Where tan must be read as text (the "INDIA" in the logo) use the darker tan `#9A5A1F`, which passes AA.
4. **Prices are the hero.** The selling price is bold ink, the MRP is struck through in muted ink,
   and the discount is green.
5. **One primary action per screen.**
6. **Rounded but not bubbly.** Compact cards use radius 12, stall panels use 24, full radius only for
   pills and chips.
7. **Motion is decoration.** Everything in the motion catalogue (section 8) is switched off under
   reduced motion, and nothing carries meaning that is not also in text.

## 2. Colour tokens

Names follow the web `@theme` block. Old market-stall names are kept so components were not
renamed: `awning` is now the primary navy, `wood` is mid blue, `chalk` is navy, and `sprout` is the
tan accent.

| Token | Hex | Usage |
|---|---|---|
| `page` | `#F0F6FC` | page background (Alice blue) |
| `surface` | `#FFFFFF` | cards, sheets, inputs |
| `cream` | `#E2EDF8` | tinted sections, active tab pill, chips, hover |
| `cream-strong` | `#D6E6F6` | stronger tint, selected rows |
| `line` | `#C8D9EB` | borders, dividers |
| `ink` | `#0B1F33` | primary text |
| `ink-soft` | `#2E4A66` | secondary headings, inactive tab labels |
| `muted` | `#4A6380` | secondary text, MRP strike |
| **`awning`** (primary) | **`#0B3D6B`** | primary buttons, header band, awning, sign, links |
| `awning-deep` | `#0A3560` | hover and pressed primary, focus ring, active tab label |
| `awning-ink` / `on-primary` | `#FFFFFF` | text and icons on navy |
| `wood` | `#0F4A80` | mid blue: raised panels on navy |
| `bunting-3` / light blue | `#5B8DC4` | bunting flag, woven stripe, decor |
| `bunting-4` / pale blue | `#9CC0E6` | bunting flag, disabled fills, decor |
| `bunting-5` / deep blue | `#1F5A94` | bunting flag, info status |
| `sprout` (tan accent) | `#D69A5E` | decorative only: heading mark, flag |
| `logo-india` (tan text) | `#9A5A1F` | "INDIA" in the logo, AA on white and Alice blue |
| `leaf` / success | `#2E7D4F` | "% off", delivered, savings, open |
| `danger` / `badge` | `#B3261E` | errors, cancel, out of stock, basket count |
| rating star | yellow | Icons8 PNG `web/public/icons/star-icons8.png` (the only yellow) |
| placeholder image | `#DCEAF7` bg, `#0B3D6B` text | placehold.co URLs `/DCEAF7/0B3D6B/` |

All text pairings above meet WCAG AA (4.5:1). Tan and pale/light blue are never used for text on
white.

### Order status colours

| Status | Colour |
|---|---|
| PLACED | `ink-soft` on `cream` |
| CONFIRMED / PACKED | `bunting-5` (deep blue) on `cream` |
| RIDER_ASSIGNED / OUT_FOR_DELIVERY | `awning` on `cream-strong` |
| DELIVERED | `leaf` |
| CANCELLED / RETURN_REJECTED | `danger` |
| RETURN_REQUESTED / RETURNED | warning (amber `#B45309`, kept from the old palette) |

## 3. Typography

- **Fonts:** *Baloo 2* for display and headings, *Mukta* for body, both with Devanagari for Hindi
  names. Web loads them with `next/font/google`. Mobile should load them with
  `@expo-google-fonts/baloo-2` and `@expo-google-fonts/mukta` (replacing Plus Jakarta Sans).
- **Units are rem** on web. The root size is fluid: `clamp(100%, 0.6rem + 0.5vw, 137.5%)`, so 16 px
  up to a 1280 px window and growing to 22 px on very wide screens. On mobile use the pixel values
  below (1 rem = 16 px).

| Style | Size / line height | Weight | Font |
|---|---|---|---|
| Display | 28 / 34 | 800 | Baloo 2 |
| H1 | 22 / 28 | 700 | Baloo 2 |
| H2 | 18 / 24 | 700 | Baloo 2 |
| H3 | 16 / 22 | 600 | Baloo 2 |
| Body | 14 to 16 / 20 to 24 | 500 | Mukta |
| Small | 12 / 16 | 500 | Mukta |
| Price | 18 / 22 | 800, tabular numbers | Baloo 2 |

## 4. Spacing, radius, elevation

- Spacing follows a 4-pt scale: 4, 8, 12, 16, 20, 24, 32, 40. On web the page gutter is
  `clamp(1rem, 2.5vw, 3rem)` and the content column is at most 80rem.
- **Radius:**

  | Element | Radius |
  |---|---|
  | input / button | 12 (0.75rem) |
  | compact product card | 12 |
  | stall panel (`radius-stall`) | 24 (1.5rem) |
  | sheet | 24 (top corners) |
  | pill / chip | 999 |

- **Elevation:** cards use a 1 px `line` border with no shadow. Raised pieces get a soft ink-blue
  shadow: `shadow-stall` is `0 0.75rem 2rem rgb(11 31 51 / 0.10)`, `shadow-crate` (hover cards,
  floating basket) is `0 0.25rem 0.75rem rgb(11 31 51 / 0.12)`.

## 5. Components

On mobile Home and the customer web store below the desktop breakpoint, scrolling down hides the
shopping header. A short upward scroll brings search back in place. Before an area is selected,
the header shows the location card. After selection, a tappable area label replaces the tagline
under the logo. Keep the header visible while the location picker or search field is active.

Web names are in `web/components/`. Mobile builds the same pieces in React Native.

- **Header band:** navy `awning` band with the white-on-navy lockup, search and basket. The courier
  rider drives along its bottom edge (section 8).
- **Bottom tabs (phones and tablets under 1024 px):** white bar with a 4 px navy top border. Four
  tabs. The active tab has a `cream` pill behind a 2.5-stroke Lucide icon and an `awning-deep`
  label. Inactive tabs are `ink-soft`, stroke 2. Minimum height 56.
- **Floating basket:** a fixed basket button at the bottom right on phones, 16 px from the right and
  above the tab bar (`4.75rem` plus the safe area), with a drop shadow and a `badge` count bubble.
- **Product card, compact:** white card, 1 px `line` border, radius 12, padding 6. Image area on
  `page` with 6:5 ratio and `contain` fit, wishlist heart, 2-line name, rating (yellow Icons8 star),
  then price row: price, MRP strike, green `% off`. Two fit side by side on a phone. The full
  "crate" style (navy-framed shelf card) is for listing pages.
- **Section heading with tan mark:** each home section heading starts with a 4 px wide, 0.85em tall
  tan (`sprout`) pill with a full radius, then 0.4 rem gap, then the Baloo 2 heading.
- **Buttons:**

  | Variant | Fill | Text / border |
  |---|---|---|
  | primary | `awning` (hover `awning-deep`) | white text |
  | secondary | `cream` | `awning` text |
  | outline | none | `line` border, `ink` text |
  | ghost | none | `awning` text only |
  | danger | `danger` | white text |

  Height is 48 on touch screens and 40 on desktop. Focus ring: 3 px `awning-deep`, 2 px offset.
- **Chips and badges:** chips are `cream` with `ink-soft` text and a full radius. The basket count
  and sale badges are `badge` red with white text.
- **Nearby stalls carousel:** horizontal snap list of shop cards, each 13.5rem wide, auto-advancing
  (section 8), with a visible Pause / Play button.
- **PriceDetails card:** a rows table ending with a dashed divider, the total in bold, and a green
  "You will save Rs X on this order" banner (`leaf` on a light green tint).
- **Coupon card:** `cream` background, dashed `awning` border, the code in monospace caps and an
  "Apply" text button.
- **Login sheet:** a bottom sheet prompting guests, with Login (primary) and Sign up (outline).
- **Empty states:** an illustration from `docs/design/README.md` (asset index), a short title and
  one action.

## 6. Admin layout (legacy yellow, `frontend/`)

Until the portal is migrated the sidebar, top bar, tables and KPI cards keep the old yellow tokens
in section 9. Layout rules are unchanged: 248 px white sidebar with a right `line` border, 64 px top
bar, `canvas` content area (max width 1280, 24 px padding), white table cards with sticky small-caps
headers and tabular numbers. When migrating, map `brand-500` to `awning`, `brand-100` to `cream`,
`canvas` to `page` and use white text on navy buttons.

## 7. Iconography and imagery

- **Logo:** GroLo India ([docs/brand/](brand/README.md), [ADR 0010](adr/0010-grolo-brand.md)). Use
  each app's `Logo` component, never a typed name. Navy lockup (navy "GroLo" with tan "INDIA") on
  white or Alice blue. The reversed lockup (white on navy) goes on the navy header band and other dark
  surfaces. Headers use the wordmark when space is tight; sign-in pages and the footer use the full lockup.
- **Icons** come from Lucide (`lucide-react` / `lucide-react-native`) at 1.75 stroke width, 2.5 for
  an active tab.
- **Icons8 is allowed in two places** ([ADR 0009](adr/0009-icons-lucide-no-emoji.md), amended): the
  rating star PNG and the Ouch "Notion Line Art" illustrations used as decoration. Both need the
  credit in [CREDITS.md](CREDITS.md) before launch.
- **No emoji or pictographic characters** in code or what it outputs: UI copy, notifications, seed
  and log output (docs may use them). A rating is the Icons8 star with screen-reader text ("4 stars");
  a chip that only takes text says it in words. Log output uses `ok` / `FAIL`.
- Product images sit on a `page` background with `contain` fit, so they are never cropped. Products
  without a photo use the light blue placeholder (`#DCEAF7` with navy text).
- **Line-art decoration:** the nine illustrations in `web/public/illustrations/` appear faint (8 to
  12% opacity) and tilted in the page gutters and behind the footer. They never take touches or
  screen-reader focus (`alt=""`, `pointer-events: none`) and text over them keeps its contrast.
- **Loading:** first loads show a skeleton shaped like the page, never a full-screen spinner.
  Spinners remain only inside buttons and for "load more".

## 8. Motion

The full catalogue with durations and easings is in [docs/design/README.md](design/README.md) and
`tokens.json`. In short: swaying bunting, a courier rider on the header, faint floating line art,
a footer scene, a 3.5 s shop carousel, a tab icon that redraws and pops, and sections that rise on
scroll. Rules:

- Press feedback: scale to 0.97 over 120 ms.
- Skeletons pulse between 55% and 100% opacity over 1.4 s.
- Sheets slide up over 250 ms. No bouncy springs on content.
- **Reduced motion turns every decorative animation off**, and anything that moves by itself (the
  carousel) also has a pause control.

## 9. Accessibility

- WCAG 2.2 AA. Every text pairing in section 2 is at least 4.5:1. The web layout tests run axe on
  every page at several widths.
- Tap targets at least 24 px (web) and 44 px on mobile where possible.
- Focus is always visible (3 px `awning-deep` ring).
- Decorative art is `alt=""` and not focusable. Colour is never the only signal for status.

## 10. Legacy yellow tokens (admin portal and old mobile)

Kept until `frontend/` and `mobile/` are migrated. Do not use them in `web/` or in new store work.

| Token | Hex | Usage |
|---|---|---|
| `brand-500` | `#FFC727` | primary buttons, active pill, header (ink text, never white) |
| `brand-50` / `100` / `200` | `#FFFBEB` / `#FFF3C4` / `#FFE68A` | tinted sections, chips, hover |
| `brand-400` / `600` / `700` | `#FFD43B` / `#E6A800` / `#9A6B00` | hover, pressed, text on white |
| `ink-900` / `700` / `500` / `300` | `#1C1A14` / `#3F3B2F` / `#7A7465` / `#C8C2B2` | text ramp |
| `line` / `canvas` / `surface` | `#ECE8DC` / `#FAF8F3` / `#FFFFFF` | borders, background, cards |
| `success` / `danger` / `info` / `warning` | `#16A34A` / `#DC2626` / `#2563EB` / `#D97706` | status |

The old font was Plus Jakarta Sans, and the old web "market stall" theme (red `#B94B3E` awning on
cream) is gone. See ADR 0011.
