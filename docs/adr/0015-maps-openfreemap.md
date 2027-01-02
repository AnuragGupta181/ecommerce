# 0015. Shop maps with OpenFreeMap and MapLibre, not Google Maps

- Status: Accepted (owner's choice on 2027-01-01)
- Date: 2027-01-01
- Deciders: repository owner

## Context

Shoppers and admins need to see where a shop is. Google's embedded map is free in India without a limit, but it
needs a Google Cloud account with a payment card, and a key that is visible in the browser and has to be restricted.

## Decision

- Draw maps with **MapLibre GL JS** (`maplibre-gl`, BSD-3-Clause) and the **OpenFreeMap** `liberty` style. No account,
  card or key. Commercial use is allowed and views are not limited.
- Load the library and the tiles only after a tap on "Show map". The shop page stays light, and a visitor who does
  not open the map sends nothing to OpenFreeMap.
- The same map chooses a spot: it moves under a fixed pin in the web address form and the portal branch form.
- **Directions** is a plain Google Maps link with the shop's latitude and longitude. It needs no key or billing, and opens the maps
  app on a phone.
- Keep the credit on the map. OpenFreeMap requires it, and MapLibre adds it by itself.

## Consequences

- OpenFreeMap promises no uptime. The written address and Directions therefore work without the map, and a map
  that does not load says so.
- OpenStreetMap may miss small roads and shops around Rath, Gohand and Sarila. The pin comes from our own data, so its place does not depend on them.
- If a Content-Security-Policy is added to `web/` or `frontend/`, it must allow `https://tiles.openfreemap.org` and a worker from our own domain.
- The phone app uses `@maplibre/maplibre-react-native` with the same style. It is native code: it does not run in Expo Go, and every installed app needs a new build before it gets this JavaScript.
- That library does not document web support, so the browser version of the app uses `maplibre-gl` **5** (`map-canvas.web.tsx`). Version 6, which `web/` and `frontend/` use, needs its worker as a separate file.
- If the service becomes unreliable, change the style address in the two `components/map/map-canvas.tsx` files and `mobile/src/components/map/map-canvas.types.ts`, or host the tiles ourselves.

## Alternatives considered

- Google Maps Embed: better known, but needs the account and card.
- Google Dynamic Maps: 70,000 free loads a month in India, then billed.

## Sources

[OpenFreeMap](https://openfreemap.org), [its terms](https://openfreemap.org/tos/),
[MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/),
[Google Maps links](https://developers.google.com/maps/architecture/maps-url),
[Google prices in India](https://developers.google.com/maps/billing-and-pricing/pricing-india)
