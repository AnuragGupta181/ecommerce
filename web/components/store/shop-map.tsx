"use client";

import { Map as MapIcon } from "lucide-react";
import { useId, useState } from "react";
import { MapCanvas } from "@/components/map/map-canvas";
import type { Point } from "@/lib/geo";

const STREET_ZOOM = 15;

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
      <div id={panelId} className="mt-2 basis-full empty:hidden">
        {open && (
          <MapCanvas lat={point.lat} lng={point.lng} zoom={STREET_ZOOM} marker cooperative label={`Map of ${name}`} failedText="The map could not load. Use the address or Directions instead." />
        )}
      </div>
    </>
  );
}
