import { CircleCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Awning, Bunting } from "@/components/market/decor";
import { parseOrderSuccess, paymentNextStep } from "@/lib/checkout";

export const metadata: Metadata = { title: "Order placed" };

async function SuccessBody({ searchParams }: { searchParams: PageProps<"/order-success">["searchParams"] }) {
  const success = parseOrderSuccess(await searchParams);
  return (
    <div className="mx-auto max-w-xl overflow-hidden rounded-[1.5rem] border border-wood-light/60 bg-cream px-3 pt-4 pb-8 text-center shadow-stall sm:px-6">
      <Bunting />
      <Awning className="mt-2 h-10" stripes={8} />
      <CircleCheck aria-hidden className="mx-auto mt-10 size-16 text-leaf" strokeWidth={1.75} />
      <h1 className="mt-3 font-display text-3xl font-bold">Order placed</h1>
      {success ? (
        <>
          <p className="mt-2 text-ink-soft" data-testid="order-number">
            Order {success.orderNumber}
          </p>
          <p className="mt-1 font-semibold">{paymentNextStep(success)}</p>
          {success.coins > 0 && <p className="mt-1 text-ink-soft">You&apos;ll earn {success.coins} coins once it&apos;s delivered.</p>}
        </>
      ) : (
        <p className="mt-2 text-ink-soft">Your order is in. You can follow it from your orders.</p>
      )}
      <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
        <Link href={success ? `/orders/${success.id}` : "/orders"} className="inline-grid min-h-12 place-items-center rounded-xl bg-awning-deep px-6 font-display text-lg font-bold text-awning-ink hover:bg-awning">
          Track order
        </Link>
        <Link href="/" className="inline-grid min-h-12 place-items-center rounded-xl border-2 border-wood-dark px-6 font-semibold text-wood-dark hover:bg-surface">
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
