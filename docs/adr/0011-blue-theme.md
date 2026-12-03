# 0011. Blue theme for web and mobile

- Status: Accepted
- Date: 2026-12-02
- Deciders: repository owner

## Context

The web store used a "market stall" theme (red awning on cream, wood and chalk), the mobile app and
admin portal used sunflower yellow with ink text ([ADR 0008](0008-customer-web-store.md), old
DESIGN.md). Two looks for one customer brand, and the new GroLo logo ([ADR 0010](0010-grolo-brand.md))
reads better in navy. The owner chose a blue theme for the store.

## Decision

1. The **blue theme** is the one look for the customer web store and the customer mobile app. Palette:
   Alice blue page `#F0F6FC`, white cards, navy `#0B3D6B` actions, ink `#0B1F33`, one tan accent
   `#D69A5E` (decoration only; `#9A5A1F` where it must be text), green for success, red for errors.
   Fonts stay Baloo 2 and Mukta. All text pairings meet WCAG AA.
2. The source of truth for values is `web/app/globals.css`. The common spec is `docs/DESIGN.md` plus
   `docs/design/` (index, assets, motion catalogue, `tokens.json` with a mobile mapping).
3. Old token names (`awning`, `wood`, `chalk`, `sprout`) stay in web code but now mean blue values,
   so components were not renamed.
4. The blue logo set is current for web and mobile. The yellow set stays in `docs/brand/` because the admin portal keeps it.
5. Decorative line-art motion (bunting, header rider, gutter art, tab icon redraw) is part of the
   theme and is off under reduced motion.

## Consequences

- Good: one brand look, a documented token set that mobile can copy, better contrast on tan text.
- Bad or risky: mobile needs a pass over `theme.ts`, fonts, icons and splash; during the move the
  two apps differ. Navy buttons invert the old "ink on yellow" rule, so mobile screens that assumed
  dark text on `brand500` must switch to white.
- Done: `mobile/` migrated. Decision (2026-12-03): the admin and vendor portal (`frontend/`) stays yellow for good and is not migrated.

## Alternatives considered

- Keep yellow for mobile and the portal: two looks for one brand. Rejected for the store, accepted
  temporarily for the portal.
- A dark mode first: out of scope for now.
