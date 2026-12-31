import { AfterContent } from "./after-content";
import { ART, Drawing } from "./drawing";
import { GutterArt } from "./gutter-art";

/**
 * Thin navy line drawings (Icons8 Ouch, "Notion Line Art") that sit faintly behind the store.
 * Decoration only: aria-hidden, no pointer events, never under a card (cards are opaque white).
 * The CSS that sizes, fades and animates them lives in globals.css under the blue theme preview.
 * Every layer waits in <AfterContent> so the page's own content loads first.
 */

/** Faint drawings down both sides of a page, more of them the longer it is. Needs a `relative isolate` parent. */
export function PageLineArt() {
  return (
    <AfterContent>
      <GutterArt />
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

/** Three shop-life scenes in the middle of the desktop footer. */
export function FooterScene() {
  return (
    <AfterContent>
      <div aria-hidden className="footer-scene art-appear">
        {(["shop", "bike", "shopper"] as const).map((key) => (
          <Drawing key={key} art={ART[key]} className="footer-scene-item" />
        ))}
      </div>
    </AfterContent>
  );
}
