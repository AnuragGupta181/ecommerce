import Image from "next/image";
import type { CSSProperties } from "react";

type Art = { src: string; w: number; h: number };

export const ART = {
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

/**
 * No height utility here: it would override the sizes in globals.css (components layer).
 * Shown at most 160 px wide, so the 320 px source already covers 2x screens: no optimizer pass.
 * Eager, because <AfterContent> already mounts them only after the page has loaded, so lazy
 * loading saves nothing; and on a short page the header or footer drawing is the largest paint,
 * where a lazy image delays LCP (and Next warns about it).
 */
export function Drawing({ art, className = "", style }: { art: Art; className?: string; style?: CSSProperties }) {
  return (
    <Image src={art.src} alt="" width={art.w} height={art.h} unoptimized loading="eager" fetchPriority="low" draggable={false} className={`select-none ${className}`} style={style} />
  );
}
