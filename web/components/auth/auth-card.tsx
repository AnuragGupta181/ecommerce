import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";

/** Where shoppers sign in: one clean white card on the page colour, logo on top. */
export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-md py-2 sm:py-6">
      <div className="rounded-xl border border-line bg-surface px-4 py-6 sm:px-6">
        <Logo className="mx-auto mb-4 h-10 w-auto" />
        <h1 className="text-center font-display text-xl font-bold text-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-center text-sm text-ink-soft">{subtitle}</p>}
        <div className="mt-5">{children}</div>
      </div>
      {footer && <div className="mt-4 text-center text-sm text-ink-soft">{footer}</div>}
    </div>
  );
}
