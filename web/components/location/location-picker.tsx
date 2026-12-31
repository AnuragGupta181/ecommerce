"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, LocateFixed, MapPin, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { currentPosition, MAX_ACCURACY_M, placeAt, placeOfPincode, writeLocationCookie } from "@/lib/client/location";
import { areaLabel, areasByDistance, formatDistance, notServedMessage, PRESET_AREAS, parseLatLng, presetByPincode, withPincode, type Point, type PresetArea } from "@/lib/geo";
import type { DeliveryLocation } from "@/lib/location";

/**
 * "Delivering to …" chip and the sheet to change it. Prices, shops and fees all depend on the
 * point, so a change refetches every query and re-renders the server components.
 */
export function LocationPicker({ location, compact = false }: { location: DeliveryLocation | null; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [place, setPlace] = useState("");
  /** Where a shopper we do not reach is, so the areas can be listed nearest first. */
  const [from, setFrom] = useState<Point | null>(null);
  const [checking, setChecking] = useState(false);
  const [locating, setLocating] = useState(false);
  /** Browsers can sit behind a second, system-level question; say so rather than look stuck. */
  const [slow, setSlow] = useState(false);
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

  useEffect(() => {
    if (!locating) return;
    const timer = window.setTimeout(() => setSlow(true), 4_000);
    return () => {
      window.clearTimeout(timer);
      setSlow(false);
    };
  }, [locating]);

  const choose = (next: DeliveryLocation) => {
    writeLocationCookie(next);
    setOpen(false);
    setError(null);
    setFrom(null);
    setPlace("");
    startRefresh(() => {
      queryClient.invalidateQueries();
      router.refresh();
    });
  };

  const detect = async () => {
    setLocating(true);
    setError(null);
    setFrom(null);
    try {
      const { accuracy, ...point } = await currentPosition();
      const found = await placeAt(point);
      setPlace(found?.pincode ?? "");
      if (accuracy > MAX_ACCURACY_M) {
        setError(`This device only knows roughly where you are. ${found?.pincode ? "Check the pincode above and press Set" : "Enter your pincode"}, or pick your area below.`);
        return;
      }
      const area = areaLabel(point);
      if (area) return choose({ ...point, label: withPincode(area, found?.pincode), source: "gps" });
      setFrom(point);
      setError(notServedMessage(found));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We couldn't find you.");
    } finally {
      setLocating(false);
    }
  };

  const chooseArea = (area: PresetArea) => choose({ lat: area.lat, lng: area.lng, label: withPincode(area.name, area.pincode), source: "manual" });

  const submitPincode = async (pincode: string) => {
    setChecking(true);
    setError(null);
    setFrom(null);
    const found = await placeOfPincode(pincode);
    setChecking(false);
    const area = found && areaLabel(found);
    if (found && area) return choose({ lat: found.lat, lng: found.lng, label: withPincode(area, pincode), source: "manual" });
    if (found) setFrom({ lat: found.lat, lng: found.lng });
    setError(notServedMessage(found ?? { name: null, pincode }));
  };

  const submitManual = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = place.trim();
    const area = presetByPincode(text);
    if (area) return chooseArea(area);
    if (/^[1-9]\d{5}$/.test(text)) return void submitPincode(text);
    const point = parseLatLng(text);
    if (point) return choose({ ...point, label: "Pinned location", source: "manual" });
    setError("Enter a 6-digit pincode, or coordinates like 25.59, 79.57.");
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

          <p role="status" className="mt-2 text-sm text-ink-soft empty:hidden">
            {slow ? "Still looking. If your browser or device asks to use your location, choose Allow or Yes." : ""}
          </p>

          <form onSubmit={submitManual} className="mt-4" noValidate>
            <label htmlFor="place" className="text-sm font-semibold">
              Pincode or coordinates
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="place"
                name="place"
                value={place}
                onChange={(event) => setPlace(event.target.value)}
                inputMode="text"
                autoComplete="postal-code"
                aria-describedby={error ? "location-error" : undefined}
                aria-invalid={error ? true : undefined}
                placeholder="210431"
                className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 focus:border-awning"
              />
              <button type="submit" disabled={checking} aria-busy={checking} className="min-h-11 rounded-xl border border-awning px-4 font-semibold text-awning-deep hover:bg-cream disabled:opacity-70">
                {checking ? "Checking…" : "Set"}
              </button>
            </div>
            {error && (
              <p id="location-error" role="alert" className="mt-2 rounded-xl border border-danger px-3 py-2 text-sm font-semibold text-danger">
                {error}
              </p>
            )}
          </form>

          <h3 className="mt-5 text-sm font-semibold">{from ? "Nearest areas we serve" : "Areas we serve"}</h3>
          <ul className="mt-2 grid grid-cols-2 gap-2">
            {(from ? areasByDistance(from) : PRESET_AREAS.map((area) => ({ ...area, km: null }))).map((area) => (
              <li key={area.pincode}>
                <button
                  type="button"
                  onClick={() => chooseArea(area)}
                  aria-pressed={location?.lat === area.lat && location?.lng === area.lng}
                  className="flex min-h-11 w-full flex-col items-start justify-center rounded-xl border border-line px-3 py-1.5 text-left hover:border-awning aria-pressed:border-awning-deep aria-pressed:bg-cream"
                >
                  <span className="font-semibold">{area.name}</span>
                  <span className="text-xs text-muted">{[area.pincode, formatDistance(area.km)].filter(Boolean).join(" · ")}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">
            Pincodes from{" "}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="inline-flex min-h-6 items-center underline underline-offset-2">
              © OpenStreetMap contributors
            </a>
          </p>
        </div>
      </dialog>
    </>
  );
}
