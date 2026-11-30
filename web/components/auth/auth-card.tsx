import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { Awning } from "@/components/market/decor";

/** The stall counter where shoppers sign in: awning on top, sign as the page title. */
export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-md py-2 sm:py-6">
      <div className="overflow-hidden rounded-[1.5rem] border border-wood-light/60 bg-cream px-3 pt-4 shadow-stall sm:px-5">
        <Awning className="h-10" stripes={8} />
        <div className="px-1 pt-6 pb-6 sm:px-2">
          <Logo className="mx-auto mb-5 h-12 w-auto" />
          <h1 className="text-center font-display text-3xl font-bold text-ink">{title}</h1>
          {subtitle && <p className="mt-1 text-center text-ink-soft">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </div>
      {footer && <div className="mt-4 text-center text-ink-soft">{footer}</div>}
    </div>
  );
}
