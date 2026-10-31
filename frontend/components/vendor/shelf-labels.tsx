"use client";

import JsBarcode from "jsbarcode";
import { Printer, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { linkCode, loadPosCatalog } from "@/app/vendor/(portal)/pos/actions";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { formatINR } from "@/lib/format";
import type { PosItem } from "@/lib/marketplace-types";

type Layout = "A4" | "ROLL";
const LAYOUTS: Record<Layout, { label: string; sheet: string; label_: string }> = {
  A4: { label: "A4 sticker sheet (3 × 8)", sheet: "grid grid-cols-3 gap-[2mm] w-[200mm]", label_: "h-[33mm]" },
  ROLL: { label: "Label roll 50 × 25 mm", sheet: "flex flex-col gap-[2mm] w-[50mm]", label_: "h-[25mm] w-[50mm]" },
};

/** CODE128 barcode drawn into an SVG; reads with any USB scanner. */
function Barcode({ code }: { code: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (ref.current) JsBarcode(ref.current, code, { format: "CODE128", height: 28, width: 1.4, fontSize: 10, margin: 0 });
  }, [code]);
  return <svg ref={ref} className="max-w-full" />;
}

/** A shop code for goods without a printed barcode: "H" and 9 digits, saved on the listing. */
const newShopCode = () => `H${String(Math.floor(Math.random() * 1_000_000_000)).padStart(9, "0")}`;

export function ShelfLabels({ branches }: { branches: { id: string; name: string }[] }) {
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const [catalog, setCatalog] = useState<PosItem[]>([]);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<{ listingId: string; count: number }[]>([]);
  const [layout, setLayout] = useState<Layout>("A4");

  useEffect(() => {
    if (!branchId) return;
    loadPosCatalog(branchId)
      .then((result) => (result.ok ? setCatalog(result.data) : toast.error(result.message)))
      .catch(() => toast.error("Could not load items"));
  }, [branchId]);

  const byId = useMemo(() => new Map(catalog.map((item) => [item.listingId, item])), [catalog]);
  const matches = useMemo(() => {
    const text = query.trim().toLowerCase();
    return text ? catalog.filter((item) => `${item.productName} ${item.variantLabel} ${item.sku}`.toLowerCase().includes(text)).slice(0, 10) : [];
  }, [catalog, query]);

  async function makeCode(item: PosItem) {
    const code = newShopCode();
    const result = await linkCode({ branchId, listingId: item.listingId, code });
    if (!result.ok) return toast.error(result.message);
    setCatalog((current) => current.map((row) => (row.listingId === item.listingId ? { ...row, codes: [code, ...row.codes] } : row)));
  }

  const labels = picked.flatMap((row) => Array.from({ length: row.count }, () => byId.get(row.listingId)).filter((item): item is PosItem => !!item));

  return (
    <div className="flex flex-col gap-6">
      <section className="no-print flex flex-col gap-4 rounded-card border border-line bg-surface p-5">
        <div className="flex flex-wrap gap-3">
          {branches.length > 1 ? (
            <Select aria-label="Branch" value={branchId} onChange={(event) => setBranchId(event.target.value)} className="w-auto">
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </Select>
          ) : null}
          <Input aria-label="Find an item" placeholder="Find an item to label" value={query} onChange={(event) => setQuery(event.target.value)} className="max-w-sm" />
          <Select aria-label="Layout" value={layout} onChange={(event) => setLayout(event.target.value as Layout)} className="w-auto">
            {(Object.keys(LAYOUTS) as Layout[]).map((key) => (
              <option key={key} value={key}>
                {LAYOUTS[key].label}
              </option>
            ))}
          </Select>
          <Button disabled={labels.length === 0} onClick={() => window.print()}>
            <Printer size={16} /> Print {labels.length} labels
          </Button>
        </div>
        {matches.length ? (
          <ul className="flex flex-col divide-y divide-line rounded-control border border-line">
            {matches.map((item) => (
              <li key={item.listingId}>
                <button
                  type="button"
                  className="flex w-full justify-between px-3 py-2 text-left hover:bg-brand-50"
                  onClick={() => {
                    setPicked((current) => (current.some((row) => row.listingId === item.listingId) ? current : [...current, { listingId: item.listingId, count: layout === "A4" ? 3 : 1 }]));
                    setQuery("");
                  }}
                >
                  <span>
                    <span className="font-semibold">{item.productName}</span> <span className="text-xs text-ink-500">{item.variantLabel}</span>
                  </span>
                  <span className="text-xs text-ink-500">{item.codes[0] && item.codes[0] !== item.sku ? item.codes[0] : "no barcode"}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {picked.length ? (
          <ul className="flex flex-col divide-y divide-line">
            {picked.map((row) => {
              const item = byId.get(row.listingId);
              const hasCode = !!item && item.codes.some((code) => code !== item.sku);
              return (
                <li key={row.listingId} className="flex flex-wrap items-center justify-between gap-3 py-2">
                  <span className="font-semibold">
                    {item?.productName} <span className="text-xs text-ink-500">{item?.variantLabel}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    {!hasCode && item ? (
                      <Button size="sm" variant="outline" onClick={() => void makeCode(item)}>
                        Make a shop barcode
                      </Button>
                    ) : null}
                    <Input
                      aria-label="Labels"
                      inputMode="numeric"
                      className="h-9 w-20"
                      value={row.count}
                      onChange={(event) => setPicked((current) => current.map((entry) => (entry.listingId === row.listingId ? { ...entry, count: Math.min(200, Number(event.target.value.replace(/\D/g, "")) || 0) } : entry)))}
                    />
                    <Button size="sm" variant="ghost" aria-label="Remove" onClick={() => setPicked((current) => current.filter((entry) => entry.listingId !== row.listingId))}>
                      <Trash2 size={14} />
                    </Button>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-ink-500">Find items above. Loose goods print their price per kg.</p>
        )}
      </section>

      <div id="labels" className={LAYOUTS[layout].sheet}>
        <style>{`@media print { body * { visibility: hidden; } #labels, #labels * { visibility: visible; } #labels { position: absolute; left: 0; top: 0; } @page { margin: ${layout === "A4" ? "8mm" : "0"}; } }`}</style>
        {labels.map((item, index) => {
          const code = item.codes.find((value) => value !== item.sku) ?? item.sku;
          return (
            <div key={`${item.listingId}-${index}`} className={`flex flex-col justify-between overflow-hidden rounded-sm border border-line p-[1.5mm] text-ink-900 ${LAYOUTS[layout].label_}`}>
              <p className="line-clamp-2 text-[9px] leading-tight font-semibold">
                {item.productName} {item.variantLabel !== "Default" ? item.variantLabel : ""}
              </p>
              <p className="text-[11px] font-extrabold">
                {formatINR(item.price)}
                {item.unit === "WEIGHT" ? "/kg" : ""}
                {item.mrp > item.price ? <span className="ml-1 text-[8px] font-normal text-ink-500 line-through">MRP {formatINR(item.mrp)}</span> : null}
              </p>
              <Barcode code={code} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
