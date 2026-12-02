"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, LocateFixed, MapPin, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { currentPosition, nearestAreaName, writeLocationCookie } from "@/lib/client/location";
import { PRESET_AREAS, parseLatLng, presetByPincode } from "@/lib/geo";
import type { DeliveryLocation } from "@/lib/location";

/**
 * "Delivering to …" chip and the sheet to change it. Prices, shops and fees all depend on the
 * point, so a change refetches every query and re-renders the server components.
 */
export function LocationPicker({ location, compact = false }: { location: DeliveryLocation | null; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const ref = useRef<HTMLDialogElement>(null);
  const queryClient = useQueryClient();
  const router = useRouter();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const choose = (next: DeliveryLocation) => {
    writeLocationCookie(next);
    setOpen(false);
    setError(null);
    startRefresh(() => {
      queryClient.invalidateQueries();
      router.refresh();
    });
  };

  const detect = async () => {
    setLocating(true);
    setError(null);
    try {
      const point = await currentPosition();
      choose({ ...point, label: nearestAreaName(point) ?? "Current location", source: "gps" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We couldn't find you.");
    } finally {
      setLocating(false);
    }
  };

  const submitManual = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get("place") ?? "").trim();
    const area = presetByPincode(text);
    if (area) return choose({ lat: area.lat, lng: area.lng, label: area.name, source: "manual" });
    const point = parseLatLng(text);
    if (point) return choose({ ...point, label: "Pinned location", source: "manual" });
    setError("Enter a 6-digit pincode we serve, or coordinates like 12.97, 77.59.");
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-busy={refreshing}
        className={
          compact && location
            ? "flex min-h-11 max-w-full items-center gap-1 rounded-xl text-left text-sm text-ink lg:max-w-[11rem] lg:px-2 lg:hover:bg-cream"
            : compact
            ? // Header: a full-width card on phones and tablets (as in the app), a small chip on desktop.
              "flex min-h-14 w-full min-w-0 items-center gap-2 rounded-2xl bg-cream px-3 py-2 text-left text-ink hover:bg-cream-strong lg:min-h-11 lg:w-auto lg:max-w-[11rem] lg:gap-1.5 lg:rounded-xl lg:bg-transparent lg:px-2 lg:py-0 lg:hover:bg-cream"
            : "flex min-h-11 max-w-[16rem] min-w-0 items-center gap-1.5 rounded-xl px-2 text-left text-ink hover:bg-cream"
        }
      >
        <MapPin aria-hidden className="size-5 shrink-0 text-awning-deep" />
        <span className={`min-w-0 leading-tight ${compact ? "flex-1 lg:flex-none" : ""}`}>
          <span className={compact && location ? "sr-only lg:not-sr-only lg:block lg:text-xs lg:text-muted" : "block text-xs text-muted"}>{location ? "Delivering to" : "Set location"}</span>
          <span className="block truncate font-semibold">{location?.label ?? "Choose your area"}</span>
        </span>
        <ChevronDown aria-hidden className="size-4 shrink-0" />
      </button>

      <dialog
        ref={ref}
        aria-labelledby="location-title"
        onCancel={(event) => {
          event.preventDefault();
          setOpen(false);
        }}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-0 text-ink shadow-crate backdrop:bg-ink/50"
      >
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="location-title" className="font-display text-lg font-bold text-ink">
                Where should we deliver?
              </h2>
              <p className="mt-1 text-sm text-ink-soft">Prices, shops and delivery fees depend on your area.</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-cream">
              <X aria-hidden className="size-5" />
            </button>
          </div>

          <button
            type="button"
            onClick={detect}
            disabled={locating}
            aria-busy={locating}
            className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-awning-deep px-4 font-semibold text-awning-ink hover:bg-awning disabled:opacity-70"
          >
            <LocateFixed aria-hidden className="size-5" />
            {locating ? "Finding you…" : "Use my current location"}
          </button>

          <form onSubmit={submitManual} className="mt-4" noValidate>
            <label htmlFor="place" className="text-sm font-semibold">
              Pincode or coordinates
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="place"
                name="place"
                inputMode="text"
                autoComplete="postal-code"
                aria-describedby={error ? "location-error" : undefined}
                aria-invalid={error ? true : undefined}
                placeholder="560038"
                className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 focus:border-awning"
              />
              <button type="submit" className="min-h-11 rounded-xl border border-awning px-4 font-semibold text-awning-deep hover:bg-cream">
                Set
              </button>
            </div>
            {error && (
              <p id="location-error" role="alert" className="mt-2 text-sm text-danger">
                {error}
              </p>
            )}
          </form>

          <h3 className="mt-5 text-sm font-semibold">Areas we serve</h3>
          <ul className="mt-2 grid grid-cols-2 gap-2">
            {PRESET_AREAS.map((area) => (
              <li key={area.pincode}>
                <button
                  type="button"
                  onClick={() => choose({ lat: area.lat, lng: area.lng, label: area.name, source: "manual" })}
                  aria-pressed={location?.label === area.name}
                  className="flex min-h-11 w-full flex-col items-start justify-center rounded-xl border border-line px-3 py-1.5 text-left hover:border-awning aria-pressed:border-awning-deep aria-pressed:bg-cream"
                >
                  <span className="font-semibold">{area.name}</span>
                  <span className="text-xs text-muted">{area.pincode}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </dialog>
    </>
  );
}
