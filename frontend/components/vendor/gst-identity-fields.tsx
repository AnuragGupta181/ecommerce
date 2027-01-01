"use client";

import { Field, Input, Select } from "@/components/ui/field";
import { GST_SCHEME_LABEL, type GstScheme } from "@/lib/marketplace-types";

export type GstIdentity = { gstScheme: GstScheme; gstin: string; pan: string; gstEnrolmentNo: string };

const orNull = (value: string) => value.trim().toUpperCase() || null;

/** Sends only the numbers that fit the chosen GST type, so a stale GSTIN never stays on an unregistered shop. */
export const gstIdentityInput = (identity: GstIdentity) => ({
  gstScheme: identity.gstScheme,
  gstin: identity.gstScheme === "UNREGISTERED" ? null : orNull(identity.gstin),
  pan: orNull(identity.pan),
  gstEnrolmentNo: identity.gstScheme === "UNREGISTERED" ? orNull(identity.gstEnrolmentNo) : null,
});

const BILL_HINT: Record<GstScheme, string> = { REGULAR: "Bills are tax invoices with GST shown", COMPOSITION: "Bills are bills of supply, GST not shown", UNREGISTERED: "Plain bills without GST" };

/** GST type and the numbers it needs, shared by the sign-up and shop forms. */
export function GstIdentityFields({ value, onChange, errors, disabled = false }: { value: GstIdentity; onChange: (change: Partial<GstIdentity>) => void; errors: Record<string, string>; disabled?: boolean }) {
  const unregistered = value.gstScheme === "UNREGISTERED";
  return (
    <>
      <Field label="Do you have a GST number?" htmlFor="shop-gstScheme" error={errors.gstScheme} hint={BILL_HINT[value.gstScheme]}>
        <Select id="shop-gstScheme" value={value.gstScheme} disabled={disabled} onChange={(event) => onChange({ gstScheme: event.target.value as GstScheme })}>
          <option value="UNREGISTERED">{GST_SCHEME_LABEL.UNREGISTERED}</option>
          <option value="REGULAR">{GST_SCHEME_LABEL.REGULAR}</option>
          <option value="COMPOSITION">{GST_SCHEME_LABEL.COMPOSITION}</option>
        </Select>
      </Field>
      {unregistered ? (
        <Field label="GST enrolment number" htmlFor="shop-gstEnrolmentNo" error={errors.gstEnrolmentNo} hint="You can add it later, but we cannot approve the shop without it">
          <Input id="shop-gstEnrolmentNo" value={value.gstEnrolmentNo} disabled={disabled} onChange={(event) => onChange({ gstEnrolmentNo: event.target.value })} />
        </Field>
      ) : (
        <Field label="GSTIN" htmlFor="shop-gstin" error={errors.gstin} hint="15 characters, from your GST certificate">
          <Input id="shop-gstin" value={value.gstin} maxLength={15} disabled={disabled} onChange={(event) => onChange({ gstin: event.target.value })} />
        </Field>
      )}
      <Field label="PAN (optional)" htmlFor="shop-pan" error={errors.pan}>
        <Input id="shop-pan" value={value.pan} maxLength={10} disabled={disabled} onChange={(event) => onChange({ pan: event.target.value })} />
      </Field>
      {unregistered ? (
        <p className="text-sm text-ink-700 sm:col-span-2">
          A small shop can sell here without a GSTIN. Get a free enrolment number with your PAN on{" "}
          <a href="https://www.gst.gov.in" target="_blank" rel="noreferrer" className="font-semibold underline">
            gst.gov.in
          </a>
          : look for the enrolment of unregistered suppliers who sell through e-commerce operators. You can then deliver only inside your own state.
        </p>
      ) : null}
    </>
  );
}
