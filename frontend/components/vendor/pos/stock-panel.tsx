"use client";

import { ScanLine, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { saveStockIn, saveStockOut, type StockOutReason } from "@/app/vendor/(portal)/pos/actions";
import { loadBatches } from "@/app/vendor/(portal)/stock/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { formatDate, formatINR, formatQuantity, paiseToRupees, rupeesToPaise } from "@/lib/format";
import type { PosItem, StockBatch } from "@/lib/marketplace-types";
import { enqueue, isNetworkError, type QueueItem } from "@/lib/pos-offline";
import { useOwnerPin } from "@/components/vendor/owner-pin";
import { LinkCodeDialog } from "./link-code-dialog";
import { MismatchCard } from "./mismatch-card";

type InLine = { id: string; listingId: string; quantity: string; batchNo: string; mfgDate: string; expiryDate: string; costPrice: string; mrp: string; salePrice: string; hold: boolean };
type OutLine = { id: string; listingId: string; quantity: string; batchId: string };
type Session = { supplier: string; invoiceNo: string; note: string; reason: StockOutReason; inLines: InLine[]; outLines: OutLine[] };

const blank = (): Session => ({ supplier: "", invoiceNo: "", note: "", reason: "DAMAGED", inLines: [], outLines: [] });
const key = (kind: "in" | "out", branchId: string) => `haat-pos-stock-${kind}:${branchId}`;
const id = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);
const optional = (text: string) => text.trim() || undefined;
const optionalPaise = (text: string) => (text.trim() ? rupeesToPaise(text) : undefined);

function load(kind: "in" | "out", branchId: string): Session {
  try {
    const raw = window.localStorage.getItem(key(kind, branchId));
    if (raw) return { ...blank(), ...(JSON.parse(raw) as Partial<Session>) };
  } catch {
    // Blocked storage: start clean.
  }
  return blank();
}

const reasons: { value: StockOutReason; label: string }[] = [
  { value: "DAMAGED", label: "Damaged / broken" },
  { value: "EXPIRED", label: "Expired" },
  { value: "OWN_USE", label: "Own use" },
  { value: "SUPPLIER_RETURN", label: "Returned to supplier" },
  { value: "OTHER", label: "Other" },
];

/** Counter stock in (a supplier delivery) or stock out (damage, own use), scanned line by line and saved at once. */
export function StockPanel({
  kind,
  branchId,
  catalog,
  online,
  onSaved,
  onQueued,
  onLinked,
}: {
  kind: "in" | "out";
  branchId: string;
  catalog: PosItem[];
  online: boolean;
  onSaved: () => void;
  onQueued: (queue: QueueItem[]) => void;
  onLinked: (item: PosItem) => void;
}) {
  const [session, setSession] = useState<Session>(() => load(kind, branchId));
  const [query, setQuery] = useState("");
  const [unknown, setUnknown] = useState<string | null>(null);
  const [batches, setBatches] = useState<Record<string, StockBatch[]>>({});
  const [saving, setSaving] = useState(false);
  const scanRef = useRef<HTMLInputElement>(null);
  const owner = useOwnerPin();
  const itemById = useMemo(() => new Map(catalog.map((item) => [item.listingId, item])), [catalog]);

  useEffect(() => {
    try {
      window.localStorage.setItem(key(kind, branchId), JSON.stringify(session));
    } catch {
      // Storage full or blocked: the list still works for this visit.
    }
  }, [kind, branchId, session]);

  const matches = useMemo(() => {
    const text = query.trim().toLowerCase();
    if (!text) return [];
    return catalog.filter((item) => `${item.productName} ${item.variantLabel}`.toLowerCase().includes(text) || item.codes.some((code) => code.toLowerCase().includes(text))).slice(0, 8);
  }, [catalog, query]);

  function add(item: PosItem) {
    setQuery("");
    setSession((current) => {
      if (kind === "in") {
        const line: InLine = { id: id(), listingId: item.listingId, quantity: item.unit === "PIECE" ? "1" : "", batchNo: "", mfgDate: "", expiryDate: "", costPrice: item.costPrice != null ? paiseToRupees(item.costPrice) : "", mrp: "", salePrice: "", hold: false };
        const same = current.inLines.find((row) => row.listingId === item.listingId && item.unit === "PIECE");
        return same ? { ...current, inLines: current.inLines.map((row) => (row.id === same.id ? { ...row, quantity: String((Number(row.quantity) || 0) + 1) } : row)) } : { ...current, inLines: [...current.inLines, line] };
      }
      const same = current.outLines.find((row) => row.listingId === item.listingId && !row.batchId && item.unit === "PIECE");
      return same
        ? { ...current, outLines: current.outLines.map((row) => (row.id === same.id ? { ...row, quantity: String((Number(row.quantity) || 0) + 1) } : row)) }
        : { ...current, outLines: [...current.outLines, { id: id(), listingId: item.listingId, quantity: item.unit === "PIECE" ? "1" : "", batchId: "" }] };
    });
    scanRef.current?.focus();
  }

  function scan() {
    const code = query.trim().toLowerCase();
    if (!code) return;
    const exact = catalog.find((item) => item.codes.some((value) => value.toLowerCase() === code));
    if (exact) return add(exact);
    if (matches.length === 1) return add(matches[0]!);
    if (matches.length === 0) setUnknown(query.trim());
  }

  const patchIn = (lineId: string, change: Partial<InLine>) => setSession((current) => ({ ...current, inLines: current.inLines.map((row) => (row.id === lineId ? { ...row, ...change } : row)) }));
  const patchOut = (lineId: string, change: Partial<OutLine>) => setSession((current) => ({ ...current, outLines: current.outLines.map((row) => (row.id === lineId ? { ...row, ...change } : row)) }));

  function queueIt(payload: unknown) {
    onQueued(enqueue(branchId, { kind: kind === "in" ? "stock-in" : "stock-out", payload, label: `${kind === "in" ? "Stock in" : "Stock out"} · ${lines.length} line${lines.length === 1 ? "" : "s"}` }));
    toast.success("Saved on this laptop. It syncs when the internet is back.");
    setSession(blank());
  }

  async function save(ownerPin?: string) {
    const payload =
      kind === "in"
        ? {
            branchId,
            supplier: optional(session.supplier),
            invoiceNo: optional(session.invoiceNo),
            note: optional(session.note),
            lines: session.inLines.map((row) => ({
              listingId: row.listingId,
              quantity: Number(row.quantity) || 0,
              batchNo: optional(row.batchNo),
              mfgDate: optional(row.mfgDate),
              expiryDate: optional(row.expiryDate),
              costPrice: optionalPaise(row.costPrice),
              mrp: optionalPaise(row.mrp),
              salePrice: optionalPaise(row.salePrice),
              hold: row.hold,
            })),
          }
        : { branchId, reason: session.reason, note: optional(session.note), ownerPin, lines: session.outLines.map((row) => ({ listingId: row.listingId, quantity: Number(row.quantity) || 0, batchId: row.batchId || undefined })) };
    if (!online) return queueIt(payload);
    setSaving(true);
    let result: Awaited<ReturnType<typeof saveStockIn>> | Awaited<ReturnType<typeof saveStockOut>>;
    try {
      result = kind === "in" ? await saveStockIn(payload as Parameters<typeof saveStockIn>[0]) : await saveStockOut(payload as Parameters<typeof saveStockOut>[0]);
    } catch (error) {
      setSaving(false);
      if (isNetworkError(error)) return queueIt(payload);
      throw error;
    }
    setSaving(false);
    if (!result.ok && result.code === "PIN_REQUIRED") return owner.request(result.message, (pin) => void save(pin));
    if (!result.ok) return toast.error(result.message);
    owner.close();
    if (kind === "out" && "loss" in result.data) toast.success(`Removed. Loss at cost ${result.data.lossKnown ? formatINR(result.data.loss) : `${formatINR(result.data.loss)}+ (some batches have no cost)`}`);
    else toast.success("Stock added");
    setSession(blank());
    onSaved();
  }

  const lines = kind === "in" ? session.inLines : session.outLines;
  const units = (listingId: string) => itemById.get(listingId)?.unit ?? "PIECE";

  return (
    <div className="flex flex-col gap-4">
      {kind === "in" && online ? <MismatchCard /> : null}
      <section className="grid gap-3 rounded-card border border-line bg-surface p-4 sm:grid-cols-3">
        {kind === "in" ? (
          <>
            <Field label="Supplier" htmlFor="si-supplier">
              <Input id="si-supplier" value={session.supplier} onChange={(event) => setSession({ ...session, supplier: event.target.value })} />
            </Field>
            <Field label="Invoice number" htmlFor="si-invoice">
              <Input id="si-invoice" value={session.invoiceNo} onChange={(event) => setSession({ ...session, invoiceNo: event.target.value })} />
            </Field>
          </>
        ) : (
          <Field label="Why is it leaving?" htmlFor="so-reason">
            <Select id="so-reason" value={session.reason} onChange={(event) => setSession({ ...session, reason: event.target.value as StockOutReason })}>
              {reasons.map((reason) => (
                <option key={reason.value} value={reason.value}>
                  {reason.label}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Note" htmlFor="stock-note">
          <Input id="stock-note" value={session.note} onChange={(event) => setSession({ ...session, note: event.target.value })} />
        </Field>
      </section>

      <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            scan();
          }}
          className="relative"
        >
          <ScanLine size={18} className="absolute top-1/2 left-3 -translate-y-1/2 text-ink-500" />
          <Input ref={scanRef} autoFocus aria-label="Scan or search" placeholder={kind === "in" ? "Scan what arrived, or type a name" : "Scan what is leaving, or type a name"} value={query} onChange={(event) => setQuery(event.target.value)} className="h-12 pl-10 text-base" />
        </form>
        {matches.length > 0 ? (
          <ul className="flex flex-col divide-y divide-line rounded-control border border-line">
            {matches.map((item) => (
              <li key={item.listingId}>
                <button type="button" onClick={() => add(item)} className="flex w-full justify-between gap-3 px-3 py-2 text-left hover:bg-brand-50">
                  <span>
                    <span className="font-semibold">{item.productName}</span> <span className="text-xs text-ink-500">{item.variantLabel}</span>
                  </span>
                  <span className="text-xs text-ink-500">{formatQuantity(item.stock, item.unit)} now</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        {lines.length === 0 ? (
          <p className="py-6 text-center text-ink-500">Nothing scanned yet.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {kind === "in"
              ? session.inLines.map((row, index) => {
                  const item = itemById.get(row.listingId);
                  const loose = units(row.listingId) === "WEIGHT";
                  return (
                    <li key={row.id} className="flex flex-col gap-2 py-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-semibold">
                          {index + 1}. {item?.productName} <span className="text-xs text-ink-500">{item?.variantLabel}</span>
                          {item?.tracksExpiry ? <span className="ml-2 text-xs text-warning">expiry needed</span> : null}
                        </span>
                        <Button size="sm" variant="ghost" aria-label="Remove line" onClick={() => setSession({ ...session, inLines: session.inLines.filter((line) => line.id !== row.id) })}>
                          <Trash2 size={14} />
                        </Button>
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-8">
                        <Input aria-label={loose ? "Grams" : "Quantity"} placeholder={loose ? "grams" : "qty"} inputMode="numeric" value={row.quantity} onChange={(event) => patchIn(row.id, { quantity: event.target.value.replace(/\D/g, "") })} />
                        <Input aria-label="Batch number" placeholder="batch no" value={row.batchNo} onChange={(event) => patchIn(row.id, { batchNo: event.target.value })} />
                        <Input aria-label="Manufactured" type="date" value={row.mfgDate} onChange={(event) => patchIn(row.id, { mfgDate: event.target.value })} />
                        <Input aria-label="Expires" type="date" value={row.expiryDate} onChange={(event) => patchIn(row.id, { expiryDate: event.target.value })} aria-invalid={item?.tracksExpiry && !row.expiryDate ? true : undefined} />
                        <Input aria-label={loose ? "Cost per kg" : "Cost"} placeholder={loose ? "cost/kg ₹" : "cost ₹"} inputMode="decimal" value={row.costPrice} onChange={(event) => patchIn(row.id, { costPrice: event.target.value })} />
                        <Input aria-label="Batch MRP" placeholder="MRP ₹" inputMode="decimal" value={row.mrp} onChange={(event) => patchIn(row.id, { mrp: event.target.value })} />
                        <Input aria-label="Offer price" placeholder="offer ₹" inputMode="decimal" value={row.salePrice} onChange={(event) => patchIn(row.id, { salePrice: event.target.value })} />
                        <Switch checked={row.hold} onChange={(hold) => patchIn(row.id, { hold })} label="Hold" />
                      </div>
                    </li>
                  );
                })
              : session.outLines.map((row, index) => {
                  const item = itemById.get(row.listingId);
                  const loose = units(row.listingId) === "WEIGHT";
                  const options = batches[row.listingId];
                  return (
                    <li key={row.id} className="grid items-center gap-2 py-3 sm:grid-cols-[1fr_120px_260px_auto]">
                      <span className="font-semibold">
                        {index + 1}. {item?.productName} <span className="text-xs text-ink-500">{item?.variantLabel}</span>
                      </span>
                      <Input aria-label={loose ? "Grams" : "Quantity"} placeholder={loose ? "grams" : "qty"} inputMode="numeric" value={row.quantity} onChange={(event) => patchOut(row.id, { quantity: event.target.value.replace(/\D/g, "") })} />
                      <Select
                        aria-label="From batch"
                        value={row.batchId}
                        onFocus={() => {
                          if (!options) void loadBatches(row.listingId).then((result) => result.ok && setBatches((current) => ({ ...current, [row.listingId]: result.data })));
                        }}
                        onChange={(event) => patchOut(row.id, { batchId: event.target.value })}
                      >
                        <option value="">First expiry first</option>
                        {(options ?? []).map((batch) => (
                          <option key={batch.id} value={batch.id}>
                            {batch.batchNo ?? "No batch no"} · {formatQuantity(batch.qtyLeft, item?.unit)} · {batch.expiryDate ? formatDate(batch.expiryDate) : "no expiry"} · {batch.status.toLowerCase()}
                          </option>
                        ))}
                      </Select>
                      <Button size="sm" variant="ghost" aria-label="Remove line" onClick={() => setSession({ ...session, outLines: session.outLines.filter((line) => line.id !== row.id) })}>
                        <Trash2 size={14} />
                      </Button>
                    </li>
                  );
                })}
          </ul>
        )}
        <div className="flex justify-end gap-2 border-t border-line pt-3">
          {lines.length > 0 ? (
            <Button variant="ghost" onClick={() => setSession(blank())}>
              Clear
            </Button>
          ) : null}
          <Button variant={kind === "out" ? "danger" : "primary"} pending={saving} disabled={lines.length === 0} onClick={() => void save()}>
            {kind === "in" ? `Add ${lines.length} line${lines.length === 1 ? "" : "s"} to stock` : `Remove ${lines.length} line${lines.length === 1 ? "" : "s"}`}
          </Button>
        </div>
      </section>

      {owner.dialog}
      <LinkCodeDialog
        code={unknown}
        branchId={branchId}
        catalog={catalog}
        onClose={() => setUnknown(null)}
        onLinked={(item) => {
          setUnknown(null);
          onLinked(item);
          add(item);
        }}
      />
    </div>
  );
}
