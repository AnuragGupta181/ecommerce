"use client";

import { useEffect } from "react";
import type { CounterBill } from "@/lib/marketplace-types";
import { ReceiptView } from "./receipt-view";

/** Prints a bill made offline, from the browser alone; everything else on the page is hidden for print. */
export function OfflinePrint({ bill, onDone }: { bill: CounterBill; onDone: () => void }) {
  useEffect(() => {
    const timer = setTimeout(() => {
      window.print();
      onDone();
    }, 200);
    return () => clearTimeout(timer);
  }, [bill, onDone]);
  return (
    <div id="pos-print" aria-hidden className="fixed top-0 left-[-10000px] bg-surface print:static print:left-0">
      <style>{`@media print { body * { visibility: hidden; } #pos-print, #pos-print * { visibility: visible; } #pos-print { position: absolute; left: 0; top: 0; } }`}</style>
      <ReceiptView bill={bill} />
      <p className="text-center font-mono text-[10px]">Billed offline · synced when online</p>
    </div>
  );
}
