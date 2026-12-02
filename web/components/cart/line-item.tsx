"use client";

import { Minus, Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { toast } from "sonner";
import { useRemoveCartItem, useSaveForLater, useUpdateCartItem } from "@/hooks/use-cart";
import { errorMessage } from "@/lib/api-error";
import { tierBreakdown } from "@/lib/batch-pricing";
import { variantLabel } from "@/lib/variant";
import { formatINR } from "@/lib/format";
import type { CartLine } from "@/lib/types";

function QuantityStepper({ name, value, max, disabled, onChange }: { name: string; value: number; max: number; disabled: boolean; onChange: (value: number) => void }) {
  const button = "grid size-11 place-items-center rounded-xl text-awning hover:bg-cream disabled:opacity-40";
  return (
    <div role="group" aria-label={`Quantity of ${name}`} className="inline-flex items-center rounded-xl border border-line bg-surface">
      <button type="button" aria-label={`One fewer ${name}`} disabled={disabled || value <= 1} onClick={() => onChange(value - 1)} className={button}>
        <Minus aria-hidden className="size-4" />
      </button>
      <output aria-live="polite" className="min-w-8 text-center font-display text-base font-bold">
        {value}
      </output>
      <button type="button" aria-label={`One more ${name}`} disabled={disabled || value >= max} onClick={() => onChange(value + 1)} className={button}>
        <Plus aria-hidden className="size-4" />
      </button>
    </div>
  );
}

export function LineItem({ line }: { line: CartLine }) {
  const update = useUpdateCartItem();
  const remove = useRemoveCartItem();
  const saveForLater = useSaveForLater();
  const busy = update.isPending || remove.isPending || saveForLater.isPending;
  const discount = line.lineMrp > line.lineTotal ? Math.round(((line.lineMrp - line.lineTotal) / line.lineMrp) * 100) : 0;
  const breakdown = tierBreakdown(line.tiers);
  const onError = (error: unknown) => toast.error("Couldn't update your basket", { description: errorMessage(error) });

  return (
    <li data-testid="basket-line" aria-busy={busy} className={`rounded-xl border p-3 sm:p-4 ${line.available ? "border-line bg-surface" : "border-danger bg-surface"} ${busy ? "opacity-70" : ""}`}>
      <div className="flex gap-3">
        <Link href={`/product/${line.product.slug}`} className="relative size-20 shrink-0 overflow-hidden rounded-xl border border-line bg-page sm:size-24">
          {line.product.imageUrl && <Image src={line.product.imageUrl} alt="" fill sizes="96px" className="object-contain p-1" />}
          <span className="sr-only">{line.product.name}</span>
        </Link>
        <div className="min-w-0 flex-1">
          {line.product.brand && <p className="text-xs font-medium tracking-wide text-muted uppercase">{line.product.brand}</p>}
          <Link href={`/product/${line.product.slug}`} className="line-clamp-2 font-semibold text-ink hover:underline">
            {line.product.name}
          </Link>
          {variantLabel(line.variant.label) && <p className="text-sm text-muted">{variantLabel(line.variant.label)}</p>}
          <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
            <span className="font-display text-lg font-bold text-ink">{formatINR(line.lineTotal)}</span>
            {discount > 0 && (
              <>
                <s className="text-sm text-muted">{formatINR(line.lineMrp)}</s>
                <span className="text-sm font-semibold text-leaf">{discount}% off</span>
              </>
            )}
          </p>
          {breakdown && <p className="text-sm text-muted">{breakdown}</p>}
          {!line.available && <p className="mt-1 text-sm font-semibold text-danger">{line.unavailableReason ?? "Currently unavailable"}</p>}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <QuantityStepper
          name={line.product.name}
          value={line.quantity}
          max={Math.max(line.maxQuantity, 1)}
          disabled={busy || !line.available}
          onChange={(quantity) => update.mutate({ id: line.id, quantity }, { onError })}
        />
        <div className="flex gap-1">
          <button type="button" disabled={busy} onClick={() => saveForLater.mutate(line.id, { onError, onSuccess: () => toast.success("Moved to your wishlist") })} className="min-h-11 rounded-xl px-3 font-semibold text-ink-soft hover:bg-cream">
            Save for later
          </button>
          <button type="button" disabled={busy} onClick={() => remove.mutate(line.id, { onError })} className="min-h-11 rounded-xl px-3 font-semibold text-danger hover:bg-cream">
            Remove<span className="sr-only"> {line.product.name}</span>
          </button>
        </div>
      </div>
    </li>
  );
}
