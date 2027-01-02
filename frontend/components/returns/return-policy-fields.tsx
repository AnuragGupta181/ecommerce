"use client";

import { Field, Input, Select } from "@/components/ui/field";
import { RETURN_POLICIES, RETURN_POLICY_LABEL, type ReturnPolicy } from "@/lib/returns";

/** Return policy and time limit; null = taken from the level above. Shared by categories, products and a shop's own rules. */
export function ReturnPolicyFields({
  policy,
  hours,
  onChange,
  errors,
  emptyLabel,
  hoursHint,
}: {
  policy: ReturnPolicy | null;
  hours: number | null;
  onChange: (change: { returnPolicy?: ReturnPolicy | null; returnHours?: number | null }) => void;
  errors: Record<string, string>;
  emptyLabel: string;
  hoursHint?: string;
}) {
  return (
    <>
      <Field label="Returns" htmlFor="return-policy" error={errors.returnPolicy ?? errors.policy} hint="Damaged, expired or wrong items can always be returned. Applies to new orders">
        <Select id="return-policy" value={policy ?? ""} onChange={(event) => onChange({ returnPolicy: (event.target.value || null) as ReturnPolicy | null })}>
          <option value="">{emptyLabel}</option>
          {RETURN_POLICIES.map((value) => (
            <option key={value} value={value}>
              {RETURN_POLICY_LABEL[value]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Time to ask (hours after delivery)" htmlFor="return-hours" error={errors.returnHours ?? errors.hours} hint={hoursHint ?? `Empty: ${emptyLabel.toLowerCase()}`}>
        <Input id="return-hours" inputMode="numeric" value={hours ?? ""} onChange={(event) => onChange({ returnHours: Number(event.target.value.replace(/\D/g, "").slice(0, 3)) || null })} />
      </Field>
    </>
  );
}
