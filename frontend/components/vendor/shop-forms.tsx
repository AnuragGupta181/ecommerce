"use client";

import { Pencil, Plus, UserPlus } from "lucide-react";
import { useState, type Dispatch, type SetStateAction } from "react";
import { placeAt } from "@/app/vendor/place-actions";
import { addStaff, deleteExtra, saveBranch, saveExtra, saveOwnerPin, saveShopProfile, setBranchOnline } from "@/app/vendor/(portal)/shop/actions";
import { SpotPicker } from "@/components/map/spot-picker";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { PasswordInput } from "@/components/ui/password-input";
import { ImagePicker } from "@/components/ui/image-picker";
import { Modal } from "@/components/ui/modal";
import { Switch } from "@/components/ui/switch";
import { BRANCH_POINT_MESSAGE, branchPointErrors, MAP_START, type DetectedPlace } from "@/lib/branch-point";
import { paiseToRupees, rupeesToPaise } from "@/lib/format";
import type { Branch, BranchInput, GstScheme, Vendor, VendorExtra, VendorProfileInput } from "@/lib/marketplace-types";
import { shopPosition } from "@/lib/shop-position";
import { useAction } from "@/lib/use-action";

const blankToNull = (value: string) => (value.trim() ? value.trim() : null);

export function ShopProfileForm({ vendor, canEdit }: { vendor: Vendor; canEdit: boolean }) {
  const [input, setInput] = useState({
    shopName: vendor.shopName,
    description: vendor.description,
    logoUrl: vendor.logoUrl ?? "",
    phone: vendor.phone,
    email: vendor.email,
    address: vendor.address,
    gstin: vendor.gstin ?? "",
    payoutUpi: vendor.payoutUpi ?? "",
    payoutDetails: vendor.payoutDetails ?? "",
    subscriptionsEnabled: vendor.subscriptionsEnabled,
    expiryAlertDays: String(vendor.expiryAlertDays),
    billPrefix: vendor.billPrefix ?? "",
    counterUpi: vendor.counterUpi ?? "",
    staffMaxDiscount: String(vendor.staffMaxDiscountBps / 100),
    counterReturnDays: String(vendor.counterReturnDays),
  });
  const [gstScheme, setGstScheme] = useState<GstScheme>(vendor.gstScheme);
  const { pending, fieldErrors, run } = useAction();
  const text = (key: Exclude<keyof typeof input, "subscriptionsEnabled">) => ({
    id: `shop-${key}`,
    value: input[key],
    disabled: !canEdit,
    onChange: (event: { target: { value: string } }) => setInput((current) => ({ ...current, [key]: event.target.value })),
  });

  function submit() {
    const payload: VendorProfileInput = {
      ...input,
      logoUrl: blankToNull(input.logoUrl),
      gstin: blankToNull(input.gstin),
      payoutUpi: blankToNull(input.payoutUpi),
      payoutDetails: blankToNull(input.payoutDetails),
      expiryAlertDays: Number(input.expiryAlertDays) || 7,
      gstScheme,
      billPrefix: blankToNull(input.billPrefix),
      counterUpi: blankToNull(input.counterUpi),
      staffMaxDiscountBps: Math.round((Number(input.staffMaxDiscount) || 0) * 100),
      counterReturnDays: Number(input.counterReturnDays) || 0,
    };
    run(() => saveShopProfile(payload), { success: "Shop details saved" });
  }

  return (
    <Card title="Shop details">
      <div className="grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Shop name" htmlFor="shop-shopName" error={fieldErrors.shopName}>
          <Input {...text("shopName")} />
        </Field>
        <Field label="GSTIN (optional)" htmlFor="shop-gstin" error={fieldErrors.gstin}>
          <Input {...text("gstin")} />
        </Field>
        <Field label="Phone" htmlFor="shop-phone" error={fieldErrors.phone}>
          <Input {...text("phone")} inputMode="tel" />
        </Field>
        <Field label="Email" htmlFor="shop-email" error={fieldErrors.email}>
          <Input {...text("email")} type="email" />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Address" htmlFor="shop-address" error={fieldErrors.address}>
            <Input {...text("address")} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="About the shop" htmlFor="shop-description">
            <Textarea {...text("description")} rows={2} />
          </Field>
        </div>
        <Field label="UPI ID for payouts" htmlFor="shop-payoutUpi" error={fieldErrors.payoutUpi}>
          <Input {...text("payoutUpi")} placeholder="shop@upi" />
        </Field>
        <Field label="UPI id for the counter QR" htmlFor="shop-counterUpi" error={fieldErrors.counterUpi} hint="Blank uses the payout UPI id">
          <Input {...text("counterUpi")} placeholder="shop@okicici" />
        </Field>
        <Field label="Bank details (optional)" htmlFor="shop-payoutDetails">
          <Input {...text("payoutDetails")} placeholder="A/c, IFSC" />
        </Field>
        <Field label="GST" htmlFor="shop-gstScheme" error={fieldErrors.gstScheme} hint={gstScheme === "REGULAR" ? "Bills are tax invoices with GST shown" : gstScheme === "COMPOSITION" ? "Bills are bills of supply, GST not shown" : "Plain bills"}>
          <Select id="shop-gstScheme" value={gstScheme} disabled={!canEdit} onChange={(event) => setGstScheme(event.target.value as GstScheme)}>
            <option value="REGULAR">Registered (regular GST)</option>
            <option value="COMPOSITION">Composition scheme</option>
            <option value="UNREGISTERED">Not registered</option>
          </Select>
        </Field>
        <Field label="Bill number prefix" htmlFor="shop-billPrefix" error={fieldErrors.billPrefix} hint={`Bills look like ${(input.billPrefix || vendor.slug.replace(/[^a-z0-9]/gi, "").slice(0, 10)).toUpperCase()}/2026-27/000123`}>
          <Input {...text("billPrefix")} placeholder="SHARMA" />
        </Field>
        <Field label="Staff may give up to (% discount)" htmlFor="shop-staffMaxDiscount" error={fieldErrors.staffMaxDiscountBps} hint="More, or a lowered price, needs your PIN">
          <Input {...text("staffMaxDiscount")} inputMode="decimal" />
        </Field>
        <Field label="Counter returns within (days)" htmlFor="shop-counterReturnDays" error={fieldErrors.counterReturnDays} hint="Staff can exchange within these days; refunds need your PIN">
          <Input {...text("counterReturnDays")} inputMode="numeric" />
        </Field>
        <Field label="Warn me before expiry (days)" htmlFor="shop-expiryAlertDays" error={fieldErrors.expiryAlertDays} hint="First email this many days before a batch expires, then at 3 days, 1 day and the last day">
          <Input {...text("expiryAlertDays")} inputMode="numeric" />
        </Field>
        <div className="sm:col-span-2">
          <p className="mb-1.5 text-xs font-semibold text-ink-700">Logo</p>
          <ImagePicker value={input.logoUrl} onChange={(logoUrl) => setInput((current) => ({ ...current, logoUrl }))} label="Logo" portal="vendor" />
        </div>
        <Switch
          checked={input.subscriptionsEnabled}
          disabled={!canEdit}
          onChange={(subscriptionsEnabled) => setInput((current) => ({ ...current, subscriptionsEnabled }))}
          label="Offer daily needs subscriptions (milk, curd, bread…)"
        />
      </div>
      {canEdit ? (
        <div className="flex justify-end border-t border-line px-5 py-3">
          <Button pending={pending} onClick={submit}>
            Save details
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

type BranchDraft = Record<"name" | "address" | "city" | "state" | "pincode" | "lat" | "lng" | "phone" | "deliveryRadiusKm" | "deliveryRatePerKm" | "minDeliveryFee" | "freeDeliveryAbove" | "opensAt" | "closesAt", string>;

function branchDraft(branch: Branch | null): BranchDraft {
  return {
    name: branch?.name ?? "",
    address: branch?.address ?? "",
    city: branch?.city ?? "",
    state: branch?.state ?? "",
    pincode: branch?.pincode ?? "",
    lat: branch ? String(branch.lat) : "",
    lng: branch ? String(branch.lng) : "",
    phone: branch?.phone ?? "",
    deliveryRadiusKm: String(branch?.deliveryRadiusKm ?? 5),
    deliveryRatePerKm: paiseToRupees(branch?.deliveryRatePerKm ?? 1000),
    minDeliveryFee: paiseToRupees(branch?.minDeliveryFee ?? 2000),
    freeDeliveryAbove: branch?.freeDeliveryAbove != null ? paiseToRupees(branch.freeDeliveryAbove) : "",
    opensAt: branch?.opensAt ?? "08:00",
    closesAt: branch?.closesAt ?? "21:00",
  };
}

function branchInput(draft: BranchDraft): BranchInput {
  return {
    name: draft.name,
    address: draft.address,
    city: draft.city,
    state: draft.state,
    pincode: draft.pincode,
    lat: Number(draft.lat),
    lng: Number(draft.lng),
    phone: blankToNull(draft.phone),
    deliveryRadiusKm: Number(draft.deliveryRadiusKm) || 0,
    deliveryRatePerKm: rupeesToPaise(draft.deliveryRatePerKm || "0"),
    minDeliveryFee: rupeesToPaise(draft.minDeliveryFee || "0"),
    freeDeliveryAbove: draft.freeDeliveryAbove.trim() ? rupeesToPaise(draft.freeDeliveryAbove) : null,
    opensAt: blankToNull(draft.opensAt),
    closesAt: blankToNull(draft.closesAt),
  };
}

/** Branch location, hours and delivery charges. Also used as-is by the public signup page. */
export function BranchFields({ draft, onChange, errors, prefix = "branch" }: { draft: BranchDraft; onChange: Dispatch<SetStateAction<BranchDraft>>; errors: Record<string, string>; prefix?: string }) {
  const [locating, setLocating] = useState(false);
  const [located, setLocated] = useState<{ ok: boolean; message: string } | null>(null);
  const [place, setPlace] = useState<DetectedPlace | null>(null);
  /** Where the map opened. Kept apart from the draft, so typing a coordinate does not rebuild the map. */
  const [mapStart, setMapStart] = useState<{ lat: number; lng: number; rough: boolean } | null>(null);
  const detected = { city: place?.name, state: place?.state, pincode: place?.pincode };
  const differing = (["city", "state", "pincode"] as const).filter((key) => {
    const value = detected[key];
    return value && draft[key].trim() && draft[key].trim().toLowerCase() !== value.toLowerCase();
  });
  const fillPlace = async (lat: number, lng: number) => {
    const found = await placeAt(lat, lng).catch(() => null);
    if (!found) return;
    setPlace(found);
    onChange((current) => ({
      ...current,
      city: current.city.trim() || found.name || "",
      state: current.state.trim() || found.state || "",
      pincode: current.pincode.trim() || found.pincode || "",
    }));
  };
  const openMap = () => {
    const known = branchPointErrors(draft) === null;
    setMapStart(known ? { lat: Number(draft.lat), lng: Number(draft.lng), rough: false } : { ...MAP_START, rough: true });
  };
  const confirmSpot = ({ lat, lng }: { lat: number; lng: number }) => {
    setMapStart(null);
    setPlace(null);
    onChange((current) => ({ ...current, lat: lat.toFixed(6), lng: lng.toFixed(6) }));
    setLocated({ ok: true, message: "Location set from the map." });
    void fillPlace(lat, lng);
  };
  const locate = async () => {
    setLocating(true);
    setLocated(null);
    setPlace(null);
    try {
      const { lat, lng, accuracy } = await shopPosition();
      onChange((current) => ({ ...current, lat: lat.toFixed(6), lng: lng.toFixed(6) }));
      setLocated({ ok: true, message: `Location filled in, correct to about ${Math.max(1, Math.round(accuracy))} m. Check the pin on the map, and move it if it is not on the shop door.` });
      setMapStart({ lat, lng, rough: false });
      await fillPlace(lat, lng);
    } catch (cause) {
      setLocated({ ok: false, message: cause instanceof Error ? cause.message : "We couldn't find your location." });
    } finally {
      setLocating(false);
    }
  };
  const text = (key: keyof BranchDraft) => ({
    id: `${prefix}-${key}`,
    value: draft[key],
    onChange: (event: { target: { value: string } }) => onChange((current) => ({ ...current, [key]: event.target.value })),
  });
  const error = (key: string) => errors[key] ?? errors[`branch.${key}`];
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Branch name" htmlFor={`${prefix}-name`} error={error("name")} hint="e.g. the area: Rath">
        <Input {...text("name")} />
      </Field>
      <Field label="Branch phone (optional)" htmlFor={`${prefix}-phone`} error={error("phone")}>
        <Input {...text("phone")} inputMode="tel" />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Address" htmlFor={`${prefix}-address`} error={error("address")}>
          <Input {...text("address")} />
        </Field>
      </div>
      <Field label="City" htmlFor={`${prefix}-city`} error={error("city")}>
        <Input {...text("city")} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="State" htmlFor={`${prefix}-state`} error={error("state")}>
          <Input {...text("state")} />
        </Field>
        <Field label="Pincode" htmlFor={`${prefix}-pincode`} error={error("pincode")}>
          <Input {...text("pincode")} inputMode="numeric" />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:col-span-2 sm:grid-cols-3">
        <Field label="Latitude" htmlFor={`${prefix}-lat`} error={error("lat")}>
          <Input {...text("lat")} inputMode="decimal" />
        </Field>
        <Field label="Longitude" htmlFor={`${prefix}-lng`} error={error("lng")}>
          <Input {...text("lng")} inputMode="decimal" />
        </Field>
        <div className="flex items-end">
          <Button
            variant="outline"
            pending={locating}
            className="w-full"
            onClick={locate}
          >
            Use my location
          </Button>
        </div>
        <div className="col-span-full flex flex-wrap items-center gap-3">
          {!mapStart && (
            <Button variant="outline" onClick={openMap}>
              Choose on map
            </Button>
          )}
          <p className="text-xs text-ink-500">Stand at the shop door when you use your location. Delivery distance is measured from this point.</p>
        </div>
        {located && (
          <p role={located.ok ? "status" : "alert"} className={`col-span-full text-sm ${located.ok ? "text-ink-500" : "text-danger"}`}>
            {located.message}
            {differing.length > 0 && ` The map says ${differing.map((key) => `${key} ${detected[key]}`).join(", ")}. Correct the address above if that is right.`}
          </p>
        )}
        {mapStart && (
          <div className="col-span-full">
            <SpotPicker start={mapStart} rough={mapStart.rough} target="the shop door" failedText="The map could not load. Use your location, or type the latitude and longitude." onConfirm={confirmSpot} onCancel={() => setMapStart(null)} />
          </div>
        )}
        {place && (
          <p className="col-span-full text-xs text-ink-500">
            Place names from{" "}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline underline-offset-2">
              © OpenStreetMap contributors
            </a>
          </p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Opens (24h)" htmlFor={`${prefix}-opensAt`} error={error("opensAt")}>
          <Input {...text("opensAt")} type="time" />
        </Field>
        <Field label="Closes (24h)" htmlFor={`${prefix}-closesAt`} error={error("closesAt")}>
          <Input {...text("closesAt")} type="time" />
        </Field>
      </div>
      <Field label="Delivers up to (km)" htmlFor={`${prefix}-deliveryRadiusKm`} error={error("deliveryRadiusKm")}>
        <Input {...text("deliveryRadiusKm")} inputMode="decimal" />
      </Field>
      <Field label="Delivery charge per km (₹)" htmlFor={`${prefix}-deliveryRatePerKm`} error={error("deliveryRatePerKm")}>
        <Input {...text("deliveryRatePerKm")} inputMode="decimal" />
      </Field>
      <Field label="Minimum delivery charge (₹)" htmlFor={`${prefix}-minDeliveryFee`} error={error("minDeliveryFee")}>
        <Input {...text("minDeliveryFee")} inputMode="decimal" />
      </Field>
      <Field label="Free delivery above (₹, optional)" htmlFor={`${prefix}-freeDeliveryAbove`} error={error("freeDeliveryAbove")}>
        <Input {...text("freeDeliveryAbove")} inputMode="decimal" />
      </Field>
    </div>
  );
}

export { branchDraft, branchInput, type BranchDraft };

export function BranchFormButton({ branch }: { branch: Branch | null }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(branchDraft(branch));
  const { pending, fieldErrors, setFieldErrors, run } = useAction();
  const save = () => {
    const pointErrors = branchPointErrors(draft);
    run(async () => (pointErrors ? { ok: false as const, message: BRANCH_POINT_MESSAGE, fieldErrors: pointErrors } : saveBranch(branch?.id ?? null, branchInput(draft))), {
      success: "Branch saved",
      onSuccess: () => setOpen(false),
    });
  };
  return (
    <>
      <Button
        size={branch ? "sm" : "md"}
        variant={branch ? "outline" : "primary"}
        onClick={() => {
          setDraft(branchDraft(branch));
          setFieldErrors({});
          setOpen(true);
        }}
      >
        {branch ? <Pencil size={14} /> : <Plus size={16} />} {branch ? "Edit" : "Add branch"}
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={branch ? `Edit ${branch.name}` : "New branch"}
        wide
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button pending={pending} onClick={save}>
              Save
            </Button>
          </>
        }
      >
        <BranchFields draft={draft} onChange={setDraft} errors={fieldErrors} />
      </Modal>
    </>
  );
}

export function BranchOnlineSwitch({ branch }: { branch: Branch }) {
  const [message, setMessage] = useState(branch.offlineMessage ?? "");
  const { pending, run } = useAction();
  return (
    <div className="flex flex-col gap-2">
      <Switch
        checked={branch.isOnline}
        disabled={pending}
        onChange={(isOnline) => run(() => setBranchOnline(branch.id, isOnline, message), { success: isOnline ? "Branch is taking orders" : "Branch closed for orders" })}
        label={branch.isOnline ? "Taking orders" : "Closed for orders"}
      />
      {branch.isOnline ? (
        <Input aria-label="Message when closed" placeholder="Message shown when you close (optional)" value={message} onChange={(event) => setMessage(event.target.value)} />
      ) : branch.offlineMessage ? (
        <p className="text-xs text-ink-500">Customers see: “{branch.offlineMessage}”</p>
      ) : null}
    </div>
  );
}

export function AddStaffButton() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState({ name: "", email: "", phone: "", password: "" });
  const { pending, fieldErrors, run } = useAction();
  const text = (key: keyof typeof input) => ({
    id: `staff-${key}`,
    value: input[key],
    onChange: (event: { target: { value: string } }) => setInput((current) => ({ ...current, [key]: event.target.value })),
  });
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <UserPlus size={14} /> Add staff
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Add a staff login"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              pending={pending}
              onClick={() =>
                run(() => addStaff(input), {
                  success: "Staff login created",
                  onSuccess: () => {
                    setInput({ name: "", email: "", phone: "", password: "" });
                    setOpen(false);
                  },
                })
              }
            >
              Create login
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          <p className="text-ink-700">Staff can manage orders, stock and deliveries, but not staff or shop settings.</p>
          <Field label="Name" htmlFor="staff-name" error={fieldErrors.name}>
            <Input {...text("name")} />
          </Field>
          <Field label="Email" htmlFor="staff-email" error={fieldErrors.email}>
            <Input {...text("email")} type="email" />
          </Field>
          <Field label="Phone" htmlFor="staff-phone" error={fieldErrors.phone}>
            <Input {...text("phone")} inputMode="tel" />
          </Field>
          <Field label="Password" htmlFor="staff-password" error={fieldErrors.password} hint="At least 8 characters. Share it with them privately.">
            <PasswordInput {...text("password")} autoComplete="new-password" />
          </Field>
        </div>
      </Modal>
    </>
  );
}

/** Bill add-ons that are not stock (carry bag, polythene). A price of 0 prints as FREE. */
export function ExtrasCard({ extras, gstRates, canEdit }: { extras: VendorExtra[]; gstRates: number[]; canEdit: boolean }) {
  const [draft, setDraft] = useState({ name: "", price: "", gstRateBps: gstRates[0] ?? 0 });
  const save = useAction();
  const remove = useAction();
  return (
    <Card title="Bill extras">
      <div className="flex flex-col gap-4 p-5">
        <p className="text-ink-700">Carry bags and other add-ons the counter can put on a bill with one click. Set the price to 0 to show it as FREE.</p>
        {extras.length === 0 ? <p className="text-ink-500">No extras yet.</p> : null}
        <ul className="flex flex-col divide-y divide-line rounded-control border border-line">
          {extras.map((extra) => (
            <li key={extra.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <span>
                <span className="font-semibold">{extra.name}</span>
                <span className="text-ink-700"> · {extra.price === 0 ? "FREE" : `₹${paiseToRupees(extra.price)}`}</span>
                {extra.gstRateBps ? <span className="text-xs text-ink-500"> · GST {extra.gstRateBps / 100}%</span> : null}
              </span>
              {canEdit ? (
                <span className="flex items-center gap-2">
                  <Switch checked={extra.isActive} onChange={(isActive) => save.run(() => saveExtra(extra.id, { isActive }))} label="Shown" />
                  <Button size="sm" variant="ghost" pending={remove.pending} onClick={() => remove.run(() => deleteExtra(extra.id), { success: "Removed" })}>
                    Remove
                  </Button>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
        {canEdit ? (
          <div className="grid items-end gap-3 sm:grid-cols-4">
            <Field label="Name" htmlFor="extra-name" error={save.fieldErrors.name}>
              <Input id="extra-name" value={draft.name} placeholder="Cloth bag" onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
            </Field>
            <Field label="Price (₹)" htmlFor="extra-price" error={save.fieldErrors.price}>
              <Input id="extra-price" inputMode="decimal" value={draft.price} placeholder="0 = free" onChange={(event) => setDraft({ ...draft, price: event.target.value })} />
            </Field>
            <Field label="GST" htmlFor="extra-gst" error={save.fieldErrors.gstRateBps}>
              <Select id="extra-gst" value={draft.gstRateBps} onChange={(event) => setDraft({ ...draft, gstRateBps: Number(event.target.value) })}>
                {gstRates.map((rate) => (
                  <option key={rate} value={rate}>
                    {rate / 100}%
                  </option>
                ))}
              </Select>
            </Field>
            <Button
              pending={save.pending}
              disabled={draft.name.trim().length < 2}
              onClick={() =>
                save.run(() => saveExtra(null, { name: draft.name.trim(), price: rupeesToPaise(draft.price || "0"), gstRateBps: draft.gstRateBps }), {
                  success: "Extra added",
                  onSuccess: () => setDraft({ name: "", price: "", gstRateBps: gstRates[0] ?? 0 }),
                })
              }
            >
              <Plus size={14} /> Add
            </Button>
          </div>
        ) : null}
      </div>
    </Card>
  );
}

/** The owner's PIN: staff enter it with the owner standing by for discounts, refunds and write-offs. */
export function OwnerPinCard({ pinSet }: { pinSet: boolean }) {
  const [pin, setPin] = useState("");
  const [currentPin, setCurrentPin] = useState("");
  const { pending, fieldErrors, run } = useAction();
  const digits = (value: string) => value.replace(/\D/g, "").slice(0, 6);
  return (
    <Card title="Owner PIN">
      <div className="grid items-end gap-4 p-5 sm:grid-cols-3">
        <p className="text-ink-700 sm:col-span-3">
          {pinSet ? "A PIN is set." : "No PIN yet."} Staff need it for a discount over their limit, a lowered price, money refunds, write-offs and stock removal. Five wrong tries lock it for 15 minutes.
        </p>
        {pinSet ? (
          <Field label="Current PIN" htmlFor="pin-current" error={fieldErrors.currentPin}>
            <Input id="pin-current" type="password" inputMode="numeric" autoComplete="off" value={currentPin} onChange={(event) => setCurrentPin(digits(event.target.value))} />
          </Field>
        ) : null}
        <Field label={pinSet ? "New PIN" : "PIN (4 to 6 digits)"} htmlFor="pin-new" error={fieldErrors.pin}>
          <Input id="pin-new" type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(event) => setPin(digits(event.target.value))} />
        </Field>
        <Button pending={pending} disabled={pin.length < 4} onClick={() => run(() => saveOwnerPin(pin, currentPin || undefined), { success: "PIN saved", onSuccess: () => { setPin(""); setCurrentPin(""); } })}>
          {pinSet ? "Change PIN" : "Set PIN"}
        </Button>
      </div>
    </Card>
  );
}

