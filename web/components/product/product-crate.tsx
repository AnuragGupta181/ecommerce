"use client";

import { Heart } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useAddToBasket } from "@/components/cart/use-add-to-basket";
import { PriceTag } from "@/components/market/price-tag";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useToggleWishlist } from "@/hooks/use-wishlist";
import { formatDistance } from "@/lib/geo";
import type { OfferLabel, ProductCard } from "@/lib/types";

const SHOP_STATE: Record<OfferLabel, string | null> = { AVAILABLE: null, CLOSED: "closed now", OUT_OF_STOCK: "out of stock", TOO_FAR: "too far" };

/** Can this card add straight to the basket, or does the shopper need the product page first? */
export function quickAddVariant(product: ProductCard): string | null {
  if (!product.inStock || !product.defaultVariantId || product.variantCount > 1) return null;
  if (product.shop && product.shop.label !== "AVAILABLE") return null;
  return product.defaultVariantId;
}

/**
 * One product card for every grid: white, thin line border, photo on top, rating, price and a
 * navy action. `compact` is accepted for the home rails and no longer changes anything, since
 * every card is now the compact one.
 */
export function ProductCrate({
  product,
  priority = false,
  eager = priority,
}: {
  product: ProductCard;
  index?: number;
  /** Fetch first: the one or two photos most likely to be the largest paint. */
  priority?: boolean;
  /** In the first row on screen: never lazy, or a later card can become a lazy LCP image. */
  eager?: boolean;
  compact?: boolean;
}) {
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
    <article data-testid="product-crate" className="group relative flex h-full min-w-0 flex-col rounded-xl border border-line bg-surface p-1.5 transition-shadow duration-200 hover:shadow-crate">
      <Link href={href} className="block overflow-hidden rounded-lg bg-page focus-visible:outline-offset-4">
        <div className="relative aspect-[6/5]">
          {product.imageUrl ? (
            <Image
              src={product.imageUrl}
              alt=""
              fill
              loading={eager ? "eager" : "lazy"}
              fetchPriority={priority ? "high" : "auto"}
              sizes="(min-width: 1280px) 220px, (min-width: 768px) 30vw, 45vw"
              className="object-contain p-1.5"
            />
          ) : (
            <div className="grid h-full place-items-center font-display text-3xl text-wood-light" aria-hidden>
              {product.name.slice(0, 1)}
            </div>
          )}
          {!product.inStock && <span className="absolute bottom-1.5 left-1.5 rounded-md bg-danger px-2 py-0.5 text-xs font-semibold text-awning-ink">Out of stock</span>}
        </div>
        <span className="sr-only">{product.name}</span>
      </Link>

      <button
        type="button"
        aria-label={product.isWishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
        aria-pressed={product.isWishlisted}
        disabled={toggle.isPending}
        onClick={() => guard(() => toggle.mutate({ productId: product.id, add: !product.isWishlisted }), { kind: "wishlist", productId: product.id })}
        className="absolute top-2 right-2 grid size-11 place-items-center rounded-full bg-surface/95 text-ink-soft shadow-crate hover:text-danger"
      >
        <Heart aria-hidden className="size-4" fill={product.isWishlisted ? "currentColor" : "none"} color={product.isWishlisted ? "var(--color-danger)" : "currentColor"} />
      </button>

      <div className="mt-1.5 flex flex-1 flex-col gap-1 px-0.5 text-ink">
        <h3 className="text-sm leading-tight font-semibold">
          {/* Block-level with two lines reserved, so the name is a full-size tap target (WCAG 2.5.8). */}
          <Link href={href} className="line-clamp-2 min-h-[2.6em] hover:underline">
            {product.name}
          </Link>
        </h3>
        {product.ratingCount > 0 && (
          <p className="flex items-center gap-1 text-xs text-ink-soft">
            <Image src="/icons/star-icons8.png" alt="" aria-hidden width={14} height={14} className="size-3.5" />
            <span>
              {product.ratingAvg.toFixed(1)} <span>({product.ratingCount})</span>
              <span className="sr-only"> ratings</span>
            </span>
          </p>
        )}
        <PriceTag price={product.price} mrp={product.mrp} discountPercent={product.discountPercent} size="sm" />
        {shopLine && <p className="truncate text-xs text-ink-soft">{shopLine}</p>}

        <div className="mt-auto pt-1">
          {variantId ? (
            <button
              type="button"
              disabled={isPending}
              aria-busy={isPending}
              onClick={() => addToBasket({ variantId, quantity: 1 }, product.name)}
              className="min-h-11 w-full rounded-lg bg-awning px-2 text-sm font-semibold text-awning-ink hover:bg-awning-deep disabled:opacity-70"
            >
              {isPending ? "Adding…" : "Add to basket"}
              <span className="sr-only">: {product.name}</span>
            </button>
          ) : (
            <Link href={href} className="grid min-h-11 w-full place-items-center rounded-lg border border-awning px-2 text-sm font-semibold text-awning-deep hover:bg-cream">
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
