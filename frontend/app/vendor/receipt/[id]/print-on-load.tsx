"use client";

import { useEffect } from "react";

/** Opens the print dialog once the receipt has rendered (POS opens this page with ?print=1). */
export function PrintOnLoad({ enabled }: { enabled: boolean }) {
  useEffect(() => {
    if (!enabled) return;
    const timer = setTimeout(() => window.print(), 300);
    return () => clearTimeout(timer);
  }, [enabled]);
  return (
    <button type="button" onClick={() => window.print()} className="no-print mx-auto mt-4 block rounded-control border border-line px-4 py-2 font-semibold">
      Print again
    </button>
  );
}
