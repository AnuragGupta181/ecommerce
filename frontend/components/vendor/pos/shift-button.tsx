"use client";

import { Clock } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { closeShift, loadShift, openShift } from "@/app/vendor/(portal)/pos/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { formatDateTime, formatINR, rupeesToPaise } from "@/lib/format";
import type { CounterShift } from "@/lib/marketplace-types";
import { useAction } from "@/lib/use-action";

/** Open a shift with the cash in the drawer; close it by counting, and see the difference (Z-report). */
export function ShiftButton({ branchId, series, online }: { branchId: string; series: string | undefined; online: boolean }) {
  const [shift, setShift] = useState<CounterShift | null>(null);
  const [open, setOpen] = useState(false);
  const [cash, setCash] = useState("");
  const [note, setNote] = useState("");
  const [closed, setClosed] = useState<CounterShift | null>(null);
  const act = useAction();

  const reload = useCallback(() => {
    if (!online || !branchId) return;
    loadShift(branchId, series)
      .then((result) => result.ok && setShift(result.data))
      .catch(() => undefined);
  }, [branchId, series, online]);
  useEffect(reload, [reload]);

  const live = shift?.live;
  const counted = rupeesToPaise(cash || "0");

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        disabled={!online}
        onClick={() => {
          setCash("");
          setNote("");
          setClosed(null);
          reload();
          setOpen(true);
        }}
      >
        <Clock size={14} /> {shift ? `Shift since ${new Date(shift.openedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}` : "Open shift"}
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title={closed ? "Shift closed" : shift ? "Close shift (Z-report)" : "Open shift"}>
        {closed ? (
          <ZReport shift={closed} />
        ) : shift ? (
          <div className="flex flex-col gap-4">
            {live ? (
              <dl className="tabular grid grid-cols-2 gap-1 text-sm">
                <dt>Opened</dt>
                <dd className="text-right">{formatDateTime(shift.openedAt)}</dd>
                <dt>Opening cash</dt>
                <dd className="text-right">{formatINR(shift.openingCash)}</dd>
                <dt>Cash taken</dt>
                <dd className="text-right">{formatINR(live.cash)}</dd>
                <dt>Cash refunded</dt>
                <dd className="text-right">- {formatINR(live.refundsCash)}</dd>
                <dt>UPI</dt>
                <dd className="text-right">{formatINR(live.upi)}</dd>
                <dt>Coins</dt>
                <dd className="text-right">{formatINR(live.coins)}</dd>
                <dt>Bills · returns · pickups</dt>
                <dd className="text-right">
                  {live.bills} · {live.returns} · {live.pickups}
                </dd>
                <dt className="font-bold">Cash that should be in the drawer</dt>
                <dd className="text-right text-base font-bold">{formatINR(live.expectedCash)}</dd>
              </dl>
            ) : null}
            <Field label="Cash counted in the drawer (₹)" htmlFor="shift-counted" hint={cash && live ? `Difference ${formatINR(counted - live.expectedCash)}` : undefined}>
              <Input id="shift-counted" inputMode="decimal" autoFocus value={cash} onChange={(event) => setCash(event.target.value)} />
            </Field>
            <Field label="Note (optional)" htmlFor="shift-note">
              <Input id="shift-note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Why it differs" />
            </Field>
            <div className="flex justify-end">
              <Button pending={act.pending} disabled={!cash.trim()} onClick={() => act.run(() => closeShift(shift.id, { countedCash: counted, note: note.trim() || undefined }), { success: "Shift closed", onSuccess: (done) => { setClosed(done); setShift(null); } })}>
                Close shift
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <Field label="Cash in the drawer now (₹)" htmlFor="shift-opening">
              <Input id="shift-opening" inputMode="decimal" autoFocus value={cash} onChange={(event) => setCash(event.target.value)} />
            </Field>
            <div className="flex justify-end">
              <Button pending={act.pending} onClick={() => act.run(() => openShift({ branchId, series, openingCash: rupeesToPaise(cash || "0") }), { success: "Shift opened", onSuccess: (opened) => { setShift({ ...opened, live: null }); setOpen(false); } })}>
                Open shift
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

function ZReport({ shift }: { shift: CounterShift }) {
  const expected = shift.expected;
  return (
    <div className="flex flex-col gap-3">
      <article id="z-report" className="tabular mx-auto w-[72mm] font-mono text-[11px]">
        <style>{`@media print { body * { visibility: hidden; } #z-report, #z-report * { visibility: visible; } #z-report { position: absolute; left: 0; top: 0; } @page { size: 80mm auto; margin: 4mm; } }`}</style>
        <p className="text-center font-bold">Z-REPORT {shift.series ? `· ${shift.series}` : ""}</p>
        <p>
          {formatDateTime(shift.openedAt)} to {shift.closedAt ? formatDateTime(shift.closedAt) : ""}
        </p>
        {expected ? (
          <dl className="mt-1 grid grid-cols-2 border-t border-dashed border-ink-500 pt-1">
            <dt>Opening cash</dt>
            <dd className="text-right">{formatINR(shift.openingCash)}</dd>
            <dt>Cash</dt>
            <dd className="text-right">{formatINR(expected.cash)}</dd>
            <dt>Cash refunds</dt>
            <dd className="text-right">-{formatINR(expected.refundsCash)}</dd>
            <dt>UPI</dt>
            <dd className="text-right">{formatINR(expected.upi)}</dd>
            <dt>Coins</dt>
            <dd className="text-right">{formatINR(expected.coins)}</dd>
            <dt>Bills / returns</dt>
            <dd className="text-right">
              {expected.bills} / {expected.returns}
            </dd>
            <dt className="font-bold">Expected cash</dt>
            <dd className="text-right font-bold">{formatINR(shift.expectedCash ?? 0)}</dd>
            <dt>Counted</dt>
            <dd className="text-right">{formatINR(shift.countedCash ?? 0)}</dd>
            <dt className="font-bold">Difference</dt>
            <dd className="text-right font-bold">{formatINR(shift.difference ?? 0)}</dd>
          </dl>
        ) : null}
        {shift.note ? <p className="mt-1">Note: {shift.note}</p> : null}
      </article>
      <div className="flex justify-end">
        <Button onClick={() => window.print()}>Print Z-report</Button>
      </div>
    </div>
  );
}
