"use client";

import { useCallback, useEffect, useState } from "react";
import { loadMismatches, resolveMismatch, type StockMismatchRow } from "@/app/vendor/(portal)/pos/actions";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatQuantity } from "@/lib/format";
import { useAction } from "@/lib/use-action";

/** Offline bills that sold past the stock on hand: receive the missing stock or recount, then mark done. */
export function MismatchCard() {
  const [rows, setRows] = useState<StockMismatchRow[]>([]);
  const act = useAction();
  const reload = useCallback(() => {
    loadMismatches()
      .then((result) => result.ok && setRows(result.data))
      .catch(() => undefined);
  }, []);
  useEffect(reload, [reload]);
  if (rows.length === 0) return null;
  return (
    <section className="flex flex-col gap-2 rounded-card border border-warning bg-warning-soft p-4">
      <p className="font-semibold">Offline bills sold more than the stock on hand</p>
      <ul className="flex flex-col divide-y divide-line">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>
              <span className="font-semibold">{row.product}</span>: {formatQuantity(row.quantity, row.unit)} over
              <span className="block text-xs text-ink-700">
                {row.bill ? `${row.bill.number} · ${formatDateTime(row.bill.createdAt)}` : ""} · now {formatQuantity(row.stockNow, row.unit)} in stock
              </span>
            </span>
            <Button size="sm" variant="outline" pending={act.pending} onClick={() => act.run(() => resolveMismatch(row.id, "Reconciled at the counter"), { success: "Marked done", onSuccess: reload })}>
              Stock fixed
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
