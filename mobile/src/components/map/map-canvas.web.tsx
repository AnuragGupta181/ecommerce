import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useEffectEvent, useRef } from "react";
import { colors } from "@/lib/theme";
import { MAP_STYLE_URL, type MapCanvasProps } from "./map-canvas.types";

/** The same map in a browser, where the native library does not run. */
export function MapCanvas({ center: { lat, lng }, zoom, marker, onReady, onFail }: MapCanvasProps) {
  const container = useRef<HTMLDivElement>(null);
  const ready = useEffectEvent(onReady);
  const fail = useEffectEvent(onFail);

  useEffect(() => {
    if (!container.current) return;
    const map = new maplibregl.Map({ container: container.current, style: MAP_STYLE_URL, center: [lng, lat], zoom });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
    if (marker) new maplibregl.Marker({ color: colors.brand500 }).setLngLat([lng, lat]).addTo(map);
    let drawn = false;
    map.once("load", () => {
      drawn = true;
      ready(async () => {
        const now = map.getCenter().wrap();
        return { lat: now.lat, lng: now.lng };
      });
    });
    // Before the first draw an error means no map at all; later it is one missing tile.
    map.on("error", () => {
      if (!drawn) fail();
    });
    return () => map.remove();
  }, [lat, lng, zoom, marker]);

  return <div ref={container} style={{ position: "absolute", inset: 0 }} />;
}
