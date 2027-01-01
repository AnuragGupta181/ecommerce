"use client";

import { Map as MapIcon } from "lucide-react";
import { useId, useState } from "react";
import { MapCanvas } from "@/components/map/map-canvas";
import { Button } from "@/components/ui/button";

const STREET_ZOOM = 15;

/** A map of one shop. Nothing of it is downloaded until someone asks to see it. */
export function ShopMap({ lat, lng, label }: { lat: number; lng: number; label: string }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className="flex flex-col items-start gap-2">
      <Button size="sm" variant="outline" aria-expanded={open} aria-controls={panelId} aria-label={`${open ? "Hide" : "Show"} map of ${label}`} onClick={() => setOpen((current) => !current)}>
        <MapIcon aria-hidden size={14} /> {open ? "Hide map" : "Show map"}
      </Button>
      <div id={panelId} className="w-full empty:hidden">
        {open && <MapCanvas lat={lat} lng={lng} zoom={STREET_ZOOM} marker cooperative label={`Map of ${label}`} failedText="The map could not load. Use Directions instead." />}
      </div>
    </div>
  );
}
