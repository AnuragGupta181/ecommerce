import type { InputHTMLAttributes, ReactNode } from "react";

/** Labelled input with its error right under it (never placeholder-only, never errors only at the top). */
export function Field({ label, name, error, hint, ...input }: { label: string; name: string; error?: string; hint?: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  const describedBy = [error ? `${name}-error` : null, hint ? `${name}-hint` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label htmlFor={name} className="block font-semibold text-ink">
        {label}
      </label>
      <input
        id={name}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className="mt-1 min-h-12 w-full rounded-xl border-2 border-line bg-surface px-3 text-ink placeholder:text-muted focus:border-wood aria-invalid:border-danger"
        {...input}
      />
      {hint && !error && (
        <p id={`${name}-hint`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${name}-error`} className="mt-1 text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function FormMessage({ ok, message }: { ok: boolean; message?: string }) {
  if (!message) return null;
  return (
    <p role={ok ? "status" : "alert"} className={`rounded-xl border-2 px-3 py-2 text-sm font-medium ${ok ? "border-leaf bg-surface text-leaf" : "border-danger bg-surface text-danger"}`}>
      {message}
    </p>
  );
}

export function SubmitButton({ pending, children, pendingLabel }: { pending: boolean; children: ReactNode; pendingLabel: string }) {
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className="min-h-12 w-full rounded-xl bg-awning-deep px-4 font-display text-lg font-bold text-awning-ink hover:bg-awning disabled:opacity-70"
    >
      {pending ? pendingLabel : children}
    </button>
  );
}
