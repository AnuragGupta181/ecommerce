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
      <h1 className="font-display text-3xl font-bold">Membership</h1>
      <Suspense fallback={<div aria-busy="true" aria-label="Loading membership" className="h-96 animate-pulse rounded-2xl bg-cream" />}>
        <Body params={params} />
      </Suspense>
    </div>
  );
}
