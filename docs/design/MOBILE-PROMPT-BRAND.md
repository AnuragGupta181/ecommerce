# Prompt: GroLo codes, credits and basket size for the mobile app

Paste everything below the line into the mobile Claude Code chat (same folder).

---

You are the **mobile session**. The web session has finished a GroLo rebrand of codes in the
backend. Follow `docs/design/WORKSTREAMS.md` as before: you own `mobile/**` and
`docs/design/mobile-notes.md` only, commit only your own paths with a `mobile(...)` prefix after
each small piece, never push, no `rm`/`mv`, do not touch `backend/` or `web/`, do not restart the
servers on :4000 and :3001, do not run migrations.

## What already changed in the backend (applied to the dev DB, nothing to do there)

| What | Before | Now |
|---|---|---|
| Welcome coupon | `HAAT50` | `GROLO50` (same coupon, renamed) |
| Referral codes | `HAAT4X8K` (8 characters) | `GROLO4X8K` (9 characters). Every existing code was renamed with the same suffix. A typed `HAAT...` code is still accepted: the server maps it to `GROLO...` |
| New order numbers | `HT26120212345` | `GL26120212345`. Old orders keep their `HT` numbers |
| Store and shop names | "Haat", "Haat Store", "Haat Main Branch" | "GroLo", "GroLo Store", "GroLo Main Branch" |
| Customer messages (WhatsApp, in-app) | "Haat: ...", "Haat Coins" | "GroLo: ...", "GroLo Coins" |

Identifiers stay as they are: the shop slug `haat`, cookies and headers named `haat_*` /
`X-Haat-*`, storage keys, the Expo slug, package IDs and the app.json name. Do not rename those.

## Tasks (one Sonnet agent per task is fine; the files do not overlap)

1. **Codes and copy.** Grep `mobile/src`, `mobile/tests` and mobile docs, case-insensitive, for
   `haat50`, `HAAT` followed by letters or digits, `"HT` order-number examples and any visible
   "Haat" text. Replace them with `GROLO50`, `GROLO...` and `GL...` and "GroLo". Known spots:
   `mobile/tests/marketplace.test.ts` (`HT261108` to `GL261108`) and `mobile/tests/upi.test.ts`
   (`HT-1` to `GL-1`). On the referral screen, if any text, placeholder or check assumes 8
   characters or a `HAAT` prefix, change it to the `GROLO` prefix and 9 characters, and keep
   accepting what the user types without a client-side prefix check (the server decides).
   Codes, coupons and order numbers always come from the API; never hard-code them.

2. **Icons8 credit.** The app uses Icons8 files (the rating star and the line-art
   illustrations), and their free licence needs a visible credit link. There is no About screen,
   so add one quiet line at the bottom of the Account tab (`src/app/(tabs)/account.tsx`):
   "Illustrations and icons by Icons8". "Icons8" opens https://icons8.com with `Linking.openURL`
   (or `expo-web-browser` if the app already uses it), `accessibilityRole="link"`, a touch area
   of at least 44 pt, small muted text, AA contrast. The web store has the same line in its
   footer. Add a short note under "Mobile" in `docs/design/mobile-notes.md`; do not edit
   `docs/CREDITS.md` (web session owns it).

3. **Floating basket size.** In `src/components/navigation/floating-basket.tsx` the woven body is
   64 wide and 36 tall and looks squashed. Make it **taller, not wider**: height 36 to 48, width
   stays 64. The web store did the same (its floating basket is now 64 x 48). Keep the handle
   shape and width, keep the "Basket" label centred on its solid navy strip, keep the count
   badge on the top-right corner, and raise the touch target's `minHeight` from 56 to 68 so the
   whole basket stays tappable. Check that it does not cover the last item of long lists or the
   tab bar; add bottom padding on those screens only if it does. Reduced motion still turns off
   the press scale.

## Checks and finish

- After each task: `cd mobile && yarn typecheck && yarn lint && yarn test`. Fix failures.
- Look at the Account tab and the basket on a device or emulator if one is connected; if you
  cannot run the app, say so plainly.
- Grep once more for `HAAT` and visible `Haat` in `mobile/src` and `mobile/tests`; only
  identifiers may remain.
- Update `docs/design/mobile-notes.md` and the "Mobile app" row in
  `docs/design/WORKSTREAMS.md` (that row only).
- Report to the owner in Hinglish (Roman script), short bullets: commits, what changed, checks
  and results, anything you could not do.
