"use client";

import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { confirmPickupPayment, handOverPickup, loadPickups, markPickupReady, type PickupRow } from "@/app/vendor/(portal)/pos/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { formatDateTime, formatINR } from "@/lib/format";
import { upiLink } from "@/lib/pos-bag";
import { useAction } from "@/lib/use-action";
import { UpiQr } from "./payment-dialog";

/** Online orders the customer collects here: get them ready, check UPI, hand over with the code. */
export function PickupPanel({ branchId, upiId, shopName }: { branchId: string; upiId: string | null; shopName: string }) {
  const [rows, setRows] = useState<PickupRow[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const reload = useCallback(() => {
    void loadPickups(branchId).then((result) => (result.ok ? setRows(result.data) : toast.error(result.message)));
  }, [branchId]);

  // Opening the tab also runs the pickup reminders and cancellations for this shop.
  useEffect(reload, [reload]);

  return (
    <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
      <div className="flex items-center justify-between">
        <p className="font-semibold">Pickups waiting {rows ? `(${rows.length})` : ""}</p>
        <Button size="sm" variant="ghost" onClick={reload}>
          <RefreshCw size={14} /> Refresh
        </Button>
      </div>
      {rows === null ? (
        <p className="text-ink-500">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="py-6 text-center text-ink-500">No pickup orders right now.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {rows.map((row) => (
            <PickupItem key={row.id} row={row} open={open === row.id} onToggle={() => setOpen(open === row.id ? null : row.id)} onDone={reload} upiId={upiId} shopName={shopName} />
          ))}
        </ul>
      )}
    </section>
  );
}

function PickupItem({ row, open, onToggle, onDone, upiId, shopName }: { row: PickupRow; open: boolean; onToggle: () => void; onDone: () => void; upiId: string | null; shopName: string }) {
  const [code, setCode] = useState("");
  const [reference, setReference] = useState("");
  const [upi, setUpi] = useState(false);
  const act = useAction();
  const paid = row.paymentStatus === "PAID";
  const ready = row.status === "READY_FOR_PICKUP";

  return (
    <li className="flex flex-col gap-3 py-3">
      <button type="button" onClick={onToggle} className="flex flex-wrap items-start justify-between gap-3 text-left">
        <span>
          <span className="font-semibold">{row.orderNumber}</span>
          <span className="text-ink-700"> · {row.customerName ?? "Customer"}</span>
          {row.customerPhone ? <span className="text-xs text-ink-500"> · {row.customerPhone}</span> : null}
          <span className="block text-xs text-ink-500">
            {row.items.map((item) => `${item.quantity} × ${item.productName}`).join(", ")} · ordered {formatDateTime(row.createdAt)}
          </span>
        </span>
        <span className="flex flex-wrap items-center gap-2">
          <Badge tone={ready ? "brand" : "neutral"}>{ready ? "Ready" : "To pack"}</Badge>
          <Badge tone={paid ? "success" : row.paymentClaimedAt ? "warning" : "neutral"}>{paid ? "Paid" : row.paymentClaimedAt ? "Says paid by UPI" : "Pay at counter"}</Badge>
          {row.pickupOverdueAt ? <Badge tone="danger">Not collected, deliver it</Badge> : null}
          <span className="tabular font-bold">{formatINR(row.payable)}</span>
        </span>
      </button>
      {open ? (
        <div className="flex flex-col gap-3 rounded-control bg-canvas p-3">
          <div className="flex flex-wrap gap-2">
            {!ready ? (
              <Button size="sm" pending={act.pending} onClick={() => act.run(() => markPickupReady(row.id), { success: "Customer told it is ready", onSuccess: onDone })}>
                Mark ready
              </Button>
            ) : null}
            {!paid && row.paymentClaimedAt ? (
              <Button size="sm" variant="outline" pending={act.pending} onClick={() => act.run(() => confirmPickupPayment(row.id, row.paymentReference ?? undefined), { success: "Payment confirmed", onSuccess: onDone })}>
                UPI received, confirm {row.paymentReference ? `(${row.paymentReference})` : ""}
              </Button>
            ) : null}
            {row.pickupOverdueAt ? (
              <a href={`/vendor/orders/${row.id}`} className="inline-flex items-center rounded-control border border-line px-3 text-sm font-semibold hover:bg-brand-50">
                Assign a delivery partner
              </a>
            ) : null}
          </div>
          {ready ? (
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <div className="flex flex-col gap-2">
                {!paid ? (
                  <>
                    <p className="font-semibold">Collect {formatINR(row.payable)} before handing over</p>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant={upi ? "outline" : "secondary"} onClick={() => setUpi(false)}>
                        Cash
                      </Button>
                      <Button size="sm" variant={upi ? "secondary" : "outline"} onClick={() => setUpi(true)}>
                        UPI QR
                      </Button>
                    </div>
                  </>
                ) : null}
                <div className="flex flex-wrap items-center gap-2">
                  <Input aria-label="Pickup code" inputMode="numeric" placeholder="4-digit code" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 4))} className="w-36 text-lg tracking-widest" />
                  {!paid ? <Input aria-label="Payment note" placeholder={upi ? "UPI ref (optional)" : "Note (optional)"} value={reference} onChange={(event) => setReference(event.target.value)} className="w-48" /> : null}
                  <Button
                    pending={act.pending}
                    disabled={code.length !== 4}
                    onClick={() => act.run(() => handOverPickup(row.id, code, paid ? undefined : `${upi ? "UPI" : "Cash"}${reference ? ` ${reference}` : ""}`), { success: "Handed over", onSuccess: onDone })}
                  >
                    {paid ? "Hand over" : "Paid, hand over"}
                  </Button>
                </div>
              </div>
              {!paid && upi && upiId ? <UpiQr link={upiLink({ upiId, payee: shopName, amount: row.payable, note: row.orderNumber })} /> : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
