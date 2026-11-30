# 0009. Icons: Lucide, Icons8 as a fallback, no emoji in code

- Status: Accepted
- Date: 2026-11-30
- Deciders: repository owner

## Context

The owner asked for no emoji in the project, now and in old code, and for Icons8 icons where an
icon is needed. All three apps already use Lucide (`lucide-react` in `web/` and `frontend/`,
`lucide-react-native` in `mobile/`): about 165 files and 100 distinct icons, recoloured with
`currentColor` to follow the design tokens. A few emoji and pictographic characters were left:
`★` in ratings and `✓` in seed and smoke output.

The owner's Icons8 plan (GitHub Students) has no MCP access to SVGs: through the MCP only PNG URLs
are free. PNGs are one fixed colour, would load from `img.icons8.com`, and ask for attribution.

## Decision

1. **No emoji or pictographic characters in code or its output**: UI copy, notifications, seed and
   log output. Ratings use Lucide's `Star` with screen-reader text; text-only chips say "4 stars";
   logs say `ok` / `FAIL`. Docs may keep emoji (the owner's call), such as the access legend
   🌐 👤 🏪 🛡 in `docs/API.md`.
2. **Lucide stays the icon set** in every app. Replacing it would touch about 165 files for no
   visible gain and lose recolouring.
3. **Icons8 is the fallback** when Lucide has no fitting icon: choose it with the Icons8 MCP, then
   commit the SVG (downloaded under the owner's plan) to the app and render it with `currentColor`.
   No hotlinked PNGs.
4. `web/bonkersui/` is an upstream reference file that is not built or shipped; it is left as is.

## Consequences

- One icon look across the apps, and no new dependency.
- The rule lives in AGENTS.md (rule 10) and DESIGN.md §7, so agents follow it in new code.
- Nothing checks it automatically yet; a CI grep for pictographic characters could be added later.

## Alternatives considered

- Replace Lucide with Icons8 PNGs from the MCP: fixed colours, a hotlinked third-party host and
  attribution. Rejected.
- Replace Lucide with Line Awesome (Icons8's open-source set): a large swap with no visible gain.
  Rejected.
