"use client";

import { ShoppingBasket } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { EmptyShelf } from "@/components/listing/product-grid";
import { ErrorBoard } from "@/components/ui/error-board";
import { useCart } from "@/hooks/use-cart";
import { errorMessage } from "@/lib/api-error";
import { LineItem } from "./line-item";
import { PayBar, payButtonClass } from "./pay-bar";
import { PriceDetails } from "./price-details";
import { SavingsOptions } from "./savings-options";
import { ShopHeader } from "./shop-header";

export function checkoutHref(coupon: string | undefined, useCoins: boolean): string {
  const params = new URLSearchParams();
  if (coupon) params.set("coupon", coupon);
  if (useCoins) params.set("useCoins", "1");
  const search = params.toString();
  return `/checkout${search ? `?${search}` : ""}`;
}

/** The app's cart tab: one shop's basket, priced by the server for this shopper and place. */
export function Basket() {
  const [coupon, setCoupon] = useState<string>();
  const [useCoins, setUseCoins] = useState(false);
  const cart = useCart({ coupon, useCoins });

  if (cart.isPending) return <div role="status" aria-busy="true" aria-label="Loading your basket" className="h-96 animate-pulse rounded-xl bg-cream" />;
  if (cart.isError) return <ErrorBoard title="Your basket is out of reach" message={errorMessage(cart.error)} />;

  const { items, summary, shop, deliverable } = cart.data;
  if (items.length === 0) {
    return (
      <EmptyShelf doodle="emptyBasket" title="Your basket is empty" message="Add items you like and they'll show up here.">
        <Link href="/" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-awning px-5 font-semibold text-awning-ink hover:bg-awning-deep">
          <ShoppingBasket aria-hidden className="size-5" /> Start shopping
        </Link>
      </EmptyShelf>
    );
  }

  const blocked = items.some((line) => !line.available) || !deliverable;
  const label = !deliverable ? "Shop can't deliver now" : blocked ? "Remove unavailable items" : "Checkout";

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <div className="space-y-3">
        {shop && <ShopHeader shop={shop} deliverable={deliverable} />}
        <ul aria-label="Items in your basket" className="space-y-3">
          {items.map((line) => (
            <LineItem key={line.id} line={line} />
          ))}
        </ul>
      </div>
      <aside aria-label="Order summary" className="space-y-3 lg:sticky lg:top-36">
        <SavingsOptions summary={summary} coupon={coupon} useCoins={useCoins} onCoupon={setCoupon} onToggleCoins={setUseCoins} />
        <PriceDetails summary={summary} />
        <PayBar payable={summary.payable} savings={summary.totalSavings}>
          {blocked ? (
            <span role="link" aria-disabled="true" className={payButtonClass}>
              {label}
            </span>
          ) : (
            <Link href={checkoutHref(coupon && !summary.couponError ? coupon : undefined, useCoins)} className={payButtonClass}>
              {label}
            </Link>
          )}
        </PayBar>
      </aside>
    </div>
  );
}
