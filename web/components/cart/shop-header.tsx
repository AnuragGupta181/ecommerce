"use client";

import { ArrowLeftRight, Check, Store } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { useCartShops, useSwitchShop } from "@/hooks/use-cart";
import { errorMessage } from "@/lib/api-error";
import { formatINR } from "@/lib/format";
import { OFFER_LABEL, shopLabel, shopMeta } from "@/lib/product";
import type { Shop } from "@/lib/types";

/** A basket is one shop's order. Show which, warn when it can't deliver, and offer shops that stock the same items. */
export function ShopHeader({ shop, deliverable }: { shop: Shop; deliverable: boolean }) {
  const [open, setOpen] = useState(false);
  const shops = useCartShops(open);
  const switchShop = useSwitchShop();
  const problem = !deliverable ? (shop.deliverable ? (shop.statusMessage ?? "This shop is closed right now.") : "This shop doesn't deliver to your location.") : null;
  const label = shopLabel(shop);

  return (
    <section aria-label="Shop" className={`rounded-2xl border-2 bg-surface ${problem ? "border-danger" : "border-line"}`}>
      <div aria-hidden className="awning-stripes h-2.5 rounded-t-[0.9rem] [--stripes:16]" />
      <div className="flex flex-wrap items-center gap-3 p-4">
        <Store aria-hidden className="size-5 shrink-0" />
        <Link href={`/shop/${shop.vendorSlug}`} className="min-w-[10rem] flex-1 hover:underline">
          <span className="block truncate font-display text-lg font-bold">{shop.vendorName}</span>
          <span className="block text-sm text-ink-soft">{shopMeta(shop)}</span>
        </Link>
        <span className={`rounded-full bg-cream px-2 py-0.5 text-sm font-semibold ${label === "AVAILABLE" ? "text-leaf" : "text-danger"}`}>{OFFER_LABEL[label]}</span>
        <button type="button" onClick={() => setOpen(true)} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-wood-dark px-3 font-semibold text-wood-dark hover:bg-cream sm:w-auto">
          <ArrowLeftRight aria-hidden className="size-4" /> Switch shop
        </button>
      </div>
      {problem && (
        <p role="alert" className="px-4 pb-4 text-sm font-semibold text-danger">
          {problem}
        </p>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Order from another shop" description="Items another shop doesn't stock stay in your basket but can't be ordered from it.">
        {shops.isPending && <p className="text-sm text-muted">Finding shops…</p>}
        {shops.data?.length === 0 && <p className="text-ink-soft">No other shop nearby stocks these items.</p>}
        <ul className="space-y-2">
          {shops.data?.map((option) => {
            const optionLabel = shopLabel(option);
            return (
              <li key={option.branchId}>
                <button
                  type="button"
                  aria-pressed={option.isCurrent}
                  disabled={switchShop.isPending}
                  onClick={() => {
                    if (option.isCurrent) return setOpen(false);
                    switchShop.mutate(option.branchId, {
                      onSuccess: () => {
                        setOpen(false);
                        toast.success(`Now ordering from ${option.vendorName}`);
                      },
                      onError: (error) => toast.error("Couldn't switch shop", { description: errorMessage(error) }),
                    });
                  }}
                  className="flex min-h-14 w-full items-center gap-3 rounded-xl border-2 border-line px-3 py-2 text-left hover:border-wood aria-pressed:border-awning-deep aria-pressed:bg-cream"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{option.vendorName}</span>
                    <span className="block text-sm text-ink-soft">
                      {option.availableItems} of {option.totalItems} items · {formatINR(option.itemsTotal)} · {shopMeta(option)}
                    </span>
                  </span>
                  <span className={`text-sm font-semibold ${optionLabel === "AVAILABLE" ? "text-leaf" : "text-danger"}`}>{OFFER_LABEL[optionLabel]}</span>
                  {option.isCurrent && <Check aria-hidden className="size-5 text-awning-deep" />}
                </button>
              </li>
            );
          })}
        </ul>
      </Modal>
    </section>
  );
}
