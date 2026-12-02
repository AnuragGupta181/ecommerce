import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderDetail } from "@/components/orders/order-detail";

export const metadata: Metadata = { title: "Order" };

async function Body({ params }: { params: PageProps<"/orders/[id]">["params"] }) {
  const { id } = await params;
  return <OrderDetail id={id} />;
}

export default function OrderPage({ params }: PageProps<"/orders/[id]">) {
  return (
    <Suspense fallback={<div role="status" aria-busy="true" aria-label="Loading order" className="h-96 animate-pulse rounded-xl bg-cream" />}>
      <Body params={params} />
    </Suspense>
  );
}
