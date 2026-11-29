import type { ReactNode } from "react";
import { formatINR } from "@/lib/format";

/**
 * Total and the main action. On phones and tablets it stays on screen above the bottom tabs, like
 * the app's pay bar (a spacer keeps it from covering the page's end); on desktop it closes the
 * order sidebar.
 */
export function PayBar({ payable, savings, children }: { payable: number; savings: number; children: ReactNode }) {
  return (
    <>
      <div aria-hidden className="h-20 lg:hidden" />
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t-4 border-awning bg-surface px-4 py-3 sm:px-6 lg:static lg:rounded-2xl lg:border-2 lg:border-line lg:px-4">
      <div className="mx-auto flex max-w-7xl items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-display text-2xl leading-none font-bold">{formatINR(payable)}</p>
          {savings > 0 && <p className="mt-1 text-sm font-semibold text-leaf">You save {formatINR(savings)}</p>}
        </div>
        <div className="shrink-0">{children}</div>
      </div>
      </div>
    </>
  );
}

export const payButtonClass =
  "inline-grid min-h-12 place-items-center rounded-xl bg-awning-deep px-5 font-display text-lg font-bold text-awning-ink hover:bg-awning disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50";
