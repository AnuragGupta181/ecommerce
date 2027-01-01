"use client";

import type { Map as MapLibreMap } from "maplibre-gl";
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";

/** OpenFreeMap: free, no key, no uptime promise, so every caller needs a way that works without the map (ADR 0015). */
const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
/** A blocked worker reports no error, so a map still blank after this long counts as failed. */
const LOAD_TIMEOUT_MS = 20_000;
/** Navy, the store's action colour. */
const PIN_COLOR = "#0B3D6B";

type MapCanvasProps = {
  lat: number;
  lng: number;
  zoom: number;
  label: string;
  failedText: string;
  /** Puts a marker on the point. Leave it out when `children` draw their own pin over the map. */
  marker?: boolean;
  /** One finger scrolls the page and two move the map. Off where moving the map is the whole purpose. */
  cooperative?: boolean;
  /** Called with the map once it can be used. */
  onReady?: (map: MapLibreMap) => void;
  children?: ReactNode;
};

/** Draws a map. Mount it only after a tap: that is when the library and the tiles are downloaded. */
export function MapCanvas({ lat, lng, zoom, label, failedText, marker = false, cooperative = false, onReady, children }: MapCanvasProps) {
  const container = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const ready = useEffectEvent((map: MapLibreMap) => onReady?.(map));

  useEffect(() => {
    let map: MapLibreMap | undefined;
    let closed = false;
    let drawn = false;
    // Before the first draw an error means no map at all; later it is one missing tile.
    const fail = () => {
      if (!drawn && !closed) setState("failed");
    };
    const timer = window.setTimeout(fail, LOAD_TIMEOUT_MS);
    async function draw() {
      const [maplibre] = await Promise.all([import("maplibre-gl"), import("maplibre-gl/dist/maplibre-gl.css")]);
      if (closed || !container.current) return;
      maplibre.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());
      const created = new maplibre.Map({ container: container.current, style: STYLE_URL, center: [lng, lat], zoom, cooperativeGestures: cooperative });
      map = created;
      created.addControl(new maplibre.NavigationControl({ showCompass: false }));
      if (marker) new maplibre.Marker({ color: PIN_COLOR }).setLngLat([lng, lat]).addTo(created);
      created.once("load", () => {
        if (closed) return;
        drawn = true;
        window.clearTimeout(timer);
        setState("ready");
        ready(created);
      });
      created.on("error", fail);
    }
    draw().catch(fail);
    return () => {
      closed = true;
      window.clearTimeout(timer);
      map?.remove();
    };
  }, [lat, lng, zoom, marker, cooperative]);

  return (
    <div className="w-full">
      <div role="region" aria-label={label} aria-busy={state === "loading"} className={`relative overflow-hidden h-72 rounded-xl border border-line bg-cream ${state === "failed" ? "hidden" : ""}`}>
        <div ref={container} className="size-full" />
        {state === "ready" && children}
      </div>
      <p role="status" className="mt-1 text-sm text-ink-soft empty:hidden">
        {state === "failed" ? failedText : state === "loading" ? "Loading map…" : ""}
      </p>
    </div>
  );
}
