"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Thumb } from "@/components/ui/thumb";
import { useOwnerPin } from "@/components/vendor/owner-pin";
import { formatDate, formatINR } from "@/lib/format";
import { REFUND_MODE_LABEL, RETURN_POLICY_LABEL, type AcceptReturnInput, type RefundQuote, type ReturnDetail, type ReturnLine, type ReturnRefundMode } from "@/lib/returns";
import { useAction } from "@/lib/use-action";

type Result<T> = { ok: true; data: T } | { ok: false; message: string; code?: string; fieldErrors?: Record<string, string> };
export type ReturnActionSet = {
  quote: (id: string, items: ReturnLine[]) => Promise<Result<RefundQuote>>;
  accept: (id: string, input: AcceptReturnInput) => Promise<Result<unknown>>;
  reject: (id: string, reason: string) => Promise<Result<unknown>>;
};

/** The goods, and for an open return the decision after checking them: a new item, money back, or refuse. */
export function ReturnDecision({ row, actions }: { row: ReturnDetail; actions: ReturnActionSet }) {
  const [quantities, setQuantities] = useState<Record<string, number>>(Object.fromEntries(row.items.map((item) => [item.orderItemId, item.quantity])));
  const [refund, setRefund] = useState(row.refund);
  const [mode, setMode] = useState<ReturnRefundMode>("CASH");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [refusing, setRefusing] = useState(false);
  const [reason, setReason] = useState("");
  const quote = useAction();
  const refusal = useAction();
  const pin = useOwnerPin();
  const open = row.status === "OPEN";
  const items = Object.entries(quantities).flatMap(([orderItemId, quantity]) => (quantity > 0 ? [{ orderItemId, quantity }] : []));
  const exchangeOnly = row.reason === "CHANGED_MIND" && row.canReplace && row.items.some((item) => item.returnPolicy === "REPLACE");
  const paysMoney = (refund?.refundAmount ?? 0) > 0;

  function change(orderItemId: string, quantity: number) {
    const next = { ...quantities, [orderItemId]: quantity };
    const lines = Object.entries(next).flatMap(([id, count]) => (count > 0 ? [{ orderItemId: id, quantity: count }] : []));
    setQuantities(next);
    setRefund(null);
    if (lines.length > 0) quote.run(() => actions.quote(row.id, lines), { onSuccess: setRefund });
  }

  async function accept(input: Omit<AcceptReturnInput, "items">, success: string) {
    setBusy(true);
    await pin.run((ownerPin) => actions.accept(row.id, { ...input, items, ownerPin }), () => toast.success(success));
    setBusy(false);
  }

  return (
    <>
      <Card title="Items">
        <ul className="flex flex-col">
          {row.items.map((item) => (
            <li key={item.id} className="flex items-center gap-3 border-b border-line px-5 py-3 last:border-b-0">
              <Thumb src={item.imageUrl} alt={item.productName} />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-1 font-semibold">{item.productName}</span>
                <span className="block text-xs text-ink-500">
                  {item.variantLabel} · {formatINR(item.price)}
                  {item.returnPolicy ? ` · ${RETURN_POLICY_LABEL[item.returnPolicy]}` : ""}
                </span>
                {item.expiryDates.some(Boolean) ? <span className="block text-xs text-ink-500">Expiry of the packets sold: {item.expiryDates.map((date) => (date ? formatDate(date) : "not recorded")).join(", ")}</span> : null}
              </span>
              {open && item.quantity > 1 ? (
                <Select aria-label={`How many of ${item.productName} the customer brought`} className="max-w-20" value={quantities[item.orderItemId]} onChange={(event) => change(item.orderItemId, Number(event.target.value))}>
                  {Array.from({ length: item.quantity + 1 }, (_, count) => (
                    <option key={count} value={count}>
                      {count}
                    </option>
                  ))}
                </Select>
              ) : (
                <span className="tabular font-semibold">{item.quantity}</span>
              )}
            </li>
          ))}
        </ul>
      </Card>

      {open ? (
        <Card title="After checking the goods">
          <div className="flex flex-col gap-6 p-5">
            <section className="flex flex-col items-start gap-2">
              <h3 className="font-semibold">Give a new item</h3>
              <p className="text-ink-700">{row.canReplace ? "Hand over a new one from your stock. No money changes hands." : "No new item is in stock. Give the money back instead."}</p>
              <Button pending={busy} disabled={!row.canReplace || items.length === 0} onClick={() => void accept({ outcome: "REPLACE" }, "Done. The new item left your stock.")}>
                New item given
              </Button>
            </section>

            <section className="flex flex-col gap-3 border-t border-line pt-5">
              <h3 className="font-semibold">Give the money back</h3>
              {exchangeOnly ? (
                <p className="text-ink-700">This item can only be exchanged while a new one is in stock.</p>
              ) : (
                <>
                  {refund ? (
                    <p aria-live="polite">
                      <span className="text-lg font-bold">{formatINR(refund.refundAmount)}</span>
                      <span className="block text-xs text-ink-500">
                        What the customer paid for these items
                        {refund.deliveryFee > 0 ? `, with the delivery fee of ${formatINR(refund.deliveryFee)}` : ""}
                        {refund.membershipBack > 0 ? `. ${formatINR(refund.membershipBack)} goes back to the membership by itself` : ""}
                        {refund.coinsBack > 0 ? `. ${refund.coinsBack} coins go back by themselves` : ""}.
                      </span>
                    </p>
                  ) : null}
                  {paysMoney ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Pay by" htmlFor="refund-mode">
                        <Select id="refund-mode" value={mode} onChange={(event) => setMode(event.target.value as ReturnRefundMode)}>
                          {(Object.keys(REFUND_MODE_LABEL) as ReturnRefundMode[]).map((value) => (
                            <option key={value} value={value}>
                              {REFUND_MODE_LABEL[value]}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      {mode === "ONLINE" ? (
                        <Field label="UPI reference" htmlFor="refund-ref" hint="Send the money from the shop's UPI first, then enter its reference">
                          <Input id="refund-ref" value={reference} autoComplete="off" onChange={(event) => setReference(event.target.value)} />
                        </Field>
                      ) : null}
                    </div>
                  ) : null}
                  <Button
                    className="self-start"
                    pending={busy || quote.pending}
                    disabled={!refund || items.length === 0 || (paysMoney && mode === "ONLINE" && reference.trim().length < 4)}
                    onClick={() => void accept({ outcome: "REFUND", ...(paysMoney ? { refundMode: mode, ...(mode === "ONLINE" ? { reference: reference.trim() } : {}) } : {}) }, "Refund saved")}
                  >
                    {paysMoney && refund ? `${formatINR(refund.refundAmount)} given back` : "Accept the return"}
                  </Button>
                </>
              )}
            </section>

            <section className="flex flex-col items-start gap-2 border-t border-line pt-5">
              <h3 className="font-semibold">Refuse the return</h3>
              <p className="text-ink-700">The customer keeps the item and nobody pays. They cannot ask for it again.</p>
              <Button variant="danger" onClick={() => setRefusing(true)}>
                Refuse
              </Button>
            </section>
          </div>
        </Card>
      ) : null}

      <Modal
        open={refusing}
        onClose={() => setRefusing(false)}
        title="Refuse this return?"
        footer={
          <>
            <Button variant="outline" onClick={() => setRefusing(false)}>
              Cancel
            </Button>
            <Button variant="secondary" pending={refusal.pending} disabled={reason.trim().length < 5} onClick={() => refusal.run(() => actions.reject(row.id, reason.trim()), { success: "Return refused", onSuccess: () => setRefusing(false) })}>
              Refuse for good
            </Button>
          </>
        }
      >
        <Field label="Reason (shown to the customer)" htmlFor="reject-reason" error={refusal.fieldErrors.reason} hint="This is final and cannot be undone">
          <Input id="reject-reason" value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} />
        </Field>
      </Modal>
      {pin.dialog}
    </>
  );
}
