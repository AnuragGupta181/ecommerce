import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Doodle, type DoodleName } from "@/components/decor/doodle";
import { FIRST_ROW } from "@/components/product/first-row";
import { ProductCrate } from "@/components/product/product-crate";
import type { PageMeta } from "@/lib/api-error";
import type { ProductCard } from "@/lib/types";

/** The product grid every listing (search, category, shop, wishlist) uses. */
export function ProductGrid({ items, label }: { items: ProductCard[]; label: string }) {
  return (
    <ul aria-label={label} className="grid grid-crates gap-2 sm:gap-3">
      {items.map((product, index) => (
        <li key={product.id} className="min-w-0">
          <ProductCrate product={product} index={index} priority={index < 2} eager={index < FIRST_ROW} />
        </li>
      ))}
    </ul>
  );
}

/** Previous / next with "page X of Y": real links, so every page is shareable and crawlable. */
export function Pagination({ meta, href }: { meta: PageMeta; href: (page: number) => string }) {
  if (meta.totalPages <= 1) return null;
  const linkClass = "flex min-h-11 items-center gap-1 rounded-xl border border-line bg-surface px-4 font-semibold text-awning-deep hover:bg-cream";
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

export function EmptyShelf({ title, message, children, doodle }: { title: string; message: string; children?: React.ReactNode; doodle?: DoodleName }) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-surface px-5 py-8 text-center">
      {/* An empty shelf is the whole page, so its doodle is above the fold and often the LCP. */}
      {doodle && <Doodle name={doodle} eager className="mb-3 max-w-60 sm:max-w-72" />}
      <p className="font-display text-lg font-bold text-ink">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-ink-soft">{message}</p>
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}

export function ListingSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading products" className="space-y-4">
      <div className="h-8 w-48 animate-pulse rounded-lg bg-cream" />
      <div className="grid grid-crates gap-2 sm:gap-3">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="aspect-[3/4] animate-pulse rounded-xl bg-cream" />
        ))}
      </div>
    </div>
  );
}
