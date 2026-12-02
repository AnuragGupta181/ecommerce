import type { Metadata } from "next";
import { Suspense } from "react";
import { SubscriptionDetail } from "@/components/subscriptions/subscription-detail";

export const metadata: Metadata = { title: "Subscription" };

async function Body({ params }: { params: PageProps<"/subscriptions/[id]">["params"] }) {
  const { id } = await params;
  return <SubscriptionDetail id={id} />;
}

export default function SubscriptionPage({ params }: PageProps<"/subscriptions/[id]">) {
  return (
    <Suspense fallback={<div role="status" aria-busy="true" aria-label="Loading subscription" className="h-96 animate-pulse rounded-xl bg-cream" />}>
      <Body params={params} />
    </Suspense>
  );
}
