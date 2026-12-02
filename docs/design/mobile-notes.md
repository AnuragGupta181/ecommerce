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

- `PageBackdrop` grocery photos (Categories, Offers, Shop, Account) and the auth hero photos stay
  under the line art: owner's decision (2026-12-02).
- Done after the owner's call (2026-12-02): text that used `ink300` (placeholders, search bar
  hint, pending timeline steps, empty calendar days) now uses `ink500` for AA; `ink300` stays for
  dots, borders and disabled icons. `@expo-google-fonts/plus-jakarta-sans` is removed.
- Checked on Expo web only (Chrome, phone size). Not yet checked on an Android or iOS device.

## GroLo codes, credits and basket (2026-12-02, brief: MOBILE-PROMPT-BRAND.md)

- **Codes**: order-number examples in tests are `GL...`. The app has no hard-coded coupon,
  referral or order code; all come from the API. Signup sends the typed referral code as is
  (upper-cased), with no prefix or length check, so `GROLO...` and old `HAAT...` codes both work.
- **Icons8 credit**: lives only on the new About screen (`/about`, "About GroLo" row in the Account
  tab), in a "Credits" card: "Illustrations and icons by Icons8", with "Icons8" a link to
  https://icons8.com (role link, 44 pt target). It covers the rating star and the line art. The
  About screen also says what GroLo is, lists support contacts from settings and the app version.
- **Floating basket**: woven body is 64 x 48 (was 64 x 36), touch target 68 tall. It stays 8 pt
  above the tab bar; tab screens already scroll far enough (`BASKET_CLEARANCE`).
- Checked on Expo web (Chrome, phone size). Not checked on an Android or iOS device.

## Requests to the web session

- Owner decision (2026-12-02): the Icons8 credit should appear only on an About page. Please add an
  About page to the web store with the credit and remove the credit line from the footer
  (`web/components/layout/site-footer.tsx`).
- The settings API returns `supportEmail` `support@haat.local`, which the app shows on About and in
  Help & support. Please change it to a GroLo address in the backend settings.
