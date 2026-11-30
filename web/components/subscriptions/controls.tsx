"use client";

import { Minus, Plus } from "lucide-react";
import type { ReactNode } from "react";

/** A card on the plan and subscription pages, labelled by its heading for landmarks and tests. */
export function Panel({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section aria-label={title} className="rounded-2xl border-2 border-line bg-surface p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-bold">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

/**
 * The app's chips as real radios or checkboxes, so arrow keys, Space and screen readers work.
 * The input is visually hidden; the label carries the look and the focus ring.
 */
export function Chip({ type, name, checked, onChange, children, label }: { type: "radio" | "checkbox"; name: string; checked: boolean; onChange: () => void; children: ReactNode; label?: string }) {
  return (
    <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full border-2 border-line bg-surface px-4 font-semibold select-none hover:border-wood has-[:checked]:border-awning-deep has-[:checked]:bg-cream has-[:checked]:text-awning-deep has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-awning-deep">
      <input type={type} name={name} checked={checked} onChange={onChange} aria-label={label} className="sr-only" />
      {children}
    </label>
  );
}

export function Choice({ name, checked, onChange, label, description }: { name: string; checked: boolean; onChange: () => void; label: string; description?: string }) {
  return (
    <label className="flex min-h-14 items-center gap-3 rounded-xl border-2 border-line px-3 py-2 has-[:checked]:border-awning-deep has-[:checked]:bg-cream has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-awning-deep">
      <input type="radio" name={name} checked={checked} onChange={onChange} className="size-6 shrink-0 accent-awning-deep" />
      <span>
        <span className="block font-semibold">{label}</span>
        {description && <span className="block text-sm text-ink-soft">{description}</span>}
      </span>
    </label>
  );
}

export function QuantityStepper({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (value: number) => void }) {
  const button = "grid size-11 place-items-center rounded-xl text-wood-dark hover:bg-cream disabled:opacity-40";
  return (
    <div role="group" aria-label={label} className="inline-flex items-center rounded-xl border-2 border-wood-dark bg-surface">
      <button type="button" aria-label="One fewer" disabled={value <= 1} onClick={() => onChange(value - 1)} className={button}>
        <Minus aria-hidden className="size-4" />
      </button>
      <output aria-live="polite" className="min-w-8 text-center font-display text-lg font-bold">
        {value}
      </output>
      <button type="button" aria-label="One more" disabled={value >= max} onClick={() => onChange(value + 1)} className={button}>
        <Plus aria-hidden className="size-4" />
      </button>
    </div>
  );
}

export const buttonPrimary = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-awning-deep px-5 font-display text-lg font-bold text-awning-ink hover:bg-awning disabled:opacity-60";
export const buttonSecondary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-wood-dark px-3 font-semibold text-wood-dark hover:bg-cream disabled:opacity-60";
export const buttonDanger = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-danger px-4 font-semibold text-danger hover:bg-cream disabled:opacity-60";
