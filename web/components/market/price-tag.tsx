import { formatINR } from "@/lib/format";

/**
 * Chalkboard price tag. Prices are server paise; MRP and discount show only when the server
 * says the price is actually lower. Tilt alternates by `index` like tags pinned by hand.
 */
export function PriceTag({ price, mrp, discountPercent, index = 0, size = "md" }: { price: number; mrp?: number; discountPercent?: number; index?: number; size?: "md" | "lg" }) {
  const discounted = mrp !== undefined && mrp > price;
  const tilt = index % 2 === 0 ? "-rotate-3" : "rotate-3";
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span
        className={`inline-flex items-center rounded-lg bg-chalk font-display font-bold text-on-chalk shadow-crate transition-transform motion-safe:hover:rotate-0 ${tilt} ${size === "lg" ? "px-3 py-1.5 text-2xl" : "px-2.5 py-1 text-base"}`}
      >
        <span className="sr-only">Price </span>
        {formatINR(price)}
      </span>
      {discounted && (
        <span className="text-sm text-muted">
          <span className="sr-only">MRP </span>
          <s>{formatINR(mrp)}</s>
          {discountPercent ? <span className="ml-1.5 font-semibold text-leaf">{discountPercent}% off</span> : null}
        </span>
      )}
    </div>
  );
}
