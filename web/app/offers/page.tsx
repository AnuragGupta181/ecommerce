import { Tag } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyShelf } from "@/components/listing/product-grid";
import { ErrorBoard } from "@/components/ui/error-board";
import { ApiError } from "@/lib/api-error";
import { formatDate } from "@/lib/format";
import { backend } from "@/lib/server/backend";
import type { Offer } from "@/lib/types";

export const metadata: Metadata = {
  title: "Offers & coupons",
  description: "Coupons and deals from shops on GroLo India. Apply them at checkout and pay on delivery.",
  alternates: { canonical: "/offers" },
};

/** Public, like the app's offers screen: guests can see what they'd save. */
async function Offers() {
  let offers: Offer[];
  try {
    offers = await backend.get<Offer[]>("/coupons");
  } catch (error) {
    return <ErrorBoard title="The offer board is being updated" message={error instanceof ApiError ? error.message : "Please try again in a moment."} />;
  }
  if (offers.length === 0) return <EmptyShelf title="No offers right now" message="Check back soon for new deals." />;
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {offers.map((offer) => (
        <li key={offer.code} className="rounded-2xl border-2 border-dashed border-wood-light bg-surface p-4">
          <span className="inline-flex items-center gap-1 rounded-lg bg-chalk px-2 py-1 font-display font-bold tracking-wider text-on-chalk">
            <Tag aria-hidden className="size-4" /> {offer.code}
          </span>
          <p className="mt-2 font-display text-lg font-bold">{offer.title}</p>
          <p className="text-ink-soft">{offer.description}</p>
          <p className="mt-1 text-sm text-muted">
            {[offer.firstOrderOnly ? "First order only" : null, offer.endsAt ? `Valid till ${formatDate(offer.endsAt)}` : null].filter(Boolean).join(" · ") || "Apply at checkout"}
          </p>
        </li>
      ))}
    </ul>
  );
}

export default function OffersPage() {
  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl font-bold">Offers &amp; coupons</h1>
      <Suspense fallback={<div aria-busy="true" aria-label="Loading offers" className="h-64 animate-pulse rounded-2xl bg-cream" />}>
        <Offers />
      </Suspense>
    </div>
  );
}
