# Mobile notes (blue theme)

Written by the mobile session. Brief: [MOBILE-PROMPT.md](MOBILE-PROMPT.md). Status: blue theme,
fonts, brand name and the listed motion are done in `mobile/` (2026-12-02), not pushed.

## What changed

- **Theme** (`src/lib/theme.ts`): every value from `tokens.json` `mobileMapping`. New keys:
  `colors.onBrand`, `colors.tanDecor`, `colors.tanText`, `colors.imageWell`, `fonts.bodyBold`,
  `radius.stall`. `radius.card` is 12 (was 14). Anything drawn on navy is white.
- **Fonts**: Baloo 2 (600/700/800) for headings and prices, Mukta (500/700) for body. Every
  `PlusJakartaSans_*` literal is replaced by a `fonts.*` key.
- **Brand**: user-visible "Haat" is "GroLo", including the app display name and the microphone and
  speech permission text in `app.json`. Unchanged on purpose: slug, scheme, `com.haat.app`, storage
  keys (`haat.*`) and the referral link `https://haat.local`.
- **Logo and icons**: navy wordmark with tan "INDIA" (`tone="onNavy"` draws it white). App icon,
  adaptive icon, monochrome icon, splash and favicon are rendered from
  `docs/brand/grolo-icon-blue.svg` on navy `#0B3D6B`.
- **Decor** (`src/components/decor/`): `Bunting`, `LineArt` (presets home, categories, search,
  shop, offers) and `HeaderRider`. Illustrations are copied from `web/public/illustrations/`, and the
  rating star from `web/public/icons/star-icons8.png`.
- **Motion**: bunting sway, line-art drift, header rider, tab icon redraw and pop, basket bubble
  pop, `PressScale` (0.97 over 120 ms), nearby shops carousel every 3.5 s with pause and play.
  All of it stops under reduced motion.
- **Components**: navy `Button` with white text and a readable disabled state; soft pill tab bar
  with a light blue active capsule; product card with a light blue image well and an
  "Add to basket" button; navy carousel dots.
- **Contrast**: the delivered and returned badges and the delivered calendar day are solid green
  with white text, because green on `successSoft` is 4.39:1. Button icons are white on navy and navy
  on outline and ghost buttons.

## Skipped, and why

- `PageBackdrop` grocery photos (Categories, Offers, Shop, Account) and the auth hero photos are
  kept. They come from the old theme and sit under the new line art; waiting for the owner's call.
- `ink300` (`#9CC0E6`) is below AA as text. It is still used for `TextInput` placeholders and empty
  calendar days. Waiting for the owner's call on moving those to `ink500`.
- `@expo-google-fonts/plus-jakarta-sans` is still in `package.json`, though nothing imports it.
- Checked on Expo web only (Chrome, phone size). Not yet checked on an Android or iOS device.

## Requests to the web session

None.
