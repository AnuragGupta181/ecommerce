"use client";

import { Field, Input, Select } from "@/components/ui/field";

/** GST rate (from the admin's list) and HSN code, shared by the admin and vendor product forms. */
export function GstFields({
  rates,
  rateBps,
  hsnCode,
  onChange,
  errors,
}: {
  rates: number[];
  rateBps: number;
  hsnCode: string;
  onChange: (change: { rateBps?: number; hsnCode?: string }) => void;
  errors: Record<string, string>;
}) {
  return (
    <>
      <Field label="GST rate" htmlFor="product-gst" error={errors.gstRateBps} hint="Prices include GST">
        <Select id="product-gst" value={rateBps} onChange={(event) => onChange({ rateBps: Number(event.target.value) })}>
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
