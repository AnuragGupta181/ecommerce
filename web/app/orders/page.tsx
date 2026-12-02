import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderList } from "@/components/orders/order-list";

export const metadata: Metadata = { title: "Your orders" };

export default function OrdersPage() {
  return (
    <div className="space-y-4">
      <h1 className="font-display text-xl font-bold text-ink sm:text-2xl">Your orders</h1>
      <Suspense>
        <OrderList />
      </Suspense>
    </div>
  );
}
