# GroLo India logo

The customer-facing brand is **GroLo India** ([ADR 0010](../adr/0010-grolo-brand.md)). The logo is
the wordmark "GroLo" with a smile cut into the G, plus "INDIA" in green under "Lo". Every letter
is drawn as a path. It uses no font file, so there is no licence to track and it renders the same
everywhere.

## Current files (blue theme)

The blue set replaces the yellow and wood files below ([ADR 0011](../adr/0011-blue-theme.md)).
Colours: navy `#0B3D6B` and tan text `#9A5A1F` (on light), white "GroLo" with gold `#D69A5E` "INDIA" on navy (reversed).

| File | Use |
|---|---|
| `grolo-lockup-blue.svg` | Primary: navy "GroLo" + tan "INDIA", transparent background, on white or Alice blue |
| `grolo-lockup-blue-alice.svg` | Same lockup on an Alice blue `#F0F6FC` rounded plate (social cards, previews) |
| `grolo-lockup-blue-reversed.svg` | White lockup on a navy plate, for the navy header band and dark surfaces |
| `grolo-icon-blue.svg` | The G, white on a navy rounded tile: app icon, favicon, avatar |

Use these in new work. The web app icons (`web/app/icon.svg`, `favicon.ico`, `apple-icon.png`) and the
mobile `assets/` PNGs are already this tile.

## Yellow and wood files (admin portal only, not for new web or mobile work)

The admin portal stays yellow, so the yellow set stays in use there. The wood and stall files belong to the old red-and-cream web store.

| File | Use |
|---|---|
| `grolo-lockup.svg` | Primary: ink `#1C1A14` + leaf `#336B2D`, on white or yellow `#FFC727` (portal, app) |
| `grolo-lockup-reversed.svg` | Yellow + light green, on ink or other dark surfaces |
| `grolo-lockup-stall.svg` | Web store: brown `#3A2414` + leaf, on the cream page |
| `grolo-lockup-wood.svg` | Web store: cream `#FFF4DF` + sprout `#B8D98A`, on the wooden sign `#7D4E2A` |
| `grolo-lockup-black.svg` | One colour: printed bills, receipts, stamps |
| `grolo-wordmark.svg` | "GroLo" without "INDIA", for headers and other small spaces |
| `grolo-mark.svg` | The G alone (favicon, app icon, avatar) |
| `grolo-icon-yellow.svg` / `grolo-icon-wood.svg` | The G on a rounded tile: portal/app and web store |

In code, each app has a `Logo` component with the same geometry: `web/components/brand/logo.tsx`,
`frontend/components/brand/logo.tsx`, `mobile/src/components/brand/logo.tsx`. Use it rather than
an `<img>` of these files. It takes `variant` (`lockup`, `wordmark`, `mark`) and a colour tone.

## Icons in the apps

| App | Files |
|---|---|
| `web/` | `app/icon.svg`, `app/favicon.ico` (16/32/48), `app/apple-icon.png` (180), wood tile |
| `frontend/` | `app/icon.svg`, `app/favicon.ico` (16/32/48), `app/apple-icon.png` (180), yellow tile |
| `mobile/` | `assets/icon.png` (1024), `android-icon-*` (adaptive: G inside the safe zone on yellow, plus monochrome), `splash-icon.png`, `favicon.png` (48) |

## Rules

- Use "INDIA" in the full lockup only when "INDIA" is at least about 8 px tall. Below that, use
  the wordmark.
- Leave clear space on every side equal to the height of the "o" counter.
- Never put a white logo on a light surface. Use the reversed (white) version only on navy or other dark surfaces. On dark surfaces "INDIA" is the bright gold, never the dark one.
- Don't stretch, outline, add shadows or gradients, or re-set the letters in a font.
- Smallest size: wordmark 16 px tall, the G alone 16 px.

The app IDs (`com.haat.app`, the Expo slug `haat`), project names and the mobile app's display
name stay "Haat" (see the ADR).
