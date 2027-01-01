"use client";

import { Map as MapIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/** Free OpenStreetMap tiles without a key (https://openfreemap.org). MapLibre adds the credit they require. */
const MAP_STYLE = "https://tiles.openfreemap.org/styles/liberty";
const ZOOM = 15;
/** A blocked worker reports no error, so a map still blank after this long counts as failed. */
const LOAD_TIMEOUT_MS = 20_000;

type ShopMapProps = { lat: number; lng: number; label: string };

/** A map of one shop. Nothing of it is downloaded until someone asks to see it. */
export function ShopMap(props: ShopMapProps) {
  const [open, setOpen] = useState(false);
  const regionId = useId();
  return (
    <div className="flex flex-col items-start gap-2">
      <Button size="sm" variant="outline" aria-expanded={open} aria-controls={open ? regionId : undefined} onClick={() => setOpen((current) => !current)}>
        <MapIcon aria-hidden size={14} /> {open ? "Hide map" : "Show map"}
      </Button>
      {open ? <MapCanvas key={`${props.lat},${props.lng}`} id={regionId} {...props} /> : null}
    </div>
  );
}

function MapCanvas({ id, lat, lng, label }: ShopMapProps & { id: string }) {
  const container = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    let cancelled = false;
    let loaded = false;
    let remove: (() => void) | undefined;
    const fail = () => {
      if (cancelled || loaded) return;
      cancelled = true;
      window.clearTimeout(timer);
      remove?.();
      remove = undefined;
      setStatus("failed");
    };
    const timer = window.setTimeout(fail, LOAD_TIMEOUT_MS);

    async function draw() {
      const [maplibre] = await Promise.all([import("maplibre-gl"), import("maplibre-gl/dist/maplibre-gl.css")]);
      if (cancelled || !container.current) return;
      maplibre.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());
      const map = new maplibre.Map({ container: container.current, style: MAP_STYLE, center: [lng, lat], zoom: ZOOM, cooperativeGestures: true });
      remove = () => map.remove();
      map.addControl(new maplibre.NavigationControl({ showCompass: false }));
      new maplibre.Marker().setLngLat([lng, lat]).addTo(map);
      // Once it has loaded, a single missing tile is no reason to take the map away.
      map.on("error", fail);
      map.once("load", () => {
        loaded = true;
        window.clearTimeout(timer);
        setStatus("ready");
      });
    }
    draw().catch(fail);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      remove?.();
    };
  }, [lat, lng]);

  return (
    <div id={id} role="region" aria-label={`Map of ${label}`} aria-busy={status === "loading"} className="w-full">
      {status === "failed" ? (
        <p role="alert" className="text-sm text-danger">
          The map could not load. Use Directions instead.
        </p>
      ) : (
        <>
          {status === "loading" ? (
            <p role="status" className="mb-2 text-xs text-ink-500">
              Loading map…
            </p>
          ) : null}
          <div ref={container} className="h-72 w-full overflow-hidden rounded-control border border-line" />
        </>
      )}
    </div>
  );
}
