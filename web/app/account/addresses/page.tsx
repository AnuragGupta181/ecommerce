import type { Metadata } from "next";
import { Suspense } from "react";
import { AddressList } from "@/components/account/account-lists";

export const metadata: Metadata = { title: "Saved addresses" };

export default function Page() {
  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl font-bold">Saved addresses</h1>
      <Suspense>
        <AddressList />
      </Suspense>
    </div>
  );
}
