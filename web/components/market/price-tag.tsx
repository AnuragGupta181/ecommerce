import { formatINR } from "@/lib/format";

const PRICE_SIZE = { sm: "text-base", md: "text-lg", lg: "text-3xl" } as const;

/**
 * Price block: bold price, struck MRP and the green discount. Prices are server paise; MRP and
 * discount show only when the server says the price is actually lower. `index` is kept for the
 * callers that still pass it (the old pinned-tag tilt) and has no effect.
 */
export function PriceTag({ price, mrp, discountPercent, size = "md" }: { price: number; mrp?: number; discountPercent?: number; index?: number; size?: keyof typeof PRICE_SIZE }) {
  const discounted = mrp !== undefined && mrp > price;
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 leading-tight">
      <span data-testid="product-price" className={`font-display font-bold text-ink ${PRICE_SIZE[size]}`}>
        <span className="sr-only">Price </span>
        {formatINR(price)}
      </span>
      {discounted && (
        <span className={`text-muted ${size === "lg" ? "text-base" : "text-xs"}`}>
          <span className="sr-only">MRP </span>
          <s>{formatINR(mrp)}</s>
          {discountPercent ? <span className="ml-1.5 font-semibold text-leaf">{discountPercent}% off</span> : null}
        </span>
      )}
    </p>
  );
}
