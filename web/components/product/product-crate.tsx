"use client";

import { Heart, Star } from "lucide-react";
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

/** A product as a wooden crate on the stall shelf. */
export function ProductCrate({ product, index = 0, priority = false }: { product: ProductCard; index?: number; priority?: boolean }) {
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
      className="group relative flex h-full min-w-0 flex-col rounded-2xl border-2 border-wood-dark bg-wood p-2 shadow-crate transition-transform duration-200 motion-safe:hover:-translate-y-1 sm:p-2.5"
    >
      <Link href={href} className="block overflow-hidden rounded-xl border border-wood-light bg-surface focus-visible:outline-offset-4">
        <div className="relative aspect-square">
          {product.imageUrl ? (
            <Image
              src={product.imageUrl}
              alt=""
              fill
              priority={priority}
              sizes="(min-width: 1280px) 220px, (min-width: 768px) 30vw, 45vw"
              className="object-contain p-2"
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
        className="absolute top-3.5 right-3.5 grid size-11 place-items-center rounded-full bg-surface/95 text-ink-soft shadow-crate hover:text-danger"
      >
        <Heart aria-hidden className="size-5" fill={product.isWishlisted ? "currentColor" : "none"} color={product.isWishlisted ? "var(--color-danger)" : "currentColor"} />
      </button>

      <div className="mt-2 flex flex-1 flex-col gap-1.5 px-0.5 text-on-wood">
        {product.brand && <p className="truncate text-xs font-medium tracking-wide uppercase">{product.brand}</p>}
        <h3 className="line-clamp-2 min-h-[2.6em] text-[0.95rem] leading-tight font-semibold">
          <Link href={href} className="hover:underline">
            {product.name}
          </Link>
        </h3>
        {product.ratingCount > 0 && (
          <p className="flex items-center gap-1 text-xs">
            <Star aria-hidden className="size-3.5" fill="currentColor" />
            <span>
              {product.ratingAvg.toFixed(1)} <span>({product.ratingCount})</span>
              <span className="sr-only"> ratings</span>
            </span>
          </p>
        )}
        {/* On wood, muted and green text would fail contrast; the cream ink passes (5.4:1). */}
        <div className="[&_.text-leaf]:text-on-wood [&_.text-muted]:text-on-wood">
          <PriceTag price={product.price} mrp={product.mrp} discountPercent={product.discountPercent} index={index} />
        </div>
        {shopLine && <p className="truncate text-xs">{shopLine}</p>}

        <div className="mt-auto pt-1.5">
          {variantId ? (
            <button
              type="button"
              disabled={isPending}
              aria-busy={isPending}
              onClick={() => addToBasket({ variantId, quantity: 1 }, product.name)}
              className="min-h-11 w-full rounded-xl bg-cream-strong px-3 font-semibold text-wood-dark hover:bg-surface disabled:opacity-70"
            >
              {isPending ? "Adding…" : "Add to basket"}
              <span className="sr-only">: {product.name}</span>
            </button>
          ) : (
            <Link href={href} className="grid min-h-11 w-full place-items-center rounded-xl border-2 border-cream-strong px-3 font-semibold text-on-wood hover:bg-wood-dark">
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
