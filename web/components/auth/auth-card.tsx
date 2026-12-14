import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { Doodle, type DoodleName } from "@/components/decor/doodle";
import { Awning } from "@/components/market/decor";

/**
 * Where shoppers sign in. The site header is hidden on these pages, so the scalloped awning and
 * the GroLo sign hang above one clean white card instead. On large screens the page splits in two:
 * the doodle as a hero on the left, the form on the right, so nothing below the fold needs a scroll.
 * On small screens the doodle is dropped (it pushed the form down) unless `doodleOnMobile` keeps it,
 * which only the one-field forgot-password form has room for.
 */
export function AuthCard({
  title,
  subtitle,
  children,
  footer,
  doodle,
  doodleOnMobile = false,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  doodle?: DoodleName;
  doodleOnMobile?: boolean;
}) {
  // On the split layout the awning and sign top the hero panel, leaving the form column only the
  // form, so it fits a 768 px tall laptop screen without a scroll.
  const sign = (
    <>
      <Awning stripes={10} className="mx-4 h-12 sm:mx-0" />
      <div className="relative mx-auto mt-5 w-max max-w-full origin-top pt-3 motion-safe:animate-swing">
        <span aria-hidden className="absolute top-0 left-6 h-3 w-0.5 bg-wood-dark" />
        <span aria-hidden className="absolute top-0 right-6 h-3 w-0.5 bg-wood-dark" />
        <div className="rounded-xl border-[0.1875rem] border-wood-dark bg-sign px-5 py-2 shadow-crate">
          <Logo tone="sign" title="GroLo India" className="h-11 w-auto" />
        </div>
      </div>
    </>
  );
  return (
    <div data-auth-page className={`mx-auto w-full lg:my-auto ${doodle ? "max-w-md lg:grid lg:max-w-5xl lg:grid-cols-2 lg:items-center lg:gap-10" : "max-w-md"}`}>
      {doodle && (
        <div className="hidden flex-col overflow-hidden rounded-2xl border border-line bg-surface lg:flex">
          {sign}
          <Doodle name={doodle} eager className="max-w-md px-8 pb-3" />
        </div>
      )}
      <div className="w-full pb-2 sm:pb-6 lg:pb-0">
        <div className={doodle ? "lg:hidden" : undefined}>{sign}</div>
        {doodle && doodleOnMobile && <Doodle name={doodle} eager className="mt-3 max-w-56 lg:hidden" />}
        <div className={`${doodle && doodleOnMobile ? "mt-2" : "mt-5"} rounded-xl border border-line bg-surface px-4 py-6 sm:px-6 ${doodle ? "lg:mt-0" : ""}`}>
          <h1 className="text-center font-display text-xl font-bold text-ink">{title}</h1>
          {subtitle && <p className="mt-1 text-center text-sm text-ink-soft">{subtitle}</p>}
          <div className="mt-5">{children}</div>
        </div>
        {footer && <div className="mt-4 text-center text-sm text-ink-soft">{footer}</div>}
      </div>
    </div>
  );
}
