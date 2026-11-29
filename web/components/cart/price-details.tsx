import { formatINR } from "@/lib/format";
import type { PriceSummary } from "@/lib/types";

/** Every number here comes from the server; the web store never computes totals. */
export function PriceDetails({ summary, toPay }: { summary: PriceSummary; toPay?: { label: string; amount: number } }) {
  const rows: { label: string; value: string; saving?: boolean }[] = [
    { label: `Price (${summary.itemCount} item${summary.itemCount === 1 ? "" : "s"})`, value: formatINR(summary.itemsMrp) },
    { label: "Discount", value: `− ${formatINR(summary.mrpDiscount)}`, saving: true },
  ];
  if (summary.couponDiscount) rows.push({ label: `Coupon ${summary.couponCode ?? ""}`.trim(), value: `− ${formatINR(summary.couponDiscount)}`, saving: true });
  if (summary.coinsDiscount) rows.push({ label: `Coins (${summary.coinsUsed})`, value: `− ${formatINR(summary.coinsDiscount)}`, saving: true });
  rows.push({ label: "Delivery", value: summary.deliveryFee ? formatINR(summary.deliveryFee) : "FREE", saving: !summary.deliveryFee });

  return (
    <section aria-labelledby="price-details-title" className="rounded-2xl border-2 border-line bg-surface p-4">
      <h2 id="price-details-title" className="font-display text-lg font-bold">
        Price details
      </h2>
      <dl className="mt-2 space-y-1.5">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-3">
            <dt className="text-ink-soft">{row.label}</dt>
            <dd className={row.saving ? "font-semibold text-leaf" : ""}>{row.value}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-3 border-t-2 border-dashed border-line pt-2">
          <dt className="font-display text-lg font-bold">Total amount</dt>
          <dd className="font-display text-lg font-bold" data-testid="payable">
            {formatINR(summary.payable)}
          </dd>
        </div>
        {toPay && (
          <div className="flex justify-between gap-3">
            <dt className="font-semibold">{toPay.label}</dt>
            <dd className="font-semibold">{formatINR(toPay.amount)}</dd>
          </div>
        )}
      </dl>
      {summary.amountForFreeDelivery > 0 && <p className="mt-2 text-sm font-semibold text-awning-deep">Add {formatINR(summary.amountForFreeDelivery)} more for free delivery</p>}
      {summary.totalSavings > 0 && <p className="mt-2 rounded-lg bg-cream px-3 py-1.5 text-sm font-semibold text-leaf">You will save {formatINR(summary.totalSavings)} on this order</p>}
      {summary.coinsToEarn > 0 && <p className="mt-2 text-sm text-ink-soft">You&apos;ll earn {summary.coinsToEarn} coins when this order is delivered</p>}
    </section>
  );
}
