import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountHome } from "@/components/account/account-home";

export const metadata: Metadata = { title: "Your account" };

export default function Page() {
  return (
    <div className="space-y-4">
      <h1 className="font-display text-xl font-bold text-ink">Your account</h1>
      <Suspense>
        <AccountHome />
      </Suspense>
    </div>
  );
}
