"use client";

import { Repeat } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { EmptyShelf } from "@/components/listing/product-grid";
import { ErrorBoard } from "@/components/ui/error-board";
import { useSubscriptions } from "@/hooks/use-subscriptions";
import { errorMessage } from "@/lib/api-error";
import { PERIOD_LABEL, subscriptionLine } from "@/lib/subscriptions";

/** The app's "My subscriptions": one card per plan, the next drop on each. */
export function SubscriptionList() {
  const subscriptions = useSubscriptions();

  if (subscriptions.isPending) return <div role="status" aria-busy="true" aria-label="Loading subscriptions" className="h-64 animate-pulse rounded-xl bg-cream" />;
  if (subscriptions.isError) return <ErrorBoard title="Your subscriptions are out of reach" message={errorMessage(subscriptions.error)} action={null} />;
  if (subscriptions.data.length === 0) {
    return (
      <EmptyShelf title="No subscriptions yet" message="Get milk, curd and bread delivered every morning from a shop near you.">
        <Link href="/" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-awning-deep px-5 font-semibold text-awning-ink hover:bg-awning">
          <Repeat aria-hidden className="size-5" /> Browse daily essentials
        </Link>
      </EmptyShelf>
    );
  }

  return (
    <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {subscriptions.data.map((item) => (
        <li key={item.id}>
          <Link href={`/subscriptions/${item.id}`} data-testid="subscription-card" className="flex items-center gap-3 rounded-xl border border-line bg-surface p-4 hover:border-awning">
            <span className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-cream">
              {item.product.imageUrl && <Image src={item.product.imageUrl} alt="" fill sizes="64px" className="object-contain p-1" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{item.plan.name}</span>
              <span className="block truncate text-sm text-muted">
                {item.quantity} × {item.product.name} · {item.vendor.shopName}
              </span>
              <span className={`block text-sm font-semibold ${item.status === "ACTIVE" ? "text-ink-soft" : "text-muted"}`}>{subscriptionLine(item)}</span>
            </span>
            <span className="shrink-0 rounded-full bg-cream px-2 py-0.5 text-sm font-semibold text-ink-soft">{PERIOD_LABEL[item.period]}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
