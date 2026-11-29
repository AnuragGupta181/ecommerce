import { Suspense } from "react";
import { Awning, Bunting, HangingSign } from "@/components/market/decor";
import { StoreFeed, StoreFeedSkeleton } from "@/components/store/store-feed";

/** There is no landing page: the market is the front door. */
export default function StorePage() {
  return (
    <div className="space-y-8 sm:space-y-10">
      <section aria-labelledby="market-title" className="overflow-hidden rounded-[1.5rem] border border-wood-light/60 bg-cream px-3 pt-4 pb-6 shadow-stall sm:px-6">
        <Bunting className="mb-2" />
        <Awning className="h-12 sm:h-16" stripes={12} />
        <div className="mt-7">
          <HangingSign as="h1">Today&apos;s market</HangingSign>
        </div>
        <p className="mx-auto mt-3 max-w-xl text-center text-ink-soft">Fresh stock from shops in your neighbourhood. Order now, pay when it reaches your door.</p>
      </section>
      <Suspense fallback={<StoreFeedSkeleton />}>
        <StoreFeed />
      </Suspense>
    </div>
  );
}
