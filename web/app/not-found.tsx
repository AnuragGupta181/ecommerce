import Link from "next/link";
import { Doodle } from "@/components/decor/doodle";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl py-4 text-center">
      <Doodle name="notFound" eager className="max-w-72 sm:max-w-96" />
      <div className="mt-2 rounded-xl border border-line bg-surface px-4 py-8 sm:px-6">
        <h1 className="font-display text-2xl font-bold text-ink">This stall isn&apos;t here</h1>
        <p className="mx-auto mt-2 max-w-sm text-ink-soft">The page may have moved, or the item is no longer sold. The rest of the market is open.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href="/" className="inline-grid min-h-11 place-items-center rounded-xl bg-awning px-5 font-semibold text-awning-ink hover:bg-awning-deep">
            Back to the market
          </Link>
          <Link href="/search" className="inline-grid min-h-11 place-items-center rounded-xl border border-awning px-5 font-semibold text-awning-deep hover:bg-cream">
            Search
          </Link>
        </div>
      </div>
    </div>
  );
}
