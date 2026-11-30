"use client";

import { Coins, Tag, X } from "lucide-react";
import { useState } from "react";
import { useCartCoupons } from "@/hooks/use-cart";
import { formatINR } from "@/lib/format";
import type { PriceSummary } from "@/lib/types";
import { Modal } from "@/components/ui/modal";

/** Coupon and coins, shared by the basket and checkout. The server says what applies. */
export function SavingsOptions({
  summary,
  coupon,
  useCoins,
  onCoupon,
  onToggleCoins,
}: {
  summary: PriceSummary;
  coupon?: string;
  useCoins: boolean;
  onCoupon: (code: string | undefined) => void;
  onToggleCoins: (value: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const applied = coupon && !summary.couponError;

  return (
    <section aria-label="Coupons and coins" className="divide-y-2 divide-dashed divide-line rounded-2xl border-2 border-line bg-surface">
      <div className="flex items-center gap-3 p-4">
        <Tag aria-hidden className="size-5 shrink-0" />
        <div className="min-w-0 flex-1">
          {applied ? (
            <>
              <p className="font-semibold">{coupon} applied</p>
              <p className="text-sm font-semibold text-leaf">You save {formatINR(summary.couponDiscount)}</p>
            </>
          ) : (
            <>
              <p className="font-semibold">Apply coupon</p>
              {coupon && summary.couponError ? (
                <p role="alert" className="text-sm text-danger">
                  {coupon}: {summary.couponError}
                </p>
              ) : (
                <p className="text-sm text-muted">See offers for this basket</p>
              )}
            </>
          )}
        </div>
        {coupon ? (
          <button type="button" aria-label={`Remove coupon ${coupon}`} onClick={() => onCoupon(undefined)} className="grid size-11 place-items-center rounded-xl hover:bg-cream">
            <X aria-hidden className="size-5" />
          </button>
        ) : null}
        <button type="button" onClick={() => setOpen(true)} className="min-h-11 rounded-xl border-2 border-wood-dark px-3 font-semibold text-wood-dark hover:bg-cream">
          {coupon ? "Change" : "View offers"}
        </button>
      </div>
      <label className="flex items-center gap-3 p-4">
        <Coins aria-hidden className="size-5 shrink-0 text-wood" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Use GroLo coins</span>
          <span className="block text-sm text-muted">
            {summary.coinsAvailable > 0 ? `Balance ${summary.coinsAvailable} · up to ${summary.coinsRedeemable} usable on this order` : "No coins yet. Earn them on delivered orders."}
          </span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={useCoins}
          disabled={summary.coinsRedeemable === 0}
          onChange={(event) => onToggleCoins(event.target.checked)}
          className="size-6 shrink-0 accent-awning-deep"
        />
      </label>
      <CouponDialog open={open} onClose={() => setOpen(false)} onApply={(code) => onCoupon(code)} />
    </section>
  );
}

/** The server decides applicability; this only lists what it says and passes the code back. */
function CouponDialog({ open, onClose, onApply }: { open: boolean; onClose: () => void; onApply: (code: string) => void }) {
  const coupons = useCartCoupons(open);
  const [code, setCode] = useState("");
  const apply = (value: string) => {
    const clean = value.trim().toUpperCase();
    if (!clean) return;
    onApply(clean);
    setCode("");
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Apply coupon">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          apply(code);
        }}
        className="flex gap-2"
      >
        <label htmlFor="coupon-code" className="sr-only">
          Coupon code
        </label>
        <input
          id="coupon-code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="Enter coupon code"
          autoCapitalize="characters"
          className="min-h-11 min-w-0 flex-1 rounded-xl border-2 border-line bg-page px-3 uppercase focus:border-wood"
        />
        <button type="submit" disabled={!code.trim()} className="min-h-11 rounded-xl bg-awning-deep px-4 font-semibold text-awning-ink hover:bg-awning disabled:opacity-50">
          Apply
        </button>
      </form>
      {coupons.isPending && <p className="mt-3 text-sm text-muted">Loading offers…</p>}
      <ul className="mt-3 max-h-[50dvh] space-y-2 overflow-y-auto">
        {coupons.data?.map((coupon) => (
          <li key={coupon.code} className={`rounded-xl border-2 border-dashed p-3 ${coupon.applicable ? "border-wood-light" : "border-line opacity-80"}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="inline-block rounded-md bg-chalk px-2 py-0.5 text-sm font-bold text-on-chalk">{coupon.code}</span>
                <p className="mt-1 font-semibold">{coupon.title}</p>
                <p className="text-sm text-ink-soft">{coupon.description}</p>
                {coupon.minOrderValue ? <p className="text-sm text-muted">On orders above {formatINR(coupon.minOrderValue)}</p> : null}
                {!coupon.applicable && coupon.reason && <p className="text-sm text-danger">{coupon.reason}</p>}
              </div>
              <button
                type="button"
                disabled={!coupon.applicable}
                onClick={() => apply(coupon.code)}
                aria-label={`Apply ${coupon.code}`}
                className="min-h-11 shrink-0 rounded-xl border-2 border-wood-dark px-3 font-semibold text-wood-dark hover:bg-cream disabled:opacity-50"
              >
                Apply
              </button>
            </div>
          </li>
        ))}
        {coupons.data?.length === 0 && <li className="text-ink-soft">No offers for this basket right now.</li>}
      </ul>
    </Modal>
  );
}
