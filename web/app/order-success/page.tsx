import { CircleCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { parseOrderSuccess, paymentNextStep } from "@/lib/checkout";

export const metadata: Metadata = { title: "Order placed" };

async function SuccessBody({ searchParams }: { searchParams: PageProps<"/order-success">["searchParams"] }) {
  const success = parseOrderSuccess(await searchParams);
  return (
    <div className="mx-auto max-w-xl rounded-xl border border-line bg-surface px-4 py-8 text-center sm:px-6">
      <CircleCheck aria-hidden className="mx-auto size-14 text-leaf" strokeWidth={1.75} />
      <h1 className="mt-3 font-display text-2xl font-bold text-ink">Order placed</h1>
      {success ? (
        <>
          <p className="mt-2 text-ink-soft" data-testid="order-number">
            Order {success.orderNumber}
          </p>
          <p className="mt-1 font-semibold text-ink">{paymentNextStep(success)}</p>
          {success.coins > 0 && <p className="mt-1 text-ink-soft">You&apos;ll earn {success.coins} coins once it&apos;s delivered.</p>}
        </>
      ) : (
        <p className="mt-2 text-ink-soft">Your order is in. You can follow it from your orders.</p>
      )}
      <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
        <Link href={success ? `/orders/${success.id}` : "/orders"} className="inline-grid min-h-12 place-items-center rounded-xl bg-awning px-6 font-display text-base font-bold text-awning-ink hover:bg-awning-deep">
          Track order
        </Link>
        <Link href="/" className="inline-grid min-h-12 place-items-center rounded-xl border border-line px-6 font-semibold text-awning hover:bg-cream">
          Continue shopping
        </Link>
      </div>
    </div>
  );
}

export default function OrderSuccessPage({ searchParams }: PageProps<"/order-success">) {
  return (
    <Suspense>
      <SuccessBody searchParams={searchParams} />
    </Suspense>
  );
}
