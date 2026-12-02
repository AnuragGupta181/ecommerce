"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { UpiPay } from "@/components/payments/upi-pay";
import { ErrorBoard } from "@/components/ui/error-board";
import { Field } from "@/components/ui/form";
import { useCancelMembershipPurchase, useClaimMembershipPurchase, useMembershipPurchases } from "@/hooks/use-memberships";
import { errorMessage } from "@/lib/api-error";
import { formatINR } from "@/lib/format";
import { claimReference, durationLabel, purchaseStatus } from "@/lib/membership";
import type { MembershipPurchase as Purchase } from "@/lib/types";

const secondary = "inline-flex min-h-11 items-center rounded-xl border border-awning px-4 font-semibold text-awning-deep hover:bg-cream disabled:opacity-60";

/** Paying for a shop membership: the shop's UPI (QR or link), then "I have paid", then the shop confirms. */
export function MembershipPurchase({ id }: { id: string }) {
  const purchases = useMembershipPurchases();
  if (purchases.isPending) return <div role="status" aria-busy="true" aria-label="Loading membership" className="h-96 animate-pulse rounded-xl bg-cream" />;
  if (purchases.isError) return <ErrorBoard title="This membership is out of reach" message={errorMessage(purchases.error)} action={{ href: "/account/memberships", label: "Your memberships" }} />;
  // The API has no single-purchase read; the list holds the last 20, which covers any purchase a shopper is paying.
  const purchase = purchases.data.find((item) => item.id === id);
  if (!purchase) return <ErrorBoard title="We could not find this purchase" message="It may be older than your last 20 purchases." action={{ href: "/account/memberships", label: "Your memberships" }} />;
  return <PurchaseView purchase={purchase} />;
}

function PurchaseView({ purchase }: { purchase: Purchase }) {
  const router = useRouter();
  const claim = useClaimMembershipPurchase();
  const cancel = useCancelMembershipPurchase();
  const [reference, setReference] = useState("");
  const status = purchaseStatus(purchase);
  const shop = purchase.vendor.shopName;
  const upi = purchase.vendor.upi;

  const paid = () => claim.mutate({ id: purchase.id, reference: claimReference(reference) }, { onError: (error) => toast.error("Couldn't update", { description: errorMessage(error) }) });
  const withdraw = () =>
    cancel.mutate(purchase.id, {
      onSuccess: () => router.push(`/shop/${purchase.vendor.slug}`),
      onError: (error) => toast.error("Couldn't cancel", { description: errorMessage(error) }),
    });

  return (
    <div className="space-y-4">
      <section aria-label="Membership" className="rounded-xl border border-line bg-surface p-4">
        <p className="text-sm text-ink-soft">
          {shop} · {purchase.plan.name}
        </p>
        <p className="font-display text-2xl font-bold text-awning-deep">{purchase.bonus > 0 ? `Pay ${formatINR(purchase.deposit)}, get ${formatINR(purchase.deposit + purchase.bonus)}` : `Pay ${formatINR(purchase.deposit)}`}</p>
        {purchase.bonus > 0 && (
          <p className="mt-1 text-sm text-ink-soft">
            {formatINR(purchase.bonus)} bonus, valid for {durationLabel(purchase.plan.durationDays)}. Your deposit is yours and refundable at the shop.
          </p>
        )}
      </section>

      <section aria-labelledby="purchase-status" className="rounded-xl border border-line bg-surface p-4">
        <h2 id="purchase-status" className="font-display text-lg font-bold">
          {status.title}
        </h2>
        <p role="status" className={`mt-1 ${purchase.status === "CONFIRMED" ? "font-semibold text-leaf" : purchase.status === "REJECTED" ? "text-danger" : "text-ink-soft"}`}>
          {status.body}
        </p>

        {purchase.status === "PENDING" && (
          <div className="mt-4 space-y-4">
            <div className="max-w-sm">
              <Field
                label="UPI reference (optional)"
                name="upi-reference"
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                placeholder="12-digit number from your UPI app"
                autoComplete="off"
                maxLength={60}
                hint="Helps the shop find your payment."
              />
            </div>
            {upi ? (
              <UpiPay upiId={upi} payee={shop} amount={purchase.deposit} note={`${purchase.plan.name} membership`} paying={claim.isPending} onPaid={paid} />
            ) : (
              <button type="button" onClick={paid} disabled={claim.isPending} aria-busy={claim.isPending} className="min-h-11 rounded-xl bg-awning-deep px-4 font-semibold text-awning-ink hover:bg-awning disabled:opacity-60">
                {claim.isPending ? "Telling the shop…" : "I have paid"}
              </button>
            )}
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          {(purchase.status === "PENDING" || purchase.status === "CLAIMED") && (
            <button type="button" onClick={withdraw} disabled={cancel.isPending} aria-busy={cancel.isPending} className="min-h-11 rounded-xl px-4 font-semibold text-danger hover:bg-cream disabled:opacity-60">
              {cancel.isPending ? "Cancelling…" : purchase.status === "CLAIMED" ? "Cancel this request" : "Cancel"}
            </button>
          )}
          {purchase.status === "CONFIRMED" && (
            <Link href="/account/memberships" className={secondary}>
              See my memberships
            </Link>
          )}
          {(purchase.status === "REJECTED" || purchase.status === "CANCELLED") && (
            <Link href={`/shop/${purchase.vendor.slug}`} className={secondary}>
              Back to {shop}
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}
