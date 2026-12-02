import type { Metadata } from "next";
import { Suspense } from "react";
import { MembershipPurchase } from "@/components/memberships/membership-purchase";

export const metadata: Metadata = { title: "Membership" };

async function Body({ params }: { params: PageProps<"/membership/[id]">["params"] }) {
  const { id } = await params;
  return <MembershipPurchase id={id} />;
}

export default function MembershipPurchasePage({ params }: PageProps<"/membership/[id]">) {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="font-display text-xl font-bold text-ink">Membership</h1>
      <Suspense fallback={<div role="status" aria-busy="true" aria-label="Loading membership" className="h-96 animate-pulse rounded-xl bg-cream" />}>
        <Body params={params} />
      </Suspense>
    </div>
  );
}
