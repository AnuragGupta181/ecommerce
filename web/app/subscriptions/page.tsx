import type { Metadata } from "next";
import { Suspense } from "react";
import { SubscriptionList } from "@/components/subscriptions/subscription-list";

export const metadata: Metadata = { title: "My subscriptions" };

export default function SubscriptionsPage() {
  return (
    <div className="space-y-4">
      <h1 className="font-display text-xl font-bold text-ink">My subscriptions</h1>
      <Suspense>
        <SubscriptionList />
      </Suspense>
    </div>
  );
}
