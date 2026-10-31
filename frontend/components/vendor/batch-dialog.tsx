"use client";

import { Layers } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { loadBatches, loadBatchOrders, receiveBatch, recallBatch, setBatchHold, setBatchPrice, writeOffBatch } from "@/app/vendor/(portal)/stock/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Switch } from "@/components/ui/switch";
import { expiryBadge } from "@/lib/batch-dates";
import { formatDate, formatDateTime, formatINR, paiseToRupees, rupeesToPaise, titleCase } from "@/lib/format";
import type { BatchOrder, BatchReceiveInput, Listing, StockBatch } from "@/lib/marketplace-types";
import { batchStatus } from "@/lib/status-tones";
import { toast } from "sonner";
import { useOwnerPin } from "@/components/vendor/owner-pin";
import { useAction } from "@/lib/use-action";

/** Rupees typed as text become paise; an empty box means "not set". */
const paiseOrUndefined = (text: string) => (text.trim() ? rupeesToPaise(text) : undefined);
const textOrUndefined = (text: string) => text.trim() || undefined;

type Panel =
  | { kind: "receive" }
  | { kind: "price"; batch: StockBatch }
  | { kind: "writeOff"; batch: StockBatch }
  | { kind: "recall"; batch: StockBatch }
  | { kind: "orders"; batch: StockBatch; orders: BatchOrder[] | null; recalled?: boolean };

export function BatchesButton({ listing }: { listing: Listing }) {
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [batches, setBatches] = useState<StockBatch[] | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const list = useAction();

  function reload(all = showAll) {
    list.run(() => loadBatches(listing.id, all ? "all" : "open"), { onSuccess: setBatches });
  }

  function openDialog() {
    setBatches(null);
    setPanel(null);
    setShowAll(false);
    setOpen(true);
    reload(false);
  }

  /** After any change: close the panel and reload, so stock and sell order are the server's. */
  const done = () => {
    setPanel(null);
    reload();
  };

  return (
    <>
      <Button size="sm" variant="outline" onClick={openDialog}>
        <Layers size={14} /> Batches
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title={`Batches · ${listing.product.name} ${listing.variant.label}`} wide>
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-ink-700">
              Sales take the batch that expires first. Hold a new delivery to keep selling the old one, or put an offer on a batch to clear it.
            </p>
            {panel?.kind !== "receive" ? <Button onClick={() => setPanel({ kind: "receive" })}>Receive stock</Button> : null}
          </div>

          {panel?.kind === "receive" ? <ReceivePanel listing={listing} onCancel={() => setPanel(null)} onDone={done} /> : null}
          {panel?.kind === "price" ? <PricePanel listing={listing} batch={panel.batch} onCancel={() => setPanel(null)} onDone={done} /> : null}
          {panel?.kind === "writeOff" ? <WriteOffPanel listing={listing} batch={panel.batch} onCancel={() => setPanel(null)} onDone={done} /> : null}
          {panel?.kind === "recall" ? (
            <RecallPanel
              listing={listing}
              batch={panel.batch}
              onCancel={() => setPanel(null)}
              onDone={(orders) => {
                setPanel({ kind: "orders", batch: panel.batch, orders, recalled: true });
                reload();
              }}
            />
          ) : null}
          {panel?.kind === "orders" ? <OrdersPanel batch={panel.batch} orders={panel.orders} recalled={panel.recalled} onClose={() => setPanel(null)} /> : null}

          <div className="flex items-center justify-between">
            <p className="font-semibold">In sell order</p>
            <Switch
              checked={showAll}
              onChange={(all) => {
                setShowAll(all);
                reload(all);
              }}
              label="Show empty batches"
            />
          </div>
          {batches === null ? (
            <p className="text-ink-500">Loading…</p>
          ) : batches.length === 0 ? (
            <p className="text-ink-500">No stock yet. Receive your first batch.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line rounded-control border border-line">
              {batches.map((batch) => (
                <BatchRow
                  key={batch.id}
                  listing={listing}
                  batch={batch}
                  onPanel={setPanel}
                  onChanged={done}
                  onOrders={() => {
                    setPanel({ kind: "orders", batch, orders: null });
                    void loadBatchOrders(listing.id, batch.id).then((result) => setPanel({ kind: "orders", batch, orders: result.ok ? result.data : [] }));
                  }}
                />
              ))}
            </ul>
          )}
        </div>
      </Modal>
    </>
  );
}

function BatchRow({
  listing,
  batch,
  onPanel,
  onChanged,
  onOrders,
}: {
  listing: Listing;
  batch: StockBatch;
  onPanel: (panel: Panel) => void;
  onChanged: () => void;
  onOrders: () => void;
}) {
  const hold = useAction();
  const status = batchStatus[batch.status];
  const expiry = expiryBadge(batch.expiryDate);
  const sellable = batch.status === "ACTIVE" || batch.status === "ON_HOLD";
  const price = batch.salePrice ?? listing.price;

  return (
    <li className={`flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-start sm:justify-between ${batch.qtyLeft === 0 ? "opacity-60" : ""}`}>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{batch.batchNo ? `Batch ${batch.batchNo}` : "No batch number"}</span>
          <Badge tone={status.tone}>{status.label}</Badge>
          {expiry && batch.status !== "EXPIRED" ? <Badge tone={expiry.tone}>{expiry.label}</Badge> : null}
          {batch.salePrice !== null ? <Badge tone="brand">Offer {formatINR(batch.salePrice)}</Badge> : null}
        </div>
        <p className="mt-1 text-xs text-ink-500">
          {batch.expiryDate ? `Expires ${formatDate(batch.expiryDate)}` : "No expiry"}
          {batch.mfgDate ? ` · Made ${formatDate(batch.mfgDate)}` : ""}
          {` · Received ${formatDate(batch.receivedAt)}`}
          {batch.supplier ? ` · ${batch.supplier}` : ""}
          {batch.invoiceNo ? ` · Inv ${batch.invoiceNo}` : ""}
        </p>
        <p className="mt-1 text-xs text-ink-700">
          Sells at {formatINR(price)} · MRP {formatINR(batch.mrp ?? listing.mrp)}
          {batch.costPrice != null ? ` · Cost ${formatINR(batch.costPrice)}` : " · Cost not set"}
        </p>
      </div>
      <div className="flex flex-col items-start gap-2 sm:items-end">
        <span className="tabular">
          <span className="text-base font-bold">{batch.qtyLeft}</span>
          <span className="text-ink-500"> of {batch.qtyReceived} left</span>
        </span>
        <div className="flex flex-wrap gap-1.5 sm:justify-end">
          {batch.status === "ACTIVE" && batch.qtyLeft > 0 ? (
            <Button size="sm" variant="outline" pending={hold.pending} onClick={() => hold.run(() => setBatchHold(listing.id, batch.id, true), { success: "Batch on hold", onSuccess: onChanged })}>
              Hold
            </Button>
          ) : null}
          {batch.status === "ON_HOLD" ? (
            <Button size="sm" variant="outline" pending={hold.pending} onClick={() => hold.run(() => setBatchHold(listing.id, batch.id, false), { success: "Batch on sale", onSuccess: onChanged })}>
              Put on sale
            </Button>
          ) : null}
          {sellable && batch.qtyLeft > 0 ? (
            <Button size="sm" variant="outline" onClick={() => onPanel({ kind: "price", batch })}>
              Offer
            </Button>
          ) : null}
          {batch.qtyLeft > 0 ? (
            <Button size="sm" variant="outline" onClick={() => onPanel({ kind: "writeOff", batch })}>
              Write off
            </Button>
          ) : null}
          <Button size="sm" variant="ghost" onClick={onOrders}>
            Orders
          </Button>
          {batch.status !== "RECALLED" ? (
            <Button size="sm" variant="danger" onClick={() => onPanel({ kind: "recall", batch })}>
              Recall
            </Button>
          ) : null}
        </div>
      </div>
    </li>
  );
}

function PanelShell({ title, children, actions }: { title: string; children: ReactNode; actions: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-control border border-brand-200 bg-brand-50 p-4">
      <p className="font-semibold">{title}</p>
      {children}
      <div className="flex justify-end gap-2">{actions}</div>
    </section>
  );
}

function ReceivePanel({ listing, onCancel, onDone }: { listing: Listing; onCancel: () => void; onDone: () => void }) {
  const [form, setForm] = useState({ quantity: "", batchNo: "", mfgDate: "", expiryDate: "", costPrice: "", mrp: "", salePrice: "", supplier: "", invoiceNo: "", note: "" });
  const [hold, setHold] = useState(false);
  const save = useAction();
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value });
  const id = (key: string) => `receive-${listing.id}-${key}`;

  function submit() {
    const input: BatchReceiveInput = {
      quantity: Number(form.quantity),
      batchNo: textOrUndefined(form.batchNo),
      mfgDate: textOrUndefined(form.mfgDate),
      expiryDate: textOrUndefined(form.expiryDate),
      costPrice: paiseOrUndefined(form.costPrice),
      mrp: paiseOrUndefined(form.mrp),
      salePrice: paiseOrUndefined(form.salePrice),
      supplier: textOrUndefined(form.supplier),
      invoiceNo: textOrUndefined(form.invoiceNo),
      note: textOrUndefined(form.note),
      hold,
    };
    save.run(() => receiveBatch(listing.id, input), { success: hold ? "Received and kept on hold" : "Received and on sale", onSuccess: onDone });
  }

  return (
    <PanelShell
      title="Receive stock"
      actions={
        <>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button pending={save.pending} disabled={!Number(form.quantity)} onClick={submit}>
            Save batch
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Quantity" htmlFor={id("quantity")} error={save.fieldErrors.quantity}>
          <Input id={id("quantity")} inputMode="numeric" value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value.replace(/\D/g, "") })} />
        </Field>
        <Field label="Batch number" htmlFor={id("batchNo")} error={save.fieldErrors.batchNo}>
          <Input id={id("batchNo")} value={form.batchNo} onChange={set("batchNo")} placeholder="Printed on the pack" />
        </Field>
        <Field label="Supplier" htmlFor={id("supplier")} error={save.fieldErrors.supplier}>
          <Input id={id("supplier")} value={form.supplier} onChange={set("supplier")} />
        </Field>
        <Field label="Manufactured on" htmlFor={id("mfgDate")} error={save.fieldErrors.mfgDate}>
          <Input id={id("mfgDate")} type="date" value={form.mfgDate} onChange={set("mfgDate")} />
        </Field>
        <Field label="Expires on" htmlFor={id("expiryDate")} error={save.fieldErrors.expiryDate} hint="Last day it may be sold">
          <Input id={id("expiryDate")} type="date" value={form.expiryDate} onChange={set("expiryDate")} />
        </Field>
        <Field label="Invoice number" htmlFor={id("invoiceNo")} error={save.fieldErrors.invoiceNo}>
          <Input id={id("invoiceNo")} value={form.invoiceNo} onChange={set("invoiceNo")} />
        </Field>
        <Field label="Cost per unit (₹)" htmlFor={id("costPrice")} error={save.fieldErrors.costPrice} hint={listing.costPrice != null ? `Blank uses ${formatINR(listing.costPrice)}` : "Private, for your profit report"}>
          <Input id={id("costPrice")} inputMode="decimal" value={form.costPrice} onChange={set("costPrice")} />
        </Field>
        <Field label="MRP on this batch (₹)" htmlFor={id("mrp")} error={save.fieldErrors.mrp} hint={`Blank uses ${formatINR(listing.mrp)}`}>
          <Input id={id("mrp")} inputMode="decimal" value={form.mrp} onChange={set("mrp")} />
        </Field>
        <Field label="Offer price (₹)" htmlFor={id("salePrice")} error={save.fieldErrors.salePrice} hint={`Blank sells at ${formatINR(listing.price)}`}>
          <Input id={id("salePrice")} inputMode="decimal" value={form.salePrice} onChange={set("salePrice")} />
        </Field>
      </div>
      <Field label="Note" htmlFor={id("note")} error={save.fieldErrors.note}>
        <Input id={id("note")} value={form.note} onChange={set("note")} />
      </Field>
      <Switch checked={hold} onChange={setHold} label="Keep on hold: count it, but keep selling the old stock first" />
    </PanelShell>
  );
}

function PricePanel({ listing, batch, onCancel, onDone }: { listing: Listing; batch: StockBatch; onCancel: () => void; onDone: () => void }) {
  const [salePrice, setSalePrice] = useState(batch.salePrice !== null ? paiseToRupees(batch.salePrice) : "");
  const [mrp, setMrp] = useState(batch.mrp !== null ? paiseToRupees(batch.mrp) : "");
  const save = useAction();
  const id = (key: string) => `price-${batch.id}-${key}`;
  const submit = (clearOffer = false) =>
    save.run(() => setBatchPrice(listing.id, batch.id, { salePrice: clearOffer ? null : (paiseOrUndefined(salePrice) ?? null), mrp: paiseOrUndefined(mrp) ?? null }), {
      success: clearOffer ? "Offer removed" : "Offer saved",
      onSuccess: onDone,
    });

  return (
    <PanelShell
      title={`Offer on ${batch.batchNo ? `batch ${batch.batchNo}` : "this batch"}`}
      actions={
        <>
          {batch.salePrice !== null ? (
            <Button variant="ghost" pending={save.pending} onClick={() => submit(true)}>
              Remove offer
            </Button>
          ) : null}
          <span className="flex-1" />
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button pending={save.pending} onClick={() => submit()}>
            Save
          </Button>
        </>
      }
    >
      <p className="text-ink-700">Only this batch sells at the offer price. Customers see it while this batch is the next to sell.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Offer price (₹)" htmlFor={id("sale")} error={save.fieldErrors.salePrice} hint={`Regular price ${formatINR(listing.price)}`}>
          <Input id={id("sale")} inputMode="decimal" value={salePrice} onChange={(event) => setSalePrice(event.target.value)} />
        </Field>
        <Field label="MRP on this batch (₹)" htmlFor={id("mrp")} error={save.fieldErrors.mrp} hint={`Blank uses ${formatINR(listing.mrp)}`}>
          <Input id={id("mrp")} inputMode="decimal" value={mrp} onChange={(event) => setMrp(event.target.value)} />
        </Field>
      </div>
    </PanelShell>
  );
}

function WriteOffPanel({ listing, batch, onCancel, onDone }: { listing: Listing; batch: StockBatch; onCancel: () => void; onDone: () => void }) {
  const [quantity, setQuantity] = useState(String(batch.qtyLeft));
  const [reason, setReason] = useState(batch.status === "EXPIRED" ? "Expired" : "");
  const save = useAction();
  const owner = useOwnerPin();
  const units = Number(quantity) || 0;
  const loss = batch.costPrice != null ? batch.costPrice * units : null;

  return (
    <PanelShell
      title={`Write off from ${batch.batchNo ? `batch ${batch.batchNo}` : "this batch"}`}
      actions={
        <>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            variant="danger"
            pending={save.pending}
            disabled={units < 1 || units > batch.qtyLeft || reason.trim().length < 2}
            onClick={() =>
              void owner.run(
                (ownerPin) => writeOffBatch(listing.id, batch.id, { quantity: units, reason, ownerPin }),
                () => {
                  toast.success("Written off");
                  onDone();
                },
              )
            }
          >
            Write off {units || ""}
          </Button>
        </>
      }
    >
      {owner.dialog}
      <p className="text-ink-700">For units that leave for good: expired, damaged, or sent back to the supplier.{loss !== null ? ` Loss at cost: ${formatINR(loss)}.` : ""}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={`Quantity (of ${batch.qtyLeft})`} htmlFor={`writeoff-${batch.id}-qty`} error={save.fieldErrors.quantity}>
          <Input id={`writeoff-${batch.id}-qty`} inputMode="numeric" value={quantity} onChange={(event) => setQuantity(event.target.value.replace(/\D/g, ""))} />
        </Field>
        <Field label="Reason" htmlFor={`writeoff-${batch.id}-reason`} error={save.fieldErrors.reason}>
          <Input id={`writeoff-${batch.id}-reason`} value={reason} placeholder="Packets torn" onChange={(event) => setReason(event.target.value)} />
        </Field>
      </div>
    </PanelShell>
  );
}

function RecallPanel({ listing, batch, onCancel, onDone }: { listing: Listing; batch: StockBatch; onCancel: () => void; onDone: (orders: BatchOrder[]) => void }) {
  const [reason, setReason] = useState("");
  const save = useAction();
  return (
    <PanelShell
      title={`Recall ${batch.batchNo ? `batch ${batch.batchNo}` : "this batch"}?`}
      actions={
        <>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            variant="danger"
            pending={save.pending}
            disabled={reason.trim().length < 5}
            onClick={() => save.run(() => recallBatch(listing.id, batch.id, reason), { success: "Batch recalled", onSuccess: (result) => onDone(result.orders) })}
          >
            Recall batch
          </Button>
        </>
      }
    >
      <p className="text-ink-700">It comes off sale at once and cannot go back on sale. You will see the orders that received it, so you can call those customers.</p>
      <Field label="Reason" htmlFor={`recall-${batch.id}-reason`} error={save.fieldErrors.reason}>
        <Input id={`recall-${batch.id}-reason`} value={reason} placeholder="Supplier reported a quality problem" onChange={(event) => setReason(event.target.value)} />
      </Field>
    </PanelShell>
  );
}

function OrdersPanel({ batch, orders, recalled, onClose }: { batch: StockBatch; orders: BatchOrder[] | null; recalled?: boolean; onClose: () => void }) {
  return (
    <PanelShell
      title={`${recalled ? "Recalled. " : ""}Orders with ${batch.batchNo ? `batch ${batch.batchNo}` : "this batch"}`}
      actions={
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
      }
    >
      {orders === null ? (
        <p className="text-ink-500">Loading…</p>
      ) : orders.length === 0 ? (
        <p className="text-ink-500">No online order received units of this batch.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-control border border-line bg-surface">
          {orders.map((order) => (
            <li key={order.orderId} className="flex items-center justify-between gap-3 px-3 py-2">
              <span>
                <Link href={`/vendor/orders/${order.orderId}`} className="font-semibold text-brand-700 hover:underline">
                  {order.orderNumber}
                </Link>
                <span className="text-ink-700">
                  {" "}
                  · {order.customer}
                  {order.phone ? ` · ${order.phone}` : ""}
                </span>
                <span className="block text-xs text-ink-500">
                  {formatDateTime(order.placedAt)} · {titleCase(order.status)}
                </span>
              </span>
              <span className="tabular font-semibold">{order.quantity} units</span>
            </li>
          ))}
        </ul>
      )}
    </PanelShell>
  );
}
