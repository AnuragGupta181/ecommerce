"use client";

import { Heart, Star } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useAddToBasket } from "@/components/cart/use-add-to-basket";
import { PriceTag } from "@/components/market/price-tag";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useToggleWishlist } from "@/hooks/use-wishlist";
import { formatINR } from "@/lib/format";
import { formatDistance } from "@/lib/geo";
import type { OfferLabel, ProductCard } from "@/lib/types";

const SHOP_STATE: Record<OfferLabel, string | null> = { AVAILABLE: null, CLOSED: "closed now", OUT_OF_STOCK: "out of stock", TOO_FAR: "too far" };

/**
 * Seed products without a photo use a placehold.co tile in the old yellow. Under the blue theme
 * preview it is redrawn light blue with navy text; real photos pass through unchanged.
 */
function themedPlaceholder(url: string): string {
  return url.startsWith("https://placehold.co/") ? url.replace("/FFC727/1C1A14/", "/DCEAF7/0B3D6B/") : url;
}

/** Can this card add straight to the basket, or does the shopper need the product page first? */
export function quickAddVariant(product: ProductCard): string | null {
  if (!product.inStock || !product.defaultVariantId || product.variantCount > 1) return null;
  if (product.shop && product.shop.label !== "AVAILABLE") return null;
  return product.defaultVariantId;
}

/**
 * A product as a wooden crate on the stall shelf. `compact` is the slimmer white card the home
 * page uses, so two fit side by side on a phone.
 */
export function ProductCrate({ product, index = 0, priority = false, compact = false }: { product: ProductCard; index?: number; priority?: boolean; compact?: boolean }) {
  const { guard } = useRequireAuth();
  const toggle = useToggleWishlist();
  const { addToBasket, isPending, dialog } = useAddToBasket();
  const variantId = quickAddVariant(product);
  const href = `/product/${product.slug}`;
  const shopLine = product.shop
    ? [product.shop.vendorName, formatDistance(product.shop.distanceKm), SHOP_STATE[product.shop.label]].filter(Boolean).join(" · ") +
      (product.shopCount && product.shopCount > 1 ? ` +${product.shopCount - 1} more` : "")
    : null;

  return (
    <article
      data-testid="product-crate"
      className={
        compact
          ? "group relative flex h-full min-w-0 flex-col rounded-xl border border-line bg-surface p-1.5 transition-shadow duration-200 hover:shadow-crate"
          : "group relative flex h-full min-w-0 flex-col rounded-2xl border-2 border-wood-dark bg-wood p-2 shadow-crate transition-transform duration-200 motion-safe:hover:-translate-y-1 sm:p-2.5"
      }
    >
      <Link href={href} className={`block overflow-hidden focus-visible:outline-offset-4 ${compact ? "rounded-lg bg-page" : "rounded-xl border border-wood-light bg-surface"}`}>
        <div className={`relative ${compact ? "aspect-[6/5]" : "aspect-square"}`}>
          {product.imageUrl ? (
            <Image
              src={compact ? themedPlaceholder(product.imageUrl) : product.imageUrl}
              alt=""
              fill
              priority={priority}
              sizes="(min-width: 1280px) 220px, (min-width: 768px) 30vw, 45vw"
              className={compact ? "object-contain p-1.5" : "object-contain p-2"}
            />
          ) : (
            <div className="grid h-full place-items-center font-display text-3xl text-wood-light" aria-hidden>
              {product.name.slice(0, 1)}
            </div>
          )}
          {!product.inStock && <span className="absolute bottom-2 left-2 rounded-md bg-danger px-2 py-0.5 text-xs font-semibold text-awning-ink">Out of stock</span>}
        </div>
        <span className="sr-only">{product.name}</span>
      </Link>

      <button
        type="button"
        aria-label={product.isWishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
        aria-pressed={product.isWishlisted}
        disabled={toggle.isPending}
        onClick={() => guard(() => toggle.mutate({ productId: product.id, add: !product.isWishlisted }), { kind: "wishlist", productId: product.id })}
        className={`absolute grid place-items-center rounded-full bg-surface/95 text-ink-soft shadow-crate hover:text-danger ${compact ? "top-2 right-2 size-9" : "top-3.5 right-3.5 size-11"}`}
      >
        <Heart aria-hidden className={compact ? "size-4" : "size-5"} fill={product.isWishlisted ? "currentColor" : "none"} color={product.isWishlisted ? "var(--color-danger)" : "currentColor"} />
      </button>

      <div className={`flex flex-1 flex-col px-0.5 ${compact ? "mt-1.5 gap-1 text-ink" : "mt-2 gap-1.5 text-on-wood"}`}>
        {product.brand && !compact && <p className="truncate text-xs font-medium tracking-wide uppercase">{product.brand}</p>}
        <h3 className={`line-clamp-2 min-h-[2.6em] leading-tight font-semibold ${compact ? "text-sm" : "text-[0.95rem]"}`}>
          <Link href={href} className="hover:underline">
            {product.name}
          </Link>
        </h3>
        {product.ratingCount > 0 && (
          <p className="flex items-center gap-1 text-xs">
            {compact ? (
              <Image src="/icons/star-icons8.png" alt="" aria-hidden width={14} height={14} className="size-3.5" />
            ) : (
              <Star aria-hidden className="size-3.5" fill="currentColor" />
            )}
            <span>
              {product.ratingAvg.toFixed(1)} <span>({product.ratingCount})</span>
              <span className="sr-only"> ratings</span>
            </span>
          </p>
        )}
        {/* On wood, muted and green text would fail contrast; the cream ink passes (5.4:1). */}
        {compact ? (
          <p className="flex flex-wrap items-baseline gap-x-1.5 leading-tight">
            <span className="font-display text-base font-bold text-ink">
              <span className="sr-only">Price </span>
              {formatINR(product.price)}
            </span>
            {product.mrp > product.price && (
              <span className="text-xs text-muted">
                <span className="sr-only">MRP </span>
                <s>{formatINR(product.mrp)}</s>
                {product.discountPercent ? <span className="ml-1 font-semibold text-leaf">{product.discountPercent}% off</span> : null}
              </span>
            )}
          </p>
        ) : (
          <div className="[&_.text-leaf]:text-on-wood [&_.text-muted]:text-on-wood">
            <PriceTag price={product.price} mrp={product.mrp} discountPercent={product.discountPercent} index={index} />
          </div>
        )}
        {shopLine && <p className={`truncate text-xs ${compact ? "text-ink-soft" : ""}`}>{shopLine}</p>}

        <div className={`mt-auto ${compact ? "pt-1" : "pt-1.5"}`}>
          {variantId ? (
            <button
              type="button"
              disabled={isPending}
              aria-busy={isPending}
              onClick={() => addToBasket({ variantId, quantity: 1 }, product.name)}
              className={
                compact
                  ? "min-h-9 w-full rounded-lg bg-awning px-2 text-sm font-semibold text-awning-ink hover:bg-awning-deep disabled:opacity-70"
                  : "min-h-11 w-full rounded-xl bg-cream-strong px-3 font-semibold text-wood-dark hover:bg-surface disabled:opacity-70"
              }
            >
              {isPending ? "Adding…" : "Add to basket"}
              <span className="sr-only">: {product.name}</span>
            </button>
          ) : (
            <Link
              href={href}
              className={
                compact
                  ? "grid min-h-9 w-full place-items-center rounded-lg border border-awning px-2 text-sm font-semibold text-awning-deep hover:bg-cream"
                  : "grid min-h-11 w-full place-items-center rounded-xl border-2 border-cream-strong px-3 font-semibold text-on-wood hover:bg-wood-dark"
              }
            >
              {product.inStock && product.variantCount > 1 ? "Choose options" : "View details"}
              <span className="sr-only">: {product.name}</span>
            </Link>
          )}
        </div>
      </div>
      {dialog}
    </article>
  );
}
