"use client";

import { useState } from "react";
import { createCreditNote } from "@/app/vendor/(portal)/counter/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { formatINR, formatQuantity } from "@/lib/format";
import type { RefundMode, ReturnableBill } from "@/lib/marketplace-types";
import { toast } from "sonner";
import { useOwnerPin } from "@/components/vendor/owner-pin";
import { useAction } from "@/lib/use-action";

const modes: { value: RefundMode; label: string }[] = [
  { value: "CASH", label: "Cash back" },
  { value: "UPI", label: "UPI back" },
  { value: "EXCHANGE", label: "Exchange (credit for a new bill)" },
  { value: "COINS", label: "GroLo coins" },
];

/** Pick what comes back on a counter bill; stock returns to its batches and a credit note prints. */
export function ReturnForm({ bill, hasAccount }: { bill: ReturnableBill; hasAccount: boolean }) {
  const [qty, setQty] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const [mode, setMode] = useState<RefundMode>("CASH");
  const save = useAction();
  const owner = useOwnerPin();
  const lines = bill.lines
    .map((line) => ({ saleItemId: line.saleItemId, quantity: Math.min(Number(qty[line.saleItemId]) || 0, line.returnable) }))
    .filter((line) => line.quantity > 0);
  const open = bill.lines.filter((line) => line.returnable > 0);
  if (open.length === 0) return <p className="text-ink-500">Everything on this bill has been returned.</p>;

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col divide-y divide-line rounded-control border border-line">
        {open.map((line) => (
          <li key={line.saleItemId} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
            <span>
              <span className="font-semibold">{line.productName}</span> <span className="text-xs text-ink-500">{line.variantLabel}</span>
              <span className="block text-xs text-ink-500">
                Sold {formatQuantity(line.quantity, line.unit)} for {formatINR(line.lineTotal)}
                {line.returned ? ` · ${formatQuantity(line.returned, line.unit)} already back` : ""}
              </span>
            </span>
            <label className="flex items-center gap-2 text-xs text-ink-700">
              Return
              <Input
                aria-label={`Return ${line.productName}`}
                inputMode="numeric"
                className="h-9 w-24"
                placeholder={line.unit === "WEIGHT" ? "grams" : "qty"}
                value={qty[line.saleItemId] ?? ""}
                onChange={(event) => setQty({ ...qty, [line.saleItemId]: event.target.value.replace(/\D/g, "") })}
              />
              of {formatQuantity(line.returnable, line.unit)}
            </label>
          </li>
        ))}
      </ul>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Reason" htmlFor="return-reason" error={save.fieldErrors.reason}>
          <Input id="return-reason" value={reason} placeholder="Damaged, wrong item, changed mind" onChange={(event) => setReason(event.target.value)} />
        </Field>
        <Field label="Refund" htmlFor="return-mode">
          <Select id="return-mode" value={mode} onChange={(event) => setMode(event.target.value as RefundMode)}>
            {modes
              .filter((option) => option.value !== "COINS" || hasAccount)
              .map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
          </Select>
        </Field>
      </div>
      {owner.dialog}
      <div className="flex justify-end">
        <Button
          variant="danger"
          pending={save.pending}
          disabled={lines.length === 0 || reason.trim().length < 3}
          onClick={() =>
            void owner.run(
              (ownerPin) => createCreditNote({ saleId: bill.sale.id, reason: reason.trim(), refundMode: mode, ownerPin, lines }),
              (credit) => {
                toast.success("Credit note made");
                setQty({});
                setReason("");
                window.open(`/vendor/receipt/credit/${credit.id}?print=1`, "_blank", "noopener,width=420,height=720");
              },
            )
          }
        >
          Take back {lines.length ? `${lines.length} line${lines.length === 1 ? "" : "s"}` : ""}
        </Button>
      </div>
    </div>
  );
}
