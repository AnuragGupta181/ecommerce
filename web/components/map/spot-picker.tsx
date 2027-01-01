"use client";

import { MapPin } from "lucide-react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { useId, useState } from "react";
import { MapCanvas } from "@/components/map/map-canvas";

/** Close enough to tell one door from the next, or the whole town when only the area is known. */
const DOOR_ZOOM = 17;
const TOWN_ZOOM = 13;

type SpotPickerProps = {
  start: { lat: number; lng: number };
  /** True when `start` is only an area, so the map opens wider. */
  rough?: boolean;
  /** What the pin should point at, like "your door". */
  target: string;
  failedText: string;
  onConfirm: (point: { lat: number; lng: number }) => void;
  onCancel: () => void;
};

/** Choose a spot by moving the map under a fixed pin. Arrow keys move it too, so no dragging is needed. */
export function SpotPicker({ start, rough = false, target, failedText, onConfirm, onCancel }: SpotPickerProps) {
  const [map, setMap] = useState<MapLibreMap | null>(null);
  const hintId = useId();
  const confirm = () => {
    if (!map) return;
    const { lat, lng } = map.getCenter().wrap();
    onConfirm({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
  };
  return (
    <div role="group" aria-label="Choose the spot on a map" aria-describedby={hintId} className="space-y-3">
      <p id={hintId} className="text-sm text-ink-soft">
        Move the map until the pin is on {target}. On a keyboard, select the map, then use the arrow keys, + and -.
      </p>
      <MapCanvas key={`${start.lat},${start.lng}`} lat={start.lat} lng={start.lng} zoom={rough ? TOWN_ZOOM : DOOR_ZOOM} label="Map for choosing the spot" failedText={failedText} onReady={setMap}>
        {/* The tip of the icon, not its middle, marks the centre of the map. */}
        <MapPin aria-hidden className="fill-surface text-awning-deep pointer-events-none absolute top-1/2 left-1/2 size-10 -translate-x-1/2 -translate-y-[92%]" />
      </MapCanvas>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={confirm} disabled={!map} className="min-h-11 rounded-xl bg-awning-deep px-4 font-semibold text-awning-ink hover:bg-awning disabled:opacity-60">
          Confirm this spot
        </button>
        <button type="button" onClick={onCancel} className="min-h-11 rounded-xl border border-awning px-4 font-semibold text-awning-deep hover:bg-cream">
          Close map
        </button>
      </div>
    </div>
  );
}
