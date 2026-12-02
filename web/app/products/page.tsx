import type { Metadata } from "next";
import { Suspense } from "react";
import { ListingSkeleton } from "@/components/listing/product-grid";
import { ListingView } from "@/components/listing/listing-view";
import { categoryHref, parseListing } from "@/lib/listing";

type Params = PageProps<"/products">["searchParams"];

function one(value: string | string[] | undefined): string | undefined {
  return (Array.isArray(value) ? value[0] : value) || undefined;
}

/**
 * The full catalog is worth indexing. Searches, filters, sorts and later pages are near-copies of
 * it, so they are followed but not indexed. A category alone is redirected to its own landing
 * page by proxy.ts; the canonical below covers any copy that still gets through.
 */
export async function generateMetadata({ searchParams }: PageProps<"/products">): Promise<Metadata> {
  const params = await searchParams;
  const q = one(params.q);
  const category = one(params.category);
  const title = one(params.title) ?? (q ? `Results for “${q}”` : "All products");
  const extra = Object.keys(params).filter((key) => !["category", "title"].includes(key));
  if (q || extra.length > 0) return { title, robots: { index: false, follow: true } };
  // Canonical alone, no noindex: mixing the two sends Google opposite signals.
  if (category) return { title, alternates: { canonical: categoryHref(category) } };
  return { title, description: "Every product from shops in your neighbourhood, delivered. Pay on delivery.", alternates: { canonical: "/products" } };
}

async function Listing({ searchParams }: { searchParams: Params }) {
  const params = await searchParams;
  const query = parseListing(params);
  const title = one(params.title);
  const page = Math.max(1, Number(one(params.page)) || 1);
  const heading = title ?? (query.q ? `Results for “${query.q}”` : "All products");
  return <ListingView query={query} title={title} page={page} heading={heading} />;
}

export default function ProductsPage({ searchParams }: PageProps<"/products">) {
  return (
    <Suspense fallback={<ListingSkeleton />}>
      <Listing searchParams={searchParams} />
    </Suspense>
  );
}
