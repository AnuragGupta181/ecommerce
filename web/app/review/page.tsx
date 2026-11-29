import type { Metadata } from "next";
import { Suspense } from "react";
import { ReviewForm } from "@/components/orders/review-form";

export const metadata: Metadata = { title: "Rate product" };

export default function ReviewPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-center font-display text-3xl font-bold">Rate your purchase</h1>
      <Suspense>
        <ReviewForm />
      </Suspense>
    </div>
  );
}
