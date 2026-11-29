import Link from "next/link";
import { Awning } from "@/components/market/decor";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl overflow-hidden rounded-[1.5rem] border border-wood-light/60 bg-cream px-3 pt-4 pb-8 text-center shadow-stall sm:px-6">
      <Awning className="h-10" stripes={8} />
      <h1 className="mt-10 font-display text-3xl font-bold">This stall isn&apos;t here</h1>
      <p className="mx-auto mt-2 max-w-sm text-ink-soft">The page may have moved, or the item is no longer sold. The rest of the market is open.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link href="/" className="inline-grid min-h-11 place-items-center rounded-xl bg-awning-deep px-5 font-semibold text-awning-ink hover:bg-awning">
          Back to the market
        </Link>
        <Link href="/search" className="inline-grid min-h-11 place-items-center rounded-xl border-2 border-wood-dark px-5 font-semibold text-wood-dark hover:bg-surface">
          Search
        </Link>
      </div>
    </div>
  );
}
