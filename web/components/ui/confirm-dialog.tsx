"use client";

import { useEffect, useRef } from "react";

/**
 * Accessible confirm on the native <dialog>: focus is trapped and Escape cancels for free.
 * Never `window.confirm`: it blocks the page and can't be styled or tested.
 */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = "Cancel",
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="confirm-title"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl border-[0.1875rem] border-wood-dark bg-surface p-0 text-ink shadow-stall backdrop:bg-ink/50"
    >
      <div className="p-5 sm:p-6">
        <h2 id="confirm-title" className="font-display text-xl font-bold">
          {title}
        </h2>
        <p className="mt-2 text-ink-soft">{message}</p>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onCancel} className="min-h-11 rounded-xl border-2 border-wood-dark px-4 font-semibold text-wood-dark hover:bg-cream">
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            aria-busy={busy}
            className={`min-h-11 rounded-xl px-4 font-semibold text-awning-ink disabled:opacity-60 ${destructive ? "bg-danger hover:bg-awning-deep" : "bg-awning-deep hover:bg-awning"}`}
          >
            {busy ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
