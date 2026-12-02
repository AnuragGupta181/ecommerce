import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ClearFilters, ListingSidebar, MobileListingControls } from "@/components/listing/filters";
import { EmptyShelf, ListingSkeleton, Pagination, ProductGrid } from "@/components/listing/product-grid";
import { PageLineArt } from "@/components/decor/line-art";
import { ErrorBoard } from "@/components/ui/error-board";
import { ApiError } from "@/lib/api-error";
import { listingHref, PAGE_SIZE, pageHref, parseListing, type ListingQuery } from "@/lib/listing";
import { backend } from "@/lib/server/backend";
import type { Facets, ProductCard } from "@/lib/types";

type Params = PageProps<"/products">["searchParams"];

function one(value: string | string[] | undefined): string | undefined {
  return (Array.isArray(value) ? value[0] : value) || undefined;
}

/**
 * A category's own listing is a landing page worth indexing, with one canonical URL. Searches,
 * filters, sorts and later pages are near-copies of it, so they are followed but not indexed.
 */
export async function generateMetadata({ searchParams }: PageProps<"/products">): Promise<Metadata> {
  const params = await searchParams;
  const q = one(params.q);
  const category = one(params.category);
  const title = one(params.title) ?? (q ? `Results for “${q}”` : "All products");
  const extra = Object.keys(params).filter((key) => !["category", "title"].includes(key));
  if (q || extra.length > 0) return { title, robots: { index: false, follow: true } };
  if (category) {
    const name = one(params.title) ?? category;
    return {
      title: `${name}: order online`,
      description: `Shop ${name} from shops near you on GroLo India. Fresh stock, delivered by the shop, pay on delivery.`,
      alternates: { canonical: listingHref({ category }, name) },
    };
  }
  return { title, description: "Every product from shops in your neighbourhood, delivered. Pay on delivery.", alternates: { canonical: "/products" } };
}

async function Listing({ searchParams }: { searchParams: Params }) {
  const params = await searchParams;
  const apiQuery = parseListing(params);
  const query: ListingQuery & { title?: string } = { ...apiQuery, title: one(params.title) };
  const page = Math.max(1, Number(one(params.page)) || 1);

  let result: Awaited<ReturnType<typeof backend.page<ProductCard>>>;
  let facets: Facets | null;
  try {
    [result, facets] = await Promise.all([
      backend.page<ProductCard>("/products", { ...apiQuery, page, limit: PAGE_SIZE }),
      // Brand counts ignore the brand filter itself, so picking one doesn't hide the others.
      backend.get<Facets>("/products/facets", { ...apiQuery, brand: undefined }).catch(() => null),
    ]);
  } catch (error) {
    return <ErrorBoard title="This shelf is being restocked" message={error instanceof ApiError ? error.message : "We couldn't load these products. Please try again."} />;
  }

  const meta = result.meta ?? { page, limit: PAGE_SIZE, total: result.data.length, totalPages: 1 };
  const heading = query.title ?? (query.q ? `Results for “${query.q}”` : "All products");

  return (
    <div className="relative isolate">
      <PageLineArt />
      <div className="mb-3">
        <h1 className="flex items-center gap-1.5 font-display text-xl leading-tight font-bold text-ink">
          <span aria-hidden className="h-[0.85em] w-1 shrink-0 rounded-full bg-sprout" />
          {heading}
        </h1>
        <p className="mt-0.5 text-sm text-ink-soft" role="status">
          {meta.total} {meta.total === 1 ? "product" : "products"}
        </p>
      </div>
      <div className="lg:grid lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-5">
        <ListingSidebar current={query} facets={facets} />
        <div className="min-w-0">
          <MobileListingControls current={query} facets={facets} />
          <ClearFilters current={query} />
          {result.data.length > 0 ? (
            <>
              <ProductGrid items={result.data} label={heading} />
              <Pagination meta={meta} href={(target) => pageHref(query, target)} />
            </>
          ) : (
            <EmptyShelf title="Nothing on this shelf" message="Try fewer filters, another word, or a different area: shops near you decide what's in stock.">
              <Link href="/" className="inline-grid min-h-11 place-items-center rounded-xl bg-awning px-5 font-semibold text-awning-ink hover:bg-awning-deep">
                Back to the market
              </Link>
            </EmptyShelf>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ProductsPage({ searchParams }: PageProps<"/products">) {
  return (
    <Suspense fallback={<ListingSkeleton />}>
      <Listing searchParams={searchParams} />
    </Suspense>
  );
}
