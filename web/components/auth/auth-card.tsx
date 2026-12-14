import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { Doodle, type DoodleName } from "@/components/decor/doodle";
import { Awning } from "@/components/market/decor";

/**
 * Where shoppers sign in. The site header is hidden on these pages, so the scalloped awning and
 * the GroLo sign hang above one clean white card instead.
 */
export function AuthCard({ title, subtitle, children, footer, doodle }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode; doodle?: DoodleName }) {
  return (
    <div className="mx-auto w-full max-w-md pb-2 sm:pb-6">
      <Awning stripes={10} className="mx-4 h-12 sm:mx-0" />
      <div className="relative mx-auto mt-5 w-max max-w-full origin-top pt-3 motion-safe:animate-swing">
        <span aria-hidden className="absolute top-0 left-6 h-3 w-0.5 bg-wood-dark" />
        <span aria-hidden className="absolute top-0 right-6 h-3 w-0.5 bg-wood-dark" />
        <div className="rounded-xl border-[0.1875rem] border-wood-dark bg-sign px-5 py-2 shadow-crate">
          <Logo tone="sign" title="GroLo India" className="h-11 w-auto" />
        </div>
      </div>
      {doodle && <Doodle name={doodle} eager className="mt-4 max-w-64 sm:max-w-72" />}
      <div className={`${doodle ? "mt-2" : "mt-5"} rounded-xl border border-line bg-surface px-4 py-6 sm:px-6`}>
        <h1 className="text-center font-display text-xl font-bold text-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-center text-sm text-ink-soft">{subtitle}</p>}
        <div className="mt-5">{children}</div>
      </div>
      {footer && <div className="mt-4 text-center text-sm text-ink-soft">{footer}</div>}
    </div>
  );
}
