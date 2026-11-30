"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { EmptyShelf } from "@/components/listing/product-grid";
import { ErrorBoard } from "@/components/ui/error-board";
import { useMembershipPurchases, useMemberships } from "@/hooks/use-memberships";
import { errorMessage } from "@/lib/api-error";
import { formatDate, formatINR } from "@/lib/format";
import { ENTRY_LABEL, entryAmount, openPurchases, purchaseStatus } from "@/lib/membership";

/** Memberships the shopper bought at shops (each works only at its own shop), with payments still waiting on top. */
export function MembershipsList() {
  const memberships = useMemberships();
  const purchases = useMembershipPurchases();
  if (memberships.isPending) return <div aria-busy="true" aria-label="Loading memberships" className="h-64 animate-pulse rounded-2xl bg-cream" />;
  if (memberships.isError) return <ErrorBoard title="Your memberships are out of reach" message={errorMessage(memberships.error)} action={null} />;
  const waiting = openPurchases(purchases.data);

  return (
    <div className="space-y-4">
      {waiting.length > 0 && (
        <section aria-label="Waiting for payment" className="space-y-2">
          {waiting.map((purchase) => {
            const status = purchaseStatus(purchase);
            return (
              <Link
                key={purchase.id}
                href={`/membership/${purchase.id}`}
                data-testid="membership-purchase"
                className="flex items-center gap-3 rounded-2xl border-2 border-line bg-surface p-4 hover:border-wood"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-ink-soft">
                    {purchase.vendor.shopName} · {purchase.plan.name}
                  </span>
                  <span className="block font-display text-lg font-bold">{status.title}</span>
                  <span className="block text-sm text-ink-soft">{status.body}</span>
                </span>
                <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />
              </Link>
            );
          })}
        </section>
      )}

      {memberships.data.length === 0 ? (
        <EmptyShelf title="No memberships yet" message="Buy one from a shop's page, or ask at the shop. It is linked to the phone number on your account." />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {memberships.data.map((membership) => (
            <li key={membership.id} data-testid="membership-card" className="rounded-2xl border-[0.1875rem] border-wood-dark bg-chalk p-5 text-on-chalk">
              <p className="text-sm">
                <Link href={`/shop/${membership.vendor.slug}`} className="font-semibold underline-offset-2 hover:underline">
                  {membership.vendor.shopName}
                </Link>{" "}
                · {membership.plan.name}
              </p>
              <p className="font-display text-4xl font-bold">{formatINR(membership.depositBalance + membership.bonusBalance)}</p>
              <p className="mt-1 text-sm">
                {formatINR(membership.depositBalance)} deposit (yours, refundable at the shop)
                {membership.bonusBalance ? ` + ${formatINR(membership.bonusBalance)} bonus until ${formatDate(membership.endsAt)}` : ""}
                {membership.status === "EXPIRED" ? ". Membership ended; the deposit can still be spent." : ""}
              </p>
              <p className="mt-1 text-sm opacity-80">The bonus pays up to 10% of each bill.</p>
              {membership.entries.length > 0 && (
                <ul aria-label={`Recent activity at ${membership.vendor.shopName}`} className="mt-3 divide-y divide-on-chalk/20 border-t border-on-chalk/20">
                  {membership.entries.slice(0, 5).map((entry) => {
                    const amount = entryAmount(entry);
                    return (
                      <li key={entry.id} className="flex items-center justify-between gap-3 py-1.5 text-sm">
                        <span>
                          {ENTRY_LABEL[entry.type]} · {formatDate(entry.createdAt)}
                        </span>
                        <span className="font-semibold">{amount.text}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
