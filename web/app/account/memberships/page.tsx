import type { Metadata } from "next";
import { Suspense } from "react";
import { MembershipsList } from "@/components/memberships/memberships-list";

export const metadata: Metadata = { title: "Shop memberships" };

export default function Page() {
  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl font-bold">Shop memberships</h1>
      <Suspense>
        <MembershipsList />
      </Suspense>
    </div>
  );
}
