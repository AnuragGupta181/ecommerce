import type { Point } from "@/lib/geo";

export type MapCanvasProps = {
  center: Point;
  zoom: number;
  /** Puts a pin on the centre that moves with the map. */
  marker?: boolean;
  /** Called once the map is drawn, with a way to ask where its centre is now. */
  onReady: (getCenter: () => Promise<Point>) => void;
  onFail: () => void;
};

/** OpenFreeMap: free, no key, no uptime promise (docs/adr/0015). */
export const MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
