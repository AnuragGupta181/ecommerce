import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Shelf } from "@/components/market/decor";
import { ProductCrate } from "@/components/product/product-crate";
import type { PageMeta } from "@/lib/api-error";
import type { ProductCard } from "@/lib/types";

/** Products on a shelf, the grid every listing (search, category, shop) uses. */
export function ProductGrid({ items, label }: { items: ProductCard[]; label: string }) {
  return (
    <Shelf>
      <ul aria-label={label} className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 xl:grid-cols-4">
        {items.map((product, index) => (
          <li key={product.id} className="min-w-0">
            <ProductCrate product={product} index={index} priority={index < 2} />
          </li>
        ))}
      </ul>
    </Shelf>
  );
}

/** Previous / next with "page X of Y": real links, so every page is shareable and crawlable. */
export function Pagination({ meta, href }: { meta: PageMeta; href: (page: number) => string }) {
  if (meta.totalPages <= 1) return null;
  const linkClass = "flex min-h-11 items-center gap-1 rounded-xl border-2 border-wood-dark px-4 font-semibold text-wood-dark hover:bg-cream";
  return (
    <nav aria-label="Pages" className="mt-6 flex items-center justify-between gap-3">
      {meta.page > 1 ? (
        <Link href={href(meta.page - 1)} className={linkClass} rel="prev">
          <ChevronLeft aria-hidden className="size-4" /> Previous
        </Link>
      ) : (
        <span />
      )}
      <p className="text-ink-soft" aria-current="page">
        Page {meta.page} of {meta.totalPages}
      </p>
      {meta.page < meta.totalPages ? (
        <Link href={href(meta.page + 1)} className={linkClass} rel="next">
          Next <ChevronRight aria-hidden className="size-4" />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

export function EmptyShelf({ title, message, children }: { title: string; message: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border-[3px] border-dashed border-wood-light bg-surface px-5 py-10 text-center">
      <p className="font-display text-2xl font-bold">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-ink-soft">{message}</p>
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}

export function ListingSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading products" className="space-y-4">
      <div className="mx-auto h-14 w-64 animate-pulse rounded-xl bg-cream" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="aspect-[3/4] animate-pulse rounded-2xl bg-cream" />
        ))}
      </div>
    </div>
  );
}
