"use client";

import { Minus, Plus, ScanLine, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { loadPosCatalog, loadSeries, quoteBill, saveBill, saveStockIn, saveStockOut, type SaveBillInput } from "@/app/vendor/(portal)/pos/actions";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Thumb } from "@/components/ui/thumb";
import { formatINR, formatQuantity, paiseToRupees, rupeesToPaise } from "@/lib/format";
import type { CounterBill, CounterBillInput, CounterQuote, GstScheme, PosItem, VendorExtra } from "@/lib/marketplace-types";
import { gstSplit, priceOfflineBill } from "@/lib/offline-bill";
import { cacheCatalog, cachedCatalog, enqueue, isNetworkError, loadDevice, loadQueue, noteOnlineNumber, saveDevice, saveQueue, takeOfflineNumber, type DeviceSeries, type QueueItem } from "@/lib/pos-offline";
import { addToBag, freshState, loadBags, newBag, saveBags, type Bag, type BagLine, type BagState, type Discount } from "@/lib/pos-bag";
import { useOwnerPin } from "@/components/vendor/owner-pin";
import { billLines } from "@/lib/escpos-bill";
import { loadHardware, printDirect, readScale, type HardwareSettings } from "@/lib/hardware";
import { DeviceDialog } from "./device-dialog";
import { HardwareDialog } from "./hardware-dialog";
import { LinkCodeDialog } from "./link-code-dialog";
import { OfflinePrint } from "./offline-print";
import { PaymentDialog, type PaymentChoice } from "./payment-dialog";
import { PickupPanel } from "./pickup-panel";
import { ShiftButton } from "./shift-button";
import { StockPanel } from "./stock-panel";

type Mode = "SELL" | "IN" | "OUT" | "PICKUP";
const modes: { value: Mode; label: string }[] = [
  { value: "SELL", label: "Sell" },
  { value: "PICKUP", label: "Pickups" },
  { value: "IN", label: "Stock in" },
  { value: "OUT", label: "Stock out" },
];

type Branch = { id: string; name: string };

const discountText = (discount: Discount | undefined) => (!discount ? "" : discount.type === "FLAT" ? paiseToRupees(discount.value) : `${discount.value / 100}%`);

/** "50" is ₹50 off; "10%" is ten percent off. Empty clears it. */
function parseDiscount(text: string): Discount | undefined {
  const value = text.trim();
  if (!value) return undefined;
  if (value.endsWith("%")) {
    const percent = Number(value.slice(0, -1));
    return Number.isFinite(percent) && percent > 0 ? { type: "PERCENT", value: Math.min(10_000, Math.round(percent * 100)) } : undefined;
  }
  const paise = rupeesToPaise(value);
  return paise > 0 ? { type: "FLAT", value: paise } : undefined;
}

function billInput(branchId: string, bag: Bag): { input: CounterBillInput; lineIds: string[] } {
  const priced = bag.lines.filter((line) => line.quantity > 0);
  return {
    input: {
      branchId,
      items: priced.map((line) => ({ listingId: line.listingId, quantity: line.quantity, price: line.price, discount: line.discount })),
      extras: bag.extras,
      billDiscount: bag.billDiscount,
    },
    lineIds: priced.map((line) => line.id),
  };
}

const SHORTCUTS: [string, string][] = [
  ["Enter", "Add the scanned item"],
  ["F2", "Take payment"],
  ["F4", "New bag (park this one)"],
  ["F8", "Bill discount"],
  ["+ / -", "Last item, one more / less"],
  ["Delete", "Remove the last item"],
  ["Ctrl+P", "Print the last bill again"],
  ["Esc", "Back to the scan box"],
  ["?", "Show these shortcuts"],
];

export type PosShop = { shopName: string; address: string; phone: string; gstin: string | null; gstScheme: GstScheme };

/** What the counter shows while offline: the browser mirror of the server bill, in the quote's shape. */
function offlineQuote(bag: Bag, itemById: Map<string, PosItem>, extras: VendorExtra[], gstScheme: GstScheme): { bill: CounterQuote; lineIds: string[] } {
  const lines = bag.lines.filter((line) => line.quantity > 0);
  const priced = priceOfflineBill({
    lines: lines.map((line) => {
      const item = itemById.get(line.listingId);
      return { unit: item?.unit ?? "PIECE", quantity: line.quantity, price: line.price ?? item?.price ?? 0, mrp: item?.mrp ?? 0, discount: line.discount };
    }),
    extras: bag.extras.map((row) => ({ price: extras.find((extra) => extra.id === row.extraId)?.price ?? 0, quantity: row.quantity })),
    billDiscount: bag.billDiscount,
  });
  const showGst = gstScheme === "REGULAR";
  const taxes = lines.map((line, index) => (showGst ? gstSplit(priced.lines[index]!.total, itemById.get(line.listingId)?.gstRateBps ?? 0) : { taxable: priced.lines[index]!.total, cgst: 0, sgst: 0 }));
  const bill: CounterQuote = {
    gstScheme,
    lines: lines.map((line, index) => {
      const item = itemById.get(line.listingId);
      const row = priced.lines[index]!;
      return {
        key: `l${index}`,
        listingId: line.listingId,
        unit: item?.unit ?? "PIECE",
        productName: item?.productName ?? "Item",
        variantLabel: item?.variantLabel ?? "",
        quantity: line.quantity,
        parts: [{ quantity: line.quantity, price: line.price ?? item?.price ?? 0, mrp: item?.mrp ?? 0 }],
        gross: row.gross,
        mrpTotal: 0,
        lineDiscount: row.lineDiscount,
        billDiscount: row.billShare,
        total: row.total,
        error: row.error,
      };
    }),
    extras: [],
    itemsGross: priced.itemsGross,
    itemsMrp: 0,
    lineDiscount: priced.lineDiscount,
    billDiscount: priced.billDiscount,
    extrasTotal: priced.extrasTotal,
    taxable: taxes.reduce((sum, tax) => sum + tax.taxable, 0),
    cgst: taxes.reduce((sum, tax) => sum + tax.cgst, 0),
    sgst: taxes.reduce((sum, tax) => sum + tax.sgst, 0),
    roundOff: priced.roundOff,
    total: priced.total,
    savings: 0,
    hasErrors: priced.lines.some((row) => row.error !== null),
  };
  return { bill, lineIds: lines.map((line) => line.id) };
}

export function PosScreen({ branches, extras, upiId, shop }: { branches: Branch[]; extras: VendorExtra[]; upiId: string | null; shop: PosShop }) {
  const shopName = shop.shopName;
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const [mode, setMode] = useState<Mode>("SELL");
  const [unknown, setUnknown] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<PosItem[]>([]);
  // Rendered only in the browser (see pos-client.tsx), so the parked bags can be read up front.
  const [state, setState] = useState<BagState>(() => (branchId ? loadBags(branchId) : freshState()));
  const [query, setQuery] = useState("");
  const [quote, setQuote] = useState<{ bill: CounterQuote; lineIds: string[] } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [saving, startSaving] = useTransition();
  const scanRef = useRef<HTMLInputElement>(null);
  const weightRefs = useRef(new Map<string, HTMLInputElement>());
  const [online, setOnline] = useState(() => navigator.onLine);
  const [device, setDevice] = useState<DeviceSeries | null>(loadDevice);
  const [naming, setNaming] = useState(false);
  const [queue, setQueue] = useState<QueueItem[]>(() => (branchId ? loadQueue(branchId) : []));
  const [syncing, setSyncing] = useState(false);
  const [printBill, setPrintBill] = useState<CounterBill | null>(null);
  const ownerPinPrompt = useOwnerPin();
  const discountRef = useRef<HTMLInputElement>(null);
  const [lastBillId, setLastBillId] = useState<string | null>(null);
  const [hardware, setHardware] = useState<HardwareSettings>(loadHardware);

  /** Straight to the thermal printer when one is set up (and the drawer on cash), else the print page. */
  async function printBillOut(bill: CounterBill, fallback: () => void) {
    const cash = bill.payments.some((part) => part.mode === "CASH");
    try {
      if (await printDirect(hardware, billLines(bill, hardware.width), { openDrawer: cash })) return;
    } catch (error) {
      toast.error(`${error instanceof Error ? error.message : "Printer not reachable"}. Using the print dialog.`);
    }
    fallback();
  }

  async function weighInto(lineId: string) {
    try {
      const reading = await readScale(hardware);
      setLine(lineId, { quantity: reading.grams });
      if (!reading.stable) toast.message("The scale had not settled; check the weight");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not read the scale");
    }
  }
  const [help, setHelp] = useState(false);

  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);

  const rememberDevice = useCallback((next: DeviceSeries) => {
    saveDevice(next);
    setDevice(next);
  }, []);

  async function nameDevice(series: string) {
    setNaming(true);
    const result = await loadSeries(series).catch(() => null);
    setNaming(false);
    if (!result?.ok) return toast.error("Connect to the internet once to set up this counter");
    rememberDevice({ series, prefix: result.data.prefix, fy: result.data.fy, lastSeq: result.data.lastSeq });
  }

  const bag = state.bags.find((row) => row.id === state.activeId) ?? state.bags[0]!;
  const itemById = useMemo(() => new Map(catalog.map((item) => [item.listingId, item])), [catalog]);

  const reloadCatalog = useCallback(() => {
    if (!branchId) return;
    // Offline the counter keeps working from the last catalog it saw.
    const fallback = () => {
      const cached = cachedCatalog<PosItem>(branchId);
      if (cached) setCatalog(cached.items);
    };
    loadPosCatalog(branchId)
      .then((result) => {
        if (result.ok) {
          setCatalog(result.data);
          cacheCatalog(branchId, result.data);
        } else {
          toast.error(result.message);
          fallback();
        }
      })
      .catch(() => {
        setOnline(false);
        fallback();
      });
  }, [branchId]);

  useEffect(reloadCatalog, [reloadCatalog]);

  /** A code linked from a scan is usable at once, before the catalog reloads. */
  const learned = (item: PosItem) => setCatalog((current) => current.map((row) => (row.listingId === item.listingId ? item : row)));

  useEffect(() => {
    if (branchId) saveBags(branchId, state);
  }, [state, branchId]);

  // Catalog and parked bags belong to the branch.
  function switchBranch(id: string) {
    setBranchId(id);
    setState(loadBags(id));
    setQueue(loadQueue(id));
    setCatalog([]);
  }

  // When the connection is back, the queue sends itself, oldest first; a refused item waits for review.
  // A ref, not state, guards the run: re-renders while it syncs must not stop or restart it.
  const syncingRef = useRef(false);
  useEffect(() => {
    if (!online || syncingRef.current || !queue.some((item) => item.status === "pending")) return;
    syncingRef.current = true;
    const target = branchId;
    void (async () => {
      setSyncing(true);
      let items = loadQueue(target);
      for (const item of items.filter((row) => row.status === "pending")) {
        try {
          const result =
            item.kind === "bill"
              ? await saveBill(item.payload as SaveBillInput)
              : item.kind === "stock-in"
                ? await saveStockIn(item.payload as Parameters<typeof saveStockIn>[0])
                : await saveStockOut(item.payload as Parameters<typeof saveStockOut>[0]);
          items = result.ok ? items.filter((row) => row.id !== item.id) : items.map((row) => (row.id === item.id ? { ...row, status: "failed" as const, error: result.message } : row));
        } catch (error) {
          if (isNetworkError(error)) {
            setOnline(false);
            break;
          }
          items = items.map((row) => (row.id === item.id ? { ...row, status: "failed" as const, error: String(error) } : row));
        }
        saveQueue(target, items);
        setQueue(items);
      }
      syncingRef.current = false;
      setSyncing(false);
      if (items.every((row) => row.status !== "pending")) reloadCatalog();
    })();
  }, [online, queue, branchId, reloadCatalog]);

  const updateBag = useCallback((change: (bag: Bag) => Bag) => {
    setState((current) => ({ ...current, bags: current.bags.map((row) => (row.id === current.activeId ? change(row) : row)) }));
  }, []);

  // Live total from the server: online the counter shows only server numbers.
  useEffect(() => {
    if (!online) return;
    const { input, lineIds } = billInput(branchId, bag);
    if (input.items.length + input.extras.length === 0) return;
    const timer = setTimeout(() => {
      quoteBill(input)
        .then((result) => {
          if (result.ok) setQuote({ bill: result.data, lineIds });
          else toast.error(result.message);
        })
        .catch(() => setOnline(false));
    }, 200);
    return () => clearTimeout(timer);
  }, [branchId, bag, online]);
  const shownQuote = useMemo(() => (online ? quote : offlineQuote(bag, itemById, extras, shop.gstScheme)), [online, quote, bag, itemById, extras, shop.gstScheme]);

  const add = useCallback(
    (item: PosItem) => {
      let added = "";
      updateBag((current) => {
        const result = addToBag(current, item.listingId, item.unit);
        added = result.lineId;
        return result.bag;
      });
      setQuery("");
      // Loose goods: jump to the weight box.
      if (item.unit === "WEIGHT") setTimeout(() => weightRefs.current.get(added)?.focus(), 0);
      else scanRef.current?.focus();
    },
    [updateBag],
  );

  const matches = useMemo(() => {
    const text = query.trim().toLowerCase();
    if (!text) return [];
    return catalog.filter((item) => item.productName.toLowerCase().includes(text) || item.variantLabel.toLowerCase().includes(text) || item.codes.some((code) => code.toLowerCase().includes(text))).slice(0, 12);
  }, [catalog, query]);

  function onScan() {
    const code = query.trim().toLowerCase();
    if (!code) return;
    const exact = catalog.find((item) => item.codes.some((value) => value.toLowerCase() === code));
    if (exact) return add(exact);
    if (matches.length === 1) return add(matches[0]!);
    if (matches.length === 0) setUnknown(query.trim());
  }

  const setLine = (lineId: string, change: Partial<BagLine>) => updateBag((current) => ({ ...current, lines: current.lines.map((line) => (line.id === lineId ? { ...line, ...change } : line)) }));
  const removeLine = (lineId: string) => updateBag((current) => ({ ...current, lines: current.lines.filter((line) => line.id !== lineId) }));

  const newTab = useCallback(() => {
    setState((current) => {
      const next = newBag(Math.max(0, ...current.bags.map((row) => Number(row.label.replace(/\D/g, "")) || 0)) + 1);
      return { bags: [...current.bags, next], activeId: next.id };
    });
    setTimeout(() => scanRef.current?.focus(), 0);
  }, []);

  function closeTab(id: string) {
    setState((current) => {
      const bags = current.bags.filter((row) => row.id !== id);
      if (bags.length === 0) return freshState();
      return { bags, activeId: current.activeId === id ? bags[bags.length - 1]!.id : current.activeId };
    });
  }

  const bagEmpty = bag.lines.every((line) => line.quantity === 0) && bag.extras.length === 0;
  const canPay = !bagEmpty && !!device && !!shownQuote && !shownQuote.bill.hasErrors && bag.lines.every((line) => line.quantity > 0) && shownQuote.lineIds.length === bag.lines.length;

  // Keyboard first: see SHORTCUTS. Keys that type (+, -, Delete, ?) act only outside text boxes,
  // except the scan box, which is the cashier's home.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (mode !== "SELL" || paying) return;
      const target = event.target as HTMLElement | null;
      const typing = !!target && target !== scanRef.current && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT");
      const last = bag.lines[bag.lines.length - 1];
      if (event.key === "F2") {
        event.preventDefault();
        if (canPay) setPaying(true);
      } else if (event.key === "F4") {
        event.preventDefault();
        newTab();
      } else if (event.key === "F8") {
        event.preventDefault();
        discountRef.current?.focus();
        discountRef.current?.select();
      } else if (event.key === "Escape") {
        setQuery("");
        setHelp(false);
        scanRef.current?.focus();
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "p" && lastBillId) {
        event.preventDefault();
        window.open(`/vendor/receipt/${lastBillId}?print=1`, "_blank", "noopener,width=420,height=720");
      } else if (!typing && query === "" && last && (event.key === "+" || event.key === "-") && itemById.get(last.listingId)?.unit === "PIECE") {
        event.preventDefault();
        if (event.key === "+") setLine(last.id, { quantity: last.quantity + 1 });
        else if (last.quantity > 1) setLine(last.id, { quantity: last.quantity - 1 });
      } else if (!typing && query === "" && last && event.key === "Delete") {
        event.preventDefault();
        removeLine(last.id);
      } else if (!typing && query === "" && event.key === "?") {
        event.preventDefault();
        setHelp((open) => !open);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  /** No internet: number the bill on this device, queue it, print it from the browser. */
  function billOffline(choice: PaymentChoice) {
    if (!device || !shownQuote) return;
    const taken = takeOfflineNumber(device);
    rememberDevice(taken.device);
    const { input } = billInput(branchId, bag);
    const soldAt = new Date().toISOString();
    const payload: SaveBillInput = {
      ...input,
      // Offline bills carry the price charged on every line, so the server bills the same paise.
      items: input.items.map((item) => ({ ...item, price: item.price ?? itemById.get(item.listingId)?.price ?? 0 })),
      clientId: bag.clientId,
      series: device.series,
      offline: true,
      number: taken.number,
      soldAt,
      expectedTotal: shownQuote.bill.total,
      payments: choice.payments.filter((part) => part.mode !== "COINS"),
      cashTendered: choice.cashTendered,
      customerName: choice.customerName || undefined,
      customerPhone: choice.customerPhone || undefined,
    };
    setQueue(enqueue(branchId, { kind: "bill", payload, label: `Bill ${taken.number} · ${formatINR(shownQuote.bill.total)}` }));
    const local = localBill(payload, shownQuote.bill, taken.number, soldAt);
    void printBillOut(local, () => setPrintBill(local));
    setPaying(false);
    closeTab(bag.id);
    toast.success(`Saved offline as ${taken.number}. It syncs when the internet is back.`);
  }

  function localBill(payload: SaveBillInput, bill: CounterQuote, number: string, soldAt: string): CounterBill {
    const cash = payload.payments.filter((part) => part.mode === "CASH").reduce((sum, part) => sum + part.amount, 0);
    return {
      id: payload.clientId,
      number,
      createdAt: soldAt,
      customerName: payload.customerName ?? null,
      customerPhone: payload.customerPhone ?? null,
      gstScheme: shop.gstScheme,
      itemsGross: bill.itemsGross,
      itemsMrp: 0,
      lineDiscount: bill.lineDiscount,
      billDiscount: bill.billDiscount,
      extrasTotal: bill.extrasTotal,
      taxable: bill.taxable,
      cgst: bill.cgst,
      sgst: bill.sgst,
      roundOff: bill.roundOff,
      total: bill.total,
      cashTendered: payload.cashTendered ?? null,
      changeDue: payload.cashTendered !== undefined ? payload.cashTendered - cash : null,
      coinsUsed: 0,
      coinsEarned: 0,
      items: [
        ...bill.lines.map((line, index) => {
          const item = itemById.get(line.listingId);
          const tax = shop.gstScheme === "REGULAR" ? gstSplit(line.total, item?.gstRateBps ?? 0) : { taxable: line.total, tax: 0 };
          return { id: `l${index}`, kind: "ITEM" as const, unit: line.unit, productName: line.productName, variantLabel: line.variantLabel, hsnCode: item?.hsnCode ?? null, gstRateBps: item?.gstRateBps ?? 0, price: line.parts[0]?.price ?? 0, mrp: line.parts[0]?.mrp ?? null, tiers: line.parts, discount: line.lineDiscount + line.billDiscount, taxable: tax.taxable, tax: tax.tax, quantity: line.quantity, lineTotal: line.total };
        }),
        ...payload.extras.map((row, index) => {
          const extra = extras.find((candidate) => candidate.id === row.extraId);
          const amount = (extra?.price ?? 0) * row.quantity;
          return { id: `e${index}`, kind: "EXTRA" as const, unit: "PIECE" as const, productName: extra?.name ?? "Extra", variantLabel: "", hsnCode: extra?.hsnCode ?? null, gstRateBps: extra?.gstRateBps ?? 0, price: extra?.price ?? 0, mrp: null, tiers: [], discount: 0, taxable: amount, tax: 0, quantity: row.quantity, lineTotal: amount };
        }),
      ],
      payments: payload.payments.map((part, index) => ({ id: `p${index}`, mode: part.mode, amount: part.amount, reference: null })),
      vendor: { shopName: shop.shopName, address: shop.address, phone: shop.phone, gstin: shop.gstin, gstScheme: shop.gstScheme },
      branch: null,
    };
  }

  function pay(choice: PaymentChoice, ownerPin?: string) {
    if (!shownQuote) return;
    if (!online) return billOffline(choice);
    const quote = shownQuote;
    const { input } = billInput(branchId, bag);
    startSaving(async () => {
      let result: Awaited<ReturnType<typeof saveBill>>;
      try {
        result = await saveBill({ ...input, clientId: bag.clientId, series: device?.series, expectedTotal: quote.bill.total, ...choice, customerName: choice.customerName || undefined, customerPhone: choice.customerPhone || undefined, ownerPin });
      } catch (error) {
        // The connection dropped mid-save: bill it offline with the same clientId, so a save that did land is not doubled.
        if (isNetworkError(error)) {
          setOnline(false);
          return billOffline(choice);
        }
        throw error;
      }
      if (!result.ok && result.code === "PIN_REQUIRED") {
        // A staff discount over the limit: the owner approves with the PIN and the same bill goes again.
        ownerPinPrompt.request(result.message, (pin) => pay(choice, pin));
        return;
      }
      if (!result.ok) {
        toast.error(result.message);
        // The total moved (stock or price): show the new one before taking money again.
        const fresh = await quoteBill(input);
        if (fresh.ok) setQuote({ bill: fresh.data, lineIds: billInput(branchId, bag).lineIds });
        return;
      }
      ownerPinPrompt.close();
      setPaying(false);
      closeTab(bag.id);
      if (device) rememberDevice(noteOnlineNumber(device, result.data.number));
      toast.success(`Bill ${result.data.number} saved`);
      setLastBillId(result.data.id);
      const saved = result.data;
      void printBillOut(saved, () => window.open(`/vendor/receipt/${saved.id}?print=1`, "_blank", "noopener,width=420,height=720"));
      reloadCatalog();
      scanRef.current?.focus();
    });
  }

  const quoteFor = (lineId: string) => {
    const index = shownQuote?.lineIds.indexOf(lineId) ?? -1;
    return index >= 0 ? shownQuote!.bill.lines[index] : undefined;
  };
  const bill = bagEmpty ? undefined : shownQuote?.bill;

  const pending = queue.filter((item) => item.status === "pending");
  const failed = queue.filter((item) => item.status === "failed");
  const banner =
    !online || pending.length > 0 || failed.length > 0 ? (
      <div className={`flex flex-col gap-2 rounded-control border px-4 py-2 text-sm ${!online ? "border-danger bg-danger-soft" : "border-brand-200 bg-brand-50"}`} role="status">
        <p className="font-semibold">
          {!online ? "Offline. Bills are saved on this laptop and sync when the internet is back." : syncing ? "Syncing offline work…" : pending.length ? `${pending.length} waiting to sync` : ""}
          {!online && pending.length ? ` ${pending.length} waiting.` : ""}
        </p>
        {failed.map((item) => (
          <div key={item.id} className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-danger">
              {item.label}: {item.error}
            </span>
            <span className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setQueue(() => { const next = loadQueue(branchId).map((row) => (row.id === item.id ? { ...row, status: "pending" as const, error: undefined } : row)); saveQueue(branchId, next); return next; })}>
                Retry
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setQueue(() => { const next = loadQueue(branchId).filter((row) => row.id !== item.id); saveQueue(branchId, next); return next; })}>
                Discard
              </Button>
            </span>
          </div>
        ))}
      </div>
    ) : null;

  const modeBar = (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex rounded-control border border-line bg-surface p-1" role="tablist" aria-label="Counter mode">
        {modes.map((option) => (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={mode === option.value}
            onClick={() => setMode(option.value)}
            className={`rounded-control px-4 py-2 font-semibold ${mode === option.value ? "bg-brand-500 text-ink-900" : "text-ink-700 hover:bg-brand-50"}`}
          >
            {option.label}
          </button>
        ))}
      </div>
      <span className="flex-1" />
      <ShiftButton branchId={branchId} series={device?.series} online={online} />
      <HardwareDialog settings={hardware} onChange={setHardware} />
      {device ? <span className="text-xs text-ink-500">Counter {device.series}</span> : null}
      <span className={`size-2.5 rounded-full ${online ? "bg-success" : "bg-danger"}`} aria-label={online ? "Online" : "Offline"} />
      {branches.length > 1 ? (
        <Select aria-label="Branch" value={branchId} onChange={(event) => switchBranch(event.target.value)} className="w-auto">
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.name}
            </option>
          ))}
        </Select>
      ) : null}
    </div>
  );

  if (mode === "PICKUP") {
    return (
      <div className="flex flex-col gap-4">
        {modeBar}
        {banner}
        <PickupPanel key={branchId} branchId={branchId} upiId={upiId} shopName={shopName} />
      </div>
    );
  }

  if (mode !== "SELL") {
    return (
      <div className="flex flex-col gap-4">
        {modeBar}
        {banner}
        <StockPanel
          key={`${mode}-${branchId}`}
          kind={mode === "IN" ? "in" : "out"}
          branchId={branchId}
          catalog={catalog}
          online={online}
          onSaved={reloadCatalog}
          onQueued={(items) => setQueue(items)}
          onLinked={learned}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {modeBar}
      {banner}
      {ownerPinPrompt.dialog}
      {help ? (
        <section className="rounded-card border border-line bg-surface p-4" aria-label="Keyboard shortcuts">
          <div className="flex items-center justify-between">
            <p className="font-semibold">Keyboard shortcuts</p>
            <Button size="sm" variant="ghost" onClick={() => setHelp(false)}>
              Close
            </Button>
          </div>
          <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
            {SHORTCUTS.map(([key, what]) => (
              <div key={key} className="flex gap-2">
                <dt className="min-w-14 rounded-sm border border-line bg-canvas px-1.5 text-center font-mono text-xs leading-5">{key}</dt>
                <dd className="text-ink-700">{what}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      <DeviceDialog open={!device} pending={naming} onSave={(series) => void nameDevice(series)} />
      {printBill ? <OfflinePrint bill={printBill} onDone={() => setPrintBill(null)} /> : null}
      <div className="flex flex-wrap items-center gap-2">
        {state.bags.map((row) => (
          <span key={row.id} className={`inline-flex items-center rounded-full border ${row.id === bag.id ? "border-brand-600 bg-brand-500 text-ink-900" : "border-line bg-surface"}`}>
            <button type="button" className="px-3 py-1.5 font-semibold" onClick={() => setState((current) => ({ ...current, activeId: row.id }))}>
              {row.label}
              {row.lines.length ? ` · ${row.lines.length}` : ""}
            </button>
            <button type="button" aria-label={`Close ${row.label}`} className="pr-2" onClick={() => closeTab(row.id)}>
              <X size={14} />
            </button>
          </span>
        ))}
        <Button size="sm" variant="outline" onClick={newTab}>
          <Plus size={14} /> New bag (F4)
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setHelp((open) => !open)}>
          Shortcuts (?)
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
        <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              onScan();
            }}
          >
            <span className="relative flex-1">
              <ScanLine size={18} className="absolute top-1/2 left-3 -translate-y-1/2 text-ink-500" />
              <Input ref={scanRef} autoFocus aria-label="Scan a barcode or search" placeholder="Scan barcode, or type a name or SKU" value={query} onChange={(event) => setQuery(event.target.value)} className="h-12 pl-10 text-base" />
            </span>
          </form>
          {matches.length > 0 ? (
            <ul className="flex flex-col divide-y divide-line rounded-control border border-line">
              {matches.map((item) => (
                <li key={item.listingId}>
                  <button type="button" onClick={() => add(item)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-brand-50">
                    <Thumb src={item.imageUrl} alt={item.productName} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-1 font-semibold">{item.productName}</span>
                      <span className="text-xs text-ink-500">
                        {item.variantLabel} · {formatQuantity(item.stock, item.unit)} left
                      </span>
                    </span>
                    <span className="tabular font-semibold">
                      {formatINR(item.price)}
                      {item.unit === "WEIGHT" ? "/kg" : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : query.trim() ? (
            <p className="text-ink-500">Press Enter to add the scanned code.</p>
          ) : (
            <p className="text-ink-500">Scan with the barcode scanner or type to search. Loose goods ask for the weight in grams.</p>
          )}

          {extras.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
              <span className="text-xs font-semibold text-ink-700">Add to bill:</span>
              {extras
                .filter((extra) => extra.isActive)
                .map((extra) => {
                  const count = bag.extras.find((row) => row.extraId === extra.id)?.quantity ?? 0;
                  return (
                    <Button
                      key={extra.id}
                      size="sm"
                      variant={count ? "secondary" : "outline"}
                      onClick={() =>
                        updateBag((current) => ({
                          ...current,
                          extras: count ? current.extras.map((row) => (row.extraId === extra.id ? { ...row, quantity: row.quantity + 1 } : row)) : [...current.extras, { extraId: extra.id, quantity: 1 }],
                        }))
                      }
                    >
                      {extra.name} {extra.price === 0 ? "FREE" : formatINR(extra.price)}
                      {count ? ` × ${count}` : ""}
                    </Button>
                  );
                })}
            </div>
          ) : null}
        </section>

        <section className="flex flex-col rounded-card border border-line bg-surface">
          <header className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="font-bold">{bag.label}</h2>
            {bag.lines.length + bag.extras.length > 0 ? (
              <Button size="sm" variant="ghost" onClick={() => updateBag((current) => ({ ...current, lines: [], extras: [], billDiscount: undefined }))}>
                Clear
              </Button>
            ) : null}
          </header>
          {bag.lines.length + bag.extras.length === 0 ? (
            <p className="px-4 py-10 text-center text-ink-500">Bag is empty. Scan the first item.</p>
          ) : (
            <ul className="flex max-h-[50vh] flex-col divide-y divide-line overflow-y-auto">
              {bag.lines.map((line) => {
                const item = itemById.get(line.listingId);
                const priced = quoteFor(line.id);
                const loose = item?.unit === "WEIGHT";
                return (
                  <li key={line.id} className="flex flex-col gap-2 px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <button type="button" className="min-w-0 text-left" onClick={() => setEditing(editing === line.id ? null : line.id)}>
                        <span className="line-clamp-1 font-semibold">{item?.productName ?? "Item"}</span>
                        <span className="block text-xs text-ink-500">
                          {item?.variantLabel}
                          {priced && priced.parts.length > 0 ? ` · ${priced.parts.map((part) => `${formatQuantity(part.quantity, item?.unit)} × ${formatINR(part.price)}${loose ? "/kg" : ""}`).join(" + ")}` : ""}
                          {line.price !== undefined ? " · price changed" : ""}
                          {line.discount ? ` · less ${discountText(line.discount)}` : ""}
                        </span>
                        {priced?.error ? <span className="block text-xs font-semibold text-danger">{priced.error}</span> : null}
                      </button>
                      <span className="tabular text-right font-bold">{priced && !priced.error ? formatINR(priced.total + priced.billDiscount) : "—"}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {loose ? (
                        <label className="flex items-center gap-2 text-xs text-ink-700">
                          <Input
                            ref={(element) => {
                              if (element) weightRefs.current.set(line.id, element);
                              else weightRefs.current.delete(line.id);
                            }}
                            aria-label="Weight in grams"
                            inputMode="numeric"
                            className="h-9 w-28"
                            value={line.quantity || ""}
                            placeholder="grams"
                            onChange={(event) => setLine(line.id, { quantity: Number(event.target.value.replace(/\D/g, "")) || 0 })}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") scanRef.current?.focus();
                            }}
                          />
                          g{line.quantity >= 1000 ? ` (${formatQuantity(line.quantity, "WEIGHT")})` : ""}
                          {hardware.scale ? (
                            <Button size="sm" variant="outline" onClick={() => void weighInto(line.id)}>
                              Scale
                            </Button>
                          ) : null}
                        </label>
                      ) : (
                        <span className="inline-flex items-center rounded-control border border-line">
                          <button type="button" aria-label="One less" className="p-2" onClick={() => (line.quantity > 1 ? setLine(line.id, { quantity: line.quantity - 1 }) : removeLine(line.id))}>
                            <Minus size={14} />
                          </button>
                          <span className="tabular w-8 text-center font-semibold">{line.quantity}</span>
                          <button type="button" aria-label="One more" className="p-2" onClick={() => setLine(line.id, { quantity: line.quantity + 1 })}>
                            <Plus size={14} />
                          </button>
                        </span>
                      )}
                      <span className="flex-1" />
                      <Button size="sm" variant="ghost" aria-label="Remove line" onClick={() => removeLine(line.id)}>
                        <Trash2 size={14} />
                      </Button>
                    </div>
                    {editing === line.id ? (
                      <div className="grid grid-cols-2 gap-2 rounded-control bg-canvas p-2">
                        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-700">
                          Price {loose ? "per kg " : ""}(₹)
                          <Input
                            defaultValue={line.price !== undefined ? paiseToRupees(line.price) : ""}
                            placeholder={item ? paiseToRupees(item.price) : ""}
                            inputMode="decimal"
                            onBlur={(event) => setLine(line.id, { price: event.target.value.trim() ? rupeesToPaise(event.target.value) : undefined })}
                          />
                        </label>
                        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-700">
                          Discount (₹ or %)
                          <Input defaultValue={discountText(line.discount)} placeholder="20 or 10%" onBlur={(event) => setLine(line.id, { discount: parseDiscount(event.target.value) })} />
                        </label>
                      </div>
                    ) : null}
                  </li>
                );
              })}
              {bag.extras.map((row) => {
                const extra = extras.find((candidate) => candidate.id === row.extraId);
                return (
                  <li key={row.extraId} className="flex items-center justify-between gap-3 px-4 py-2">
                    <span>
                      {extra?.name ?? "Extra"} × {row.quantity}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="tabular font-semibold">{extra && extra.price === 0 ? "FREE" : formatINR((extra?.price ?? 0) * row.quantity)}</span>
                      <Button size="sm" variant="ghost" aria-label="Remove extra" onClick={() => updateBag((current) => ({ ...current, extras: current.extras.filter((candidate) => candidate.extraId !== row.extraId) }))}>
                        <X size={14} />
                      </Button>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="mt-auto flex flex-col gap-2 border-t border-line px-4 py-3">
            <label className="flex items-center justify-between gap-3 text-sm">
              <span className="font-semibold text-ink-700">Bill discount (₹ or %)</span>
              <Input ref={discountRef} key={`${bag.id}-discount`} className="h-9 w-32 text-right" defaultValue={discountText(bag.billDiscount)} placeholder="50 or 5%" onBlur={(event) => updateBag((current) => ({ ...current, billDiscount: parseDiscount(event.target.value) }))} />
            </label>
            {bill ? (
              <dl className="tabular flex flex-col gap-1 text-sm">
                <Row label="Items" value={formatINR(bill.itemsGross)} />
                {bill.lineDiscount + bill.billDiscount > 0 ? <Row label="Discount" value={`- ${formatINR(bill.lineDiscount + bill.billDiscount)}`} tone="success" /> : null}
                {bill.extrasTotal > 0 ? <Row label="Extras" value={formatINR(bill.extrasTotal)} /> : null}
                {bill.gstScheme === "REGULAR" ? <Row label={`GST incl. (CGST ${formatINR(bill.cgst)} + SGST ${formatINR(bill.sgst)})`} value={formatINR(bill.cgst + bill.sgst)} muted /> : null}
                {bill.roundOff !== 0 ? <Row label="Round off" value={`${bill.roundOff > 0 ? "+" : "-"} ${formatINR(Math.abs(bill.roundOff))}`} muted /> : null}
                <div className="flex items-center justify-between pt-1">
                  <dt className="text-base font-bold">Total</dt>
                  <dd className="text-2xl font-extrabold">{formatINR(bill.total)}</dd>
                </div>
                {bill.savings > 0 ? <p className="text-right text-xs font-semibold text-success">Customer saves {formatINR(bill.savings)} on MRP</p> : null}
              </dl>
            ) : null}
            <Button className="h-12 text-base" disabled={!canPay} onClick={() => setPaying(true)}>
              Pay {bill ? formatINR(bill.total) : ""} (F2)
            </Button>
          </div>
        </section>
      </div>

      <LinkCodeDialog
        code={unknown}
        branchId={branchId}
        catalog={catalog}
        onClose={() => setUnknown(null)}
        onLinked={(item) => {
          setUnknown(null);
          learned(item);
          add(item);
        }}
      />
      <PaymentDialog
        key={paying ? `${bag.id}-paying` : "closed"}
        open={paying}
        total={bill?.total ?? 0}
        upiId={upiId}
        shopName={shopName}
        billRef={bag.label}
        customer={{ name: bag.customerName, phone: bag.customerPhone }}
        pending={saving}
        offline={!online}
        onClose={() => setPaying(false)}
        onPay={pay}
      />
    </div>
  );
}

function Row({ label, value, tone, muted }: { label: string; value: string; tone?: "success"; muted?: boolean }) {
  return (
    <div className={`flex items-center justify-between ${muted ? "text-xs text-ink-500" : ""}`}>
      <dt>{label}</dt>
      <dd className={tone === "success" ? "font-semibold text-success" : "font-semibold"}>{value}</dd>
    </div>
  );
}
