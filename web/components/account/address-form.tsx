"use client";

import { LocateFixed, Map as MapIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { SpotPicker } from "@/components/map/spot-picker";
import { Field, FormMessage } from "@/components/ui/form";
import { usePincodePoint, useSaveAddress } from "@/hooks/use-account";
import { errorMessage, fieldErrors } from "@/lib/api-error";
import { safeNext } from "@/lib/auth/routes";
import { currentPosition, MAX_ACCURACY_M, placeAt } from "@/lib/client/location";
import { addressOutsideMessage, areaLabel, mergePlace, pincodeMismatchMessage, PRESET_AREAS, type PlaceParts, type Point } from "@/lib/geo";
import type { DeliveryLocation } from "@/lib/location";
import type { Address, AddressInput } from "@/lib/types";

const TYPES: AddressInput["type"][] = ["HOME", "WORK", "OTHER"];
const typeLabel = (type: string) => type.charAt(0) + type.slice(1).toLowerCase();

/** Add or edit an address. The pin decides distance and delivery fee, so it matters more than the typed text. */
export function AddressForm({
  existing,
  defaults,
  next,
}: {
  existing?: Address;
  defaults: { name: string; phone: string; area: DeliveryLocation | null };
  next: string;
}) {
  const router = useRouter();
  const save = useSaveAddress();
  const [locating, setLocating] = useState(false);
  const [picking, setPicking] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  /** The pin is only the area picked in the header, often a town centre, until GPS or the shopper confirms it. */
  const [approximate, setApproximate] = useState(existing?.lat == null && defaults.area !== null);
  const [confirmed, setConfirmed] = useState(false);
  /** What the pin's place is called, when the typed city, state or pincode says something else. */
  const [detected, setDetected] = useState<PlaceParts | null>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<AddressInput>(() => ({
    name: existing?.name ?? defaults.name,
    phone: existing?.phone ?? defaults.phone,
    line1: existing?.line1 ?? "",
    line2: existing?.line2 ?? "",
    landmark: existing?.landmark ?? "",
    city: existing?.city ?? "",
    state: existing?.state ?? "",
    pincode: existing?.pincode ?? "",
    type: existing?.type ?? "HOME",
    isDefault: existing?.isDefault ?? false,
    lat: existing?.lat ?? defaults.area?.lat ?? null,
    lng: existing?.lng ?? defaults.area?.lng ?? null,
  }));
  const errors = fieldErrors(save.error);
  const generalError = save.error && Object.keys(errors).length === 0 ? errorMessage(save.error) : undefined;
  const set = <K extends keyof AddressInput>(key: K, value: AddressInput[K]) => setForm((current) => ({ ...current, [key]: value }));

  const pin = form.lat != null && form.lng != null ? { lat: form.lat, lng: form.lng } : null;
  const pincodePoint = usePincodePoint(form.pincode.trim()).data ?? null;
  const warnings = [addressOutsideMessage(pin ?? pincodePoint), pincodeMismatchMessage(pin, form.pincode.trim(), pincodePoint)].filter((text) => text !== null);

  const mapStart = pin ?? pincodePoint ?? PRESET_AREAS[0];

  /** Moves the pin to a spot the shopper vouched for, and names the place without overwriting typed text. */
  const placePin = async (point: Point) => {
    setForm((current) => ({ ...current, ...point }));
    setApproximate(false);
    setDetected(null);
    setPinError(null);
    const place = await placeAt(point);
    const found = { city: place?.name, state: place?.state, pincode: place?.pincode };
    setForm((current) => ({ ...current, ...mergePlace(current, found).filled, line2: current.line2 || areaLabel(point) || "" }));
    setDetected(mergePlace(form, found).replacement);
  };

  const locate = async () => {
    setLocating(true);
    setPinError(null);
    try {
      const { accuracy, ...point } = await currentPosition();
      if (accuracy > MAX_ACCURACY_M) throw new Error("This device only gave a rough location. Try again on a phone, or fill in the address yourself.");
      setPicking(false);
      await placePin(point);
    } catch (error) {
      setPinError(errorMessage(error));
    } finally {
      setLocating(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (approximate && !confirmed) {
      setPinError("Use your current location, choose the spot on the map, or confirm the approximate pin.");
      confirmRef.current?.focus();
      return;
    }
    const input = { ...form, line2: form.line2?.trim() || null, landmark: form.landmark?.trim() || null };
    save.mutate(
      { id: existing?.id, input },
      {
        onSuccess: () => {
          toast.success(existing ? "Address updated" : "Address saved");
          router.push(safeNext(next));
        },
      },
    );
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="rounded-xl border border-line bg-surface p-4">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={locate} disabled={locating} aria-busy={locating} className="flex min-h-11 items-center gap-2 rounded-xl border border-awning px-4 font-semibold text-awning-deep hover:bg-cream disabled:opacity-60">
            <LocateFixed aria-hidden className="size-5" />
            {locating ? "Finding you…" : form.lat != null ? "Update pin to my current location" : "Use my current location"}
          </button>
          {!picking && (
            <button type="button" onClick={() => setPicking(true)} className="flex min-h-11 items-center gap-2 rounded-xl border border-awning px-4 font-semibold text-awning-deep hover:bg-cream">
              <MapIcon aria-hidden className="size-5" />
              Choose on map
            </button>
          )}
        </div>
        {picking && (
          <div className="mt-3">
            <SpotPicker
              start={{ lat: mapStart.lat, lng: mapStart.lng }}
              rough={approximate || !pin}
              target="your door"
              failedText="The map could not load. Use your current location, or fill in the address below."
              onConfirm={(point) => {
                setPicking(false);
                void placePin(point);
              }}
              onCancel={() => setPicking(false)}
            />
          </div>
        )}
        <p className="mt-2 text-sm text-ink-soft" aria-live="polite">
          {approximate
            ? `Approximate pin: ${defaults.area?.label}. This is the area you picked, not your door. Distance and delivery charge are worked out from it.`
            : pin
              ? `Delivery pin: ${pin.lat.toFixed(4)}, ${pin.lng.toFixed(4)}`
              : "No delivery pin yet. Shops use it to work out distance and delivery charge."}
        </p>
        {approximate && (
          <label className="mt-1 flex min-h-11 items-center gap-3 font-semibold">
            <input
              ref={confirmRef}
              type="checkbox"
              checked={confirmed}
              onChange={(e) => {
                setConfirmed(e.target.checked);
                setPinError(null);
              }}
              aria-describedby={pinError ? "pin-error" : undefined}
              className="size-6 accent-awning-deep"
            />
            Use this approximate pin
          </label>
        )}
        {detected && (
          <div role="status" className="mt-2 text-sm text-ink">
            <p>The pin is in {[detected.city, detected.state, detected.pincode].filter(Boolean).join(", ")}.</p>
            <button
              type="button"
              onClick={() => {
                setForm((current) => ({ ...current, ...detected }));
                setDetected(null);
              }}
              className="mt-1 min-h-11 rounded-xl border border-awning px-4 font-semibold text-awning-deep hover:bg-cream"
            >
              Use this in the address
            </button>
          </div>
        )}
        {warnings.map((text) => (
          <p key={text} role="status" className="mt-2 text-sm font-semibold text-ink">
            {text}
          </p>
        ))}
        {pinError && (
          <p id="pin-error" role="alert" className="mt-1 text-sm text-danger">
            {pinError}
          </p>
        )}
      </div>
      <FormMessage ok={false} message={generalError} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" name="name" autoComplete="name" value={form.name} onChange={(e) => set("name", e.target.value)} error={errors.name} required />
        <Field label="Phone" name="phone" type="tel" autoComplete="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} error={errors.phone} required />
      </div>
      <Field label="House no., building, street" name="line1" autoComplete="address-line1" value={form.line1} onChange={(e) => set("line1", e.target.value)} error={errors.line1} required />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Area, colony (optional)" name="line2" autoComplete="address-line2" value={form.line2 ?? ""} onChange={(e) => set("line2", e.target.value)} error={errors.line2} />
        <Field label="Landmark (optional)" name="landmark" value={form.landmark ?? ""} onChange={(e) => set("landmark", e.target.value)} error={errors.landmark} />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="City" name="city" autoComplete="address-level2" value={form.city} onChange={(e) => set("city", e.target.value)} error={errors.city} required />
        <Field label="State" name="state" autoComplete="address-level1" value={form.state} onChange={(e) => set("state", e.target.value)} error={errors.state} required />
        <Field
          label="Pincode"
          name="pincode"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={6}
          value={form.pincode}
          onChange={(e) => set("pincode", e.target.value)}
          error={errors.pincode}
          required
        />
      </div>
      <fieldset>
        <legend className="mb-2 font-semibold">Address type</legend>
        <div className="flex flex-wrap gap-2">
          {TYPES.map((type) => (
            <label key={type} className="flex min-h-11 items-center rounded-xl border border-line bg-surface px-4 font-semibold has-[:checked]:border-awning-deep has-[:checked]:bg-cream has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-awning-deep">
              <input type="radio" name="type" value={type} checked={form.type === type} onChange={() => set("type", type)} className="sr-only" />
              {typeLabel(type)}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex min-h-11 items-center gap-3 font-semibold">
        <input type="checkbox" checked={form.isDefault} onChange={(e) => set("isDefault", e.target.checked)} className="size-6 accent-awning-deep" />
        Make this my default address
      </label>
      <button type="submit" disabled={save.isPending} aria-busy={save.isPending} className="min-h-12 w-full rounded-xl bg-awning-deep px-4 font-display text-lg font-bold text-awning-ink hover:bg-awning disabled:opacity-70 sm:w-auto sm:px-8">
        {save.isPending ? "Saving…" : "Save address"}
      </button>
    </form>
  );
}
