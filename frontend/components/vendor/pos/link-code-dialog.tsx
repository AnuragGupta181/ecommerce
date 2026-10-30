"use client";

import { useMemo, useState } from "react";
import { linkCode } from "@/app/vendor/(portal)/pos/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import type { PosItem } from "@/lib/marketplace-types";
import { useAction } from "@/lib/use-action";

/** An unknown scan: pick the item it belongs to and the code is remembered for this shop. */
export function LinkCodeDialog({ code, branchId, catalog, onClose, onLinked }: { code: string | null; branchId: string; catalog: PosItem[]; onClose: () => void; onLinked: (item: PosItem) => void }) {
  const [query, setQuery] = useState("");
  const save = useAction();
  const matches = useMemo(() => {
    const text = query.trim().toLowerCase();
    return (text ? catalog.filter((item) => `${item.productName} ${item.variantLabel} ${item.sku}`.toLowerCase().includes(text)) : catalog).slice(0, 10);
  }, [catalog, query]);

  return (
    <Modal open={code !== null} onClose={onClose} title={`Unknown code ${code ?? ""}`}>
      <div className="flex flex-col gap-3">
        <p className="text-ink-700">Which item is this? The code is saved as this shop&apos;s barcode, so the next scan finds it.</p>
        <Input autoFocus placeholder="Search the item" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search the item" />
        <ul className="flex max-h-72 flex-col divide-y divide-line overflow-y-auto rounded-control border border-line">
          {matches.map((item) => (
            <li key={item.listingId} className="flex items-center justify-between gap-3 px-3 py-2">
              <span>
                <span className="font-semibold">{item.productName}</span>
                <span className="block text-xs text-ink-500">
                  {item.variantLabel} · {item.sku}
                </span>
              </span>
              <Button
                size="sm"
                variant="outline"
                pending={save.pending}
                onClick={() => save.run(() => linkCode({ branchId, listingId: item.listingId, code: code! }), { success: "Code linked", onSuccess: () => onLinked({ ...item, codes: [code!, ...item.codes] }) })}
              >
                Link
              </Button>
            </li>
          ))}
        </ul>
        <p className="text-xs text-ink-500">
          Not in your shop yet?{" "}
          <a href="/vendor/stock/new" target="_blank" rel="noreferrer" className="font-semibold text-brand-700 hover:underline">
            Create the product
          </a>{" "}
          and scan again.
        </p>
      </div>
    </Modal>
  );
}
