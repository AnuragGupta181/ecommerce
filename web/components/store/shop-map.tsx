"use client";

import { Map as MapIcon } from "lucide-react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { useEffect, useId, useRef, useState } from "react";
import type { Point } from "@/lib/geo";

/** OpenFreeMap: free, no key, no uptime promise. Directions and the written address work without it. */
const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
const STREET_ZOOM = 15;
/** A blocked worker reports no error, so a map still blank after this long counts as failed. */
const LOAD_TIMEOUT_MS = 20_000;

/** Navy pin, the store's action colour. */
const PIN_COLOR = "#0B3D6B";

/** A shop on a map. The map library and tiles load only after a tap, so the page itself stays light. */
export function ShopMap({ point, name }: { point: Point; name: string }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`${open ? "Hide" : "Show"} map of ${name}`}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-awning px-4 text-sm font-semibold text-awning-deep hover:bg-cream"
      >
        <MapIcon aria-hidden className="size-4" /> {open ? "Hide map" : "Show map"}
      </button>
      <div id={panelId} className="basis-full empty:hidden">
        {open && <MapCanvas lat={point.lat} lng={point.lng} name={name} />}
      </div>
    </>
  );
}

function MapCanvas({ lat, lng, name }: Point & { name: string }) {
  const container = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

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
      // cooperativeGestures: one finger scrolls the page, two move the map.
      map = new maplibre.Map({ container: container.current, style: STYLE_URL, center: [lng, lat], zoom: STREET_ZOOM, cooperativeGestures: true });
      map.addControl(new maplibre.NavigationControl({ showCompass: false }));
      new maplibre.Marker({ color: PIN_COLOR }).setLngLat([lng, lat]).addTo(map);
      map.once("load", () => {
        drawn = true;
        window.clearTimeout(timer);
        if (!closed) setState("ready");
      });
      map.on("error", fail);
    }
    draw().catch(fail);
    return () => {
      closed = true;
      window.clearTimeout(timer);
      map?.remove();
    };
  }, [lat, lng]);

  return (
    <div className="mt-2">
      <div role="region" aria-label={`Map of ${name}`} aria-busy={state === "loading"} className={`relative h-64 overflow-hidden rounded-xl border border-line bg-cream ${state === "failed" ? "hidden" : ""}`}>
        <div ref={container} className="size-full" />
      </div>
      <p role="status" className="mt-1 text-sm text-ink-soft empty:hidden">
        {state === "failed" ? "The map could not load. Use the address or Directions instead." : state === "loading" ? "Loading map…" : ""}
      </p>
    </div>
  );
}
