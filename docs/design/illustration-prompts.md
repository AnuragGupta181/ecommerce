# Web store illustration prompts

Briefs for the custom illustrations on the auth pages, the empty states and the 404 page of the
web store (`web/`). Each one is drawn in code with the anidoodle engine, so the same source
rebuilds the same picture. Output lives in `web/public/illustrations/doodles/`.

## Shared rules (every picture)

- **Style:** ballpoint sketch (anidoodle `pocketWatch` plate). One pen, near-constant line weight,
  tone from hatching only (single, then cross-hatch in the darkest places), a small ink bead where
  a firm stroke stops. Hand-drawn, never built from perfect ellipses.
- **Ink:** navy `#0B3D6B` for every line; ink `#0B1F33` only for the darkest cross-hatch.
- **Accent:** tan `#D69A5E` on ONE focal part per picture, as a light flat wash under the lines.
  Decoration only, never text.
- **Background:** transparent. No paper fill and no paper texture, so the art sits on the alice
  blue page (`#F0F6FC`) or a white card.
- **Light:** upper left. Cast shadows are light hatching, never a solid blob.
- **No text, no letters, no numbers drawn as words, no emoji, no gradients.** The 404 picture may
  hide the number in objects, never as written type.
- **Canvas:** 800 x 600 (4:3), subject centred with at least 40 px of empty margin. Delivered as
  WebP at 2x (1600 x 1200) and shown at about 280-360 px wide.
- **Family:** all eight share one pen, one hatch angle (about 35 degrees), one camera height
  (slightly above, three-quarter view) and the same paper bag / crate / basket parts, so they read
  as siblings.

## The eight pictures

| File | Page | Idea (one sentence) | Focal part (tan) |
|---|---|---|---|
| `login.webp` | `/login` | A woven shopping basket waits by a shop door that is half open, a key hanging on a hook beside it: welcome back, your basket is ready. | The key |
| `signup.webp` | `/signup` | A shopkeeper's awning stall being opened for the first time, a fresh paper bag with a leafy bunch of greens and a loaf set on the counter. | The paper bag |
| `forgot-password.webp` | `/forgot-password` | A padlock on a small market crate with a key ring lying beside it, one key lifted as if just found. | The found key |
| `empty-basket.webp` | basket, no items | An empty woven basket tipped slightly on its side, a single loose leaf drifting out of it and a soft hatched shadow: nothing here yet. | The basket's handle wrap |
| `empty-wishlist.webp` | wishlist, no items | A string bag hanging on a hook, empty, with a little paper tag shaped like a heart tied to its handle. | The heart tag |
| `empty-orders.webp` | orders, none yet | A courier's bicycle parked and resting on its stand, its front crate empty, a folded receipt pad on the seat. | The crate |
| `no-results.webp` | search, no match | A magnifying glass lying over an empty market crate, a few straw strands inside and nothing else. | The glass rim |
| `not-found.webp` | 404 | A signpost at a fork in a lane, one arm pointing off the page, a basket set down at its foot, the digits 4-0-4 hidden as a pretzel-shaped bread (4), a round melon (0) and another bread (4) on the basket's rim. | The melon |
| `explorer.webp` | `/account`, large screens only | A shopper stands straight in a kurta, one hand shading the eyes to look down the market lanes, the other holding a cloth tote with coriander and a milk bottle. Portrait: 600 x 800 canvas, delivered at 1200 x 1600. | The tote |

## How to render

```bash
# from the anidoodle project (scratch, not in this repo)
node tools/still.mjs <name> --out out/<name>.png --scale 2
# then convert to WebP with alpha kept, quality about 82
```

Before shipping each one: render at 2x, look at a crop of every join (handles, wheels, hooks),
confirm the background is transparent and only one part carries tan.
