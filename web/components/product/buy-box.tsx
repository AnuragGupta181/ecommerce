"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, Heart, Share2, Store, Undo2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAddToBasket } from "@/components/cart/use-add-to-basket";
import { PriceTag } from "@/components/market/price-tag";
import { useLiveInterval } from "@/hooks/use-live-interval";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useToggleWishlist } from "@/hooks/use-wishlist";
import { limitedOfferNote } from "@/lib/batch-pricing";
import { api } from "@/lib/client/api";
import { addRecentlyViewed } from "@/lib/client/recently-viewed";
import { formatINR } from "@/lib/format";
import { listingHref } from "@/lib/listing";
import { OFFER_LABEL, buyNowHref, selectOffer, shopMeta } from "@/lib/product";
import { ruleText } from "@/lib/returns";
import type { ProductDetail } from "@/lib/types";

/**
 * Everything the shopper decides on the product page: option, shop, basket or buy now.
 * Starts from the server render and polls while visible, because stock and shop hours move.
 */
export function BuyBox({ initial }: { initial: ProductDetail }) {
  const refetchInterval = useLiveInterval();
  const { data: product } = useQuery({
    queryKey: ["product", initial.slug],
    queryFn: () => api.get<ProductDetail>(`/products/${initial.slug}`),
    initialData: initial,
    refetchInterval,
  });
  const [variantId, setVariantId] = useState<string>();
  const [listingId, setListingId] = useState<string>();
  const [added, setAdded] = useState(false);
  const { guard } = useRequireAuth();
  const router = useRouter();
  const toggleWishlist = useToggleWishlist();
  const { addToBasket, isPending, dialog } = useAddToBasket();
  const selection = selectOffer(product, variantId, listingId);
  const { variant, offer } = selection;
  const offers = variant?.offers;
  const note = limitedOfferNote(offer);
  const returns = offer?.returns ?? product.returns;

  useEffect(() => addRecentlyViewed(product.id), [product.id]);

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: product.name, text: `${product.name} on GroLo`, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success("Link copied");
      }
    } catch {
      // The shopper closed the share sheet.
    }
  };

  return (
    <div className="space-y-4">
      <div>
        {product.brand && (
          <Link href={listingHref({ brand: product.brand.slug }, product.brand.name)} className="inline-flex min-h-11 items-center text-sm font-semibold text-awning-deep hover:underline">
            {product.brand.name}
          </Link>
        )}
        <h1 className="font-display text-2xl leading-tight font-bold text-ink sm:text-3xl">{product.name}</h1>
        {product.rating.count > 0 && (
          <a href="#reviews" className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-ink-soft hover:underline">
            <Image src="/icons/star-icons8.png" alt="" aria-hidden width={16} height={16} className="size-4" />
            <span>
              {product.rating.average.toFixed(1)} · {product.rating.count} {product.rating.count === 1 ? "rating" : "ratings"}
            </span>
          </a>
        )}
      </div>

      <div aria-live="polite">
        {selection.shown && <PriceTag price={selection.shown.price} mrp={selection.shown.mrp} discountPercent={selection.discountPercent} size="lg" />}
        <p className="mt-1.5 text-sm text-ink-soft">Inclusive of all taxes. Final price is confirmed at checkout.</p>
        {note && <p className="mt-1 font-semibold text-ink-soft">{note}</p>}
        {selection.unavailableReason && <p className="mt-1 font-semibold text-danger">{selection.unavailableReason}</p>}
        {selection.lowStock && <p className="mt-1 font-semibold text-awning-deep">Only {selection.lowStock} left</p>}
      </div>

      {product.variants.length > 1 && (
        <fieldset>
          <legend className="mb-1.5 font-display text-base font-bold text-ink">Options</legend>
          <div className="flex flex-wrap gap-2">
            {product.variants.map((v) => (
              <label key={v.id} className="has-[:checked]:border-awning has-[:checked]:bg-awning has-[:checked]:text-awning-ink has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-awning flex min-h-11 items-center rounded-full border border-line bg-surface px-4 text-sm font-semibold text-ink">
                <input
                  type="radio"
                  name="variant"
                  value={v.id}
                  checked={v.id === variant?.id}
                  onChange={() => {
                    setVariantId(v.id);
                    setListingId(undefined);
                    setAdded(false);
                  }}
                  className="sr-only"
                />
                {v.label}
                {!v.inStock && <span className="ml-1 font-normal opacity-80">(sold out)</span>}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {offers && (
        <fieldset>
          <legend className="mb-1.5 font-display text-base font-bold text-ink">{offers.length > 1 ? `Sold by ${offers.length} shops` : "Sold by"}</legend>
          {offers.length === 0 ? (
            <p className="text-ink-soft">No shop near you sells this right now.</p>
          ) : (
            <ul className="space-y-2">
              {offers.map((o) => {
                const buyable = o.label === "AVAILABLE";
                const selected = o.listingId === offer?.listingId;
                return (
                  <li key={o.listingId} className="flex items-stretch gap-2">
                    <label
                      className={`flex min-h-14 flex-1 items-center gap-3 rounded-xl border px-3 py-2 ${selected ? "border-awning bg-page" : "border-line bg-surface"} ${buyable ? "" : "opacity-75"} has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-awning`}
                    >
                      <input
                        type="radio"
                        name="shop"
                        value={o.listingId}
                        checked={selected}
                        disabled={!buyable}
                        onChange={() => {
                          setListingId(o.listingId);
                          setAdded(false);
                        }}
                        className="sr-only"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{o.shop.vendorName}</span>
                        <span className="block text-sm text-ink-soft">{shopMeta(o.shop)}</span>
                        {o.shop.statusMessage && o.label === "CLOSED" && <span className="block text-sm text-ink-soft">{o.shop.statusMessage}</span>}
                      </span>
                      <span className="text-right">
                        <span className="block font-display text-lg font-bold">{formatINR(o.price)}</span>
                        <span className={`text-sm font-semibold ${buyable ? "text-leaf" : "text-danger"}`}>{OFFER_LABEL[o.label]}</span>
                      </span>
                      {selected && <Check aria-hidden className="size-5 shrink-0 text-awning" />}
                    </label>
                    <Link
                      href={`/shop/${o.shop.vendorSlug}`}
                      aria-label={`Visit ${o.shop.vendorName}`}
                      className="grid w-12 shrink-0 place-items-center rounded-xl border border-line bg-surface text-ink-soft hover:border-awning"
                    >
                      <Store aria-hidden className="size-5" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </fieldset>
      )}

      {returns && (
        <p className="flex items-start gap-2 text-sm text-ink-soft">
          <Undo2 aria-hidden className="mt-0.5 size-4 shrink-0 text-awning" />
          <span>
            {ruleText(returns)}.{" "}
            <Link href="/returns" className="inline-flex min-h-6 items-center font-semibold text-awning-deep underline underline-offset-2">
              How returns work
            </Link>
          </span>
        </p>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={!selection.buyable || isPending}
          aria-busy={isPending}
          onClick={() => {
            if (added) return router.push("/cart");
            if (!variant) return;
            addToBasket({ variantId: variant.id, quantity: 1, branchId: offer?.shop.branchId }, product.name, () => setAdded(true));
          }}
          className="min-h-12 rounded-xl bg-awning px-4 font-display text-base font-bold text-awning-ink hover:bg-awning-deep disabled:opacity-50"
        >
          {isPending ? "Adding…" : added ? "Go to basket" : "Add to basket"}
        </button>
        <button
          type="button"
          disabled={!selection.buyable}
          onClick={() => variant && guard(() => router.push(buyNowHref(variant.id, offer?.shop.branchId)))}
          className="min-h-12 rounded-xl border-2 border-awning bg-surface px-4 font-display text-base font-bold text-awning-deep hover:bg-cream disabled:opacity-50"
        >
          Buy now
        </button>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          aria-pressed={product.isWishlisted}
          disabled={toggleWishlist.isPending}
          onClick={() =>
            guard(
              () => toggleWishlist.mutate({ productId: product.id, add: !product.isWishlisted }),
              { kind: "wishlist", productId: product.id },
            )
          }
          className="flex min-h-11 items-center gap-2 rounded-xl px-3 font-semibold text-ink hover:bg-cream"
        >
          <Heart aria-hidden className="size-5" fill={product.isWishlisted ? "var(--color-danger)" : "none"} color={product.isWishlisted ? "var(--color-danger)" : "currentColor"} />
          {product.isWishlisted ? "Saved" : "Save to wishlist"}
        </button>
        <button type="button" onClick={share} className="flex min-h-11 items-center gap-2 rounded-xl px-3 font-semibold text-ink hover:bg-cream">
          <Share2 aria-hidden className="size-5" /> Share
        </button>
      </div>
      {dialog}
    </div>
  );
}
