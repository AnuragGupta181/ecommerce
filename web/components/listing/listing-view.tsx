import Link from "next/link";
import type { ReactNode } from "react";
import { ClearFilters, ListingSidebar, MobileListingControls } from "@/components/listing/filters";
import { EmptyShelf, Pagination, ProductGrid } from "@/components/listing/product-grid";
import { PageLineArt } from "@/components/decor/line-art";
import { ErrorBoard } from "@/components/ui/error-board";
import { ApiError } from "@/lib/api-error";
import { PAGE_SIZE, pageHref, type ListingQuery } from "@/lib/listing";
import { backend } from "@/lib/server/backend";
import type { Facets, ProductCard } from "@/lib/types";

/**
 * One shelf of products with its filters and pages. Shared by the generic listing (`/products`)
 * and a category's landing page (`/category/<slug>`), which differ only in where the query and
 * heading come from. `above` sits over the heading (a breadcrumb trail), `below` under the count
 * (links to sub-categories).
 */
export async function ListingView({ query: apiQuery, title, page, heading, above, below }: { query: ListingQuery; title?: string; page: number; heading: string; above?: ReactNode; below?: ReactNode }) {
  // Filter and page links carry the title along; the backend never sees it.
  const query = { ...apiQuery, title };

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

  return (
    <div className="relative isolate">
      <PageLineArt />
      <div className="mb-3">
        {above}
        <h1 className="flex items-center gap-1.5 font-display text-xl leading-tight font-bold text-ink">
          <span aria-hidden className="h-[0.85em] w-1 shrink-0 rounded-full bg-sprout" />
          {heading}
        </h1>
        <p className="mt-0.5 text-sm text-ink-soft" role="status">
          {meta.total} {meta.total === 1 ? "product" : "products"}
        </p>
        {below}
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
            <EmptyShelf doodle="noResults" title="Nothing on this shelf" message="Try fewer filters, another word, or a different area: shops near you decide what's in stock.">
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
