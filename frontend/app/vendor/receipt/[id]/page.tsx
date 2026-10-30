import type { Metadata } from "next";
import { Suspense } from "react";
import { requireVendor } from "@/lib/server/session";
import { api } from "@/lib/server/api";
import type { CounterBill } from "@/lib/marketplace-types";
import { ReceiptView } from "@/components/vendor/pos/receipt-view";
import { PrintOnLoad } from "./print-on-load";

export const metadata: Metadata = { title: "Bill" };

/** 80 mm thermal receipt, outside the portal frame so only the bill prints. */
export default function ReceiptPage({ params, searchParams }: PageProps<"/vendor/receipt/[id]">) {
  return (
    <Suspense fallback={<p className="p-4 text-center">Loading bill…</p>}>
      <Receipt params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Receipt({ params, searchParams }: Pick<PageProps<"/vendor/receipt/[id]">, "params" | "searchParams">) {
  await requireVendor();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const bill = await api.get<CounterBill>(`/vendor/counter-sales/${id}`);
  return (
    <main className="min-h-screen bg-surface py-4 text-ink-900">
      <ReceiptView bill={bill} />
      <PrintOnLoad enabled={query.print === "1"} />
    </main>
  );
}
