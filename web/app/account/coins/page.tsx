import type { Metadata } from "next";
import { Suspense } from "react";
import { CoinsHistory } from "@/components/account/account-lists";

export const metadata: Metadata = { title: "GroLo coins" };

export default function Page() {
  return (
    <div className="space-y-4">
      <h1 className="font-display text-xl font-bold text-ink">GroLo coins</h1>
      <Suspense>
        <CoinsHistory />
      </Suspense>
    </div>
  );
}
