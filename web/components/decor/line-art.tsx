import Image from "next/image";
import type { CSSProperties } from "react";
import { AfterContent } from "./after-content";

/**
 * Thin navy line drawings (Icons8 Ouch, "Notion Line Art") that sit faintly behind the store.
 * Decoration only: aria-hidden, no pointer events, never under a card (cards are opaque white).
 * The CSS that sizes, fades and animates them lives in globals.css under the blue theme preview.
 * Every layer waits in <AfterContent> so the page's own content loads first.
 */

type Art = { src: string; w: number; h: number };

const ART = {
  bike: { src: "/illustrations/courier-bike.webp", w: 320, h: 320 },
  walker: { src: "/illustrations/courier-walking.webp", w: 253, h: 320 },
  cart: { src: "/illustrations/grocery-cart.webp", w: 273, h: 320 },
  truck: { src: "/illustrations/hand-truck.webp", w: 320, h: 320 },
  map: { src: "/illustrations/map-route.webp", w: 320, h: 278 },
  medicines: { src: "/illustrations/medicines.webp", w: 266, h: 320 },
  parcel: { src: "/illustrations/parcel-bag.webp", w: 320, h: 246 },
  shopper: { src: "/illustrations/shopper-cart.webp", w: 302, h: 320 },
  shop: { src: "/illustrations/storefront.webp", w: 320, h: 320 },
} satisfies Record<string, Art>;

/** Down the page, alternating sides and tilted a little each way so they feel hand-placed;
 * `float` marks the few that drift gently. */
const PAGE: { art: keyof typeof ART; top: string; side: "left" | "right"; tilt: number; float?: boolean }[] = [
  { art: "bike", top: "1%", side: "right", tilt: -8, float: true },
  { art: "shop", top: "11%", side: "left", tilt: 7 },
  { art: "truck", top: "22%", side: "right", tilt: 10 },
  { art: "cart", top: "33%", side: "left", tilt: -9, float: true },
  { art: "medicines", top: "44%", side: "right", tilt: -6 },
  { art: "parcel", top: "55%", side: "left", tilt: 8 },
  { art: "shopper", top: "66%", side: "right", tilt: 6, float: true },
  { art: "map", top: "77%", side: "left", tilt: -10 },
  { art: "walker", top: "88%", side: "right", tilt: 7 },
];

/**
 * Shown at most 160 px wide, so the 320 px source already covers 2x screens: no optimizer pass.
 * Eager, because <AfterContent> already mounts them only after the page has loaded, so lazy
 * loading saves nothing; and on a short page the header or footer drawing is the largest paint,
 * where a lazy image delays LCP (and Next warns about it).
 */
function Drawing({ art, className = "", style }: { art: Art; className?: string; style?: CSSProperties }) {
  return (
    <Image src={art.src} alt="" width={art.w} height={art.h} unoptimized loading="eager" fetchPriority="low" draggable={false} className={`h-auto select-none ${className}`} style={style} />
  );
}

/** Faint drawings down both sides of the home page. Needs a `relative isolate` parent. */
export function PageLineArt() {
  return (
    <AfterContent>
      <div aria-hidden className="line-art-layer art-appear">
        {PAGE.map(({ art, top, side, tilt, float }) => (
          <Drawing key={art} art={ART[art]} className={`line-art line-art-${side} ${float ? "line-art-float" : ""}`} style={{ top, rotate: `${tilt}deg` }} />
        ))}
      </div>
    </AfterContent>
  );
}

/** A small courier riding along the header's bottom border. */
export function HeaderRider() {
  return (
    <AfterContent>
      <div aria-hidden className="header-rider-track art-appear">
        <Drawing art={ART.bike} className="header-rider" />
      </div>
    </AfterContent>
  );
}

/** A row of shop-life scenes across the top of the footer. */
export function FooterScene() {
  return (
    <AfterContent>
      <div aria-hidden className="footer-scene art-appear">
        {(["shop", "bike", "shopper", "truck", "parcel", "walker"] as const).map((key) => (
          <Drawing key={key} art={ART[key]} className="footer-scene-item" />
        ))}
      </div>
    </AfterContent>
  );
}
