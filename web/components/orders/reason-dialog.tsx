"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { chosenReason } from "@/lib/orders";

/** Pick a reason for cancel or return; "Other" asks for the shopper's own words. */
export function ReasonDialog({
  open,
  title,
  reasons,
  confirmLabel,
  busy,
  error,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  reasons: string[];
  confirmLabel: string;
  busy: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [choice, setChoice] = useState<string>();
  const [other, setOther] = useState("");
  const reason = chosenReason(choice, other);

  return (
    <Modal open={open} onClose={onClose} title={title}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (reason) onConfirm(reason);
        }}
        className="space-y-3"
      >
        <fieldset className="space-y-2">
          <legend className="sr-only">{title}</legend>
          {[...reasons, "Other"].map((option) => (
            <label key={option} className="flex min-h-11 items-center gap-3 rounded-xl border-2 border-line px-3 has-[:checked]:border-awning-deep has-[:checked]:bg-cream">
              <input type="radio" name="reason" value={option} checked={choice === option} onChange={() => setChoice(option)} className="size-6 accent-awning-deep" />
              {option}
            </label>
          ))}
        </fieldset>
        {choice === "Other" && (
          <div>
            <label htmlFor="reason-other" className="font-semibold">
              Tell us more
            </label>
            <textarea id="reason-other" value={other} onChange={(e) => setOther(e.target.value)} maxLength={300} rows={3} className="mt-1 w-full rounded-xl border-2 border-line bg-page px-3 py-2 focus:border-wood" />
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {error}
          </p>
        )}
        <button type="submit" disabled={!reason || busy} aria-busy={busy} className="min-h-12 w-full rounded-xl bg-danger px-4 font-semibold text-awning-ink hover:bg-awning-deep disabled:opacity-50">
          {busy ? "Working…" : confirmLabel}
        </button>
      </form>
    </Modal>
  );
}
