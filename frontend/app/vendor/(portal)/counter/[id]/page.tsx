import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { TableSkeleton } from "@/components/ui/skeleton";
import { ReceiptView } from "@/components/vendor/pos/receipt-view";
import { ReturnForm } from "@/components/vendor/return-form";
import { formatDateTime, formatINR, titleCase } from "@/lib/format";
import type { CounterBill, ReturnableBill } from "@/lib/marketplace-types";
import { api } from "@/lib/server/api";

export const metadata: Metadata = { title: "Counter bill" };

export default function CounterBillPage({ params }: PageProps<"/vendor/counter/[id]">) {
  return (
    <>
      <Link href="/vendor/counter" className="mb-4 inline-flex items-center gap-1.5 font-semibold text-ink-500 hover:text-ink-900">
        <ArrowLeft size={16} /> Counter bills
      </Link>
      <Suspense fallback={<TableSkeleton rows={6} />}>
        <BillDetail params={params} />
      </Suspense>
    </>
  );
}

async function BillDetail({ params }: Pick<PageProps<"/vendor/counter/[id]">, "params">) {
  const { id } = await params;
  const [bill, returnable] = await Promise.all([api.get<CounterBill & { customerUserId?: string | null }>(`/vendor/counter-sales/${id}`), api.get<ReturnableBill>(`/vendor/counter-sales/${id}/returnable`)]);
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex flex-col gap-6">
        <Card title="Return or exchange">
          <div className="p-5">
            <ReturnForm bill={returnable} hasAccount={!!bill.customerUserId} />
          </div>
        </Card>
        {bill.returns?.length ? (
          <Card title="Credit notes">
            <ul className="flex flex-col divide-y divide-line px-5">
              {bill.returns.map((credit) => (
                <li key={credit.id} className="flex items-center justify-between py-2">
                  <span>
                    <span className="font-semibold">{credit.number}</span>
                    <span className="block text-xs text-ink-500">
                      {formatDateTime(credit.createdAt)} · {titleCase(credit.refundMode)}
                    </span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="tabular font-semibold">{formatINR(credit.refundTotal)}</span>
                    <a href={`/vendor/receipt/credit/${credit.id}?print=1`} target="_blank" rel="noreferrer" className="text-xs font-semibold hover:underline">
                      Print
                    </a>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
      </div>
      <Card title="Bill">
        <div className="py-4">
          <ReceiptView bill={bill} />
        </div>
      </Card>
    </div>
  );
}
