"use client";

import { Field, Input, Select } from "@/components/ui/field";

/** GST rate (from the admin's list) and HSN code, shared by the product and category forms. `null` = not chosen. */
export function GstFields({
  rates,
  rateBps,
  hsnCode,
  onChange,
  errors,
  emptyLabel = "Choose a GST rate",
  rateHint = "Prices include GST",
  required = false,
}: {
  rates: number[];
  rateBps: number | null;
  hsnCode: string;
  onChange: (change: { rateBps?: number | null; hsnCode?: string }) => void;
  errors: Record<string, string>;
  emptyLabel?: string;
  rateHint?: string;
  required?: boolean;
}) {
  return (
    <>
      <Field label="GST rate" htmlFor="product-gst" error={errors.gstRateBps} hint={rateHint}>
        <Select id="product-gst" value={rateBps ?? ""} required={required} onChange={(event) => onChange({ rateBps: event.target.value === "" ? null : Number(event.target.value) })}>
          <option value="">{emptyLabel}</option>
          {rates.map((rate) => (
            <option key={rate} value={rate}>
              {rate / 100}%
            </option>
          ))}
        </Select>
      </Field>
      <Field label="HSN code (optional)" htmlFor="product-hsn" error={errors.hsnCode} hint="Printed on GST bills">
        <Input id="product-hsn" inputMode="numeric" value={hsnCode} onChange={(event) => onChange({ hsnCode: event.target.value.replace(/\D/g, "").slice(0, 8) })} />
      </Field>
    </>
  );
}
