"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ART, Drawing } from "./drawing";

/** Same spacing as `.line-art` in globals.css; a tilted drawing needs up to 13rem of height. */
const ROW_REM = 26;
const DRAWING_REM = 13;

/** Repeats down the page, tilted a little each way so they feel hand-placed; `float` marks the
 * few that drift gently. An odd count, so a repeat lands on the other side of the page. */
const CYCLE: { art: keyof typeof ART; tilt: number; float?: boolean }[] = [
  { art: "bike", tilt: -8, float: true },
  { art: "shop", tilt: 7 },
  { art: "truck", tilt: 10 },
  { art: "cart", tilt: -9, float: true },
  { art: "medicines", tilt: -6 },
  { art: "parcel", tilt: 8 },
  { art: "shopper", tilt: 6, float: true },
  { art: "map", tilt: -10 },
  { art: "walker", tilt: 7 },
];

/** As many drawings as the page has room for: one on an empty store, more as products fill it. */
export function GutterArt() {
  const layer = useRef<HTMLDivElement>(null);
  const [rows, setRows] = useState(0);

  useEffect(() => {
    const el = layer.current;
    if (!el) return;
    // The layer is absolutely placed, so adding drawings never changes the height it measures.
    const observer = new ResizeObserver(([entry]) => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      setRows(Math.max(1, Math.floor((entry.contentRect.height / rem - DRAWING_REM) / ROW_REM) + 1));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={layer} aria-hidden className="line-art-layer art-appear">
      {Array.from({ length: rows }, (_, row) => {
        const { art, tilt, float } = CYCLE[row % CYCLE.length];
        return (
          <Drawing
            key={row}
            art={ART[art]}
            className={`line-art line-art-${row % 2 === 0 ? "right" : "left"} ${float ? "line-art-float" : ""}`}
            style={{ "--art-row": row, rotate: `${tilt}deg` } as CSSProperties}
          />
        );
      })}
    </div>
  );
}
