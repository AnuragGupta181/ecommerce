import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import { ChevronRight } from "lucide-react";
import { ListingView } from "@/components/listing/listing-view";
import { ListingSkeleton } from "@/components/listing/product-grid";
import { JsonLd } from "@/components/seo/json-ld";
import { ErrorBoard } from "@/components/ui/error-board";
import { ApiError } from "@/lib/api-error";
import { categoryHref } from "@/lib/listing";
import { backend } from "@/lib/server/backend";
import { absoluteUrl, SITE_NAME } from "@/lib/site";
import type { CategoryDetail } from "@/lib/types";

type Search = PageProps<"/category/[slug]">["searchParams"];

/** Metadata and body both need it; cache() makes that one backend call per request. */
const loadCategory = cache(async (slug: string): Promise<CategoryDetail | null> => {
  try {
    return await backend.get<CategoryDetail>(`/categories/${encodeURIComponent(slug)}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
});

function pageNumber(value: string | string[] | undefined): number {
  return Math.max(1, Number(Array.isArray(value) ? value[0] : value) || 1);
}

function describe(category: CategoryDetail): string {
  const within = category.parent ? ` in ${category.parent.name}` : "";
  return `Order ${category.name}${within} online from shops near you on ${SITE_NAME}. Fresh stock, delivered by the shop's own riders. Pay on delivery with cash or UPI.`;
}

/** Page 1 is the landing page. Later pages are followed for their products but not indexed. */
export async function generateMetadata({ params, searchParams }: PageProps<"/category/[slug]">): Promise<Metadata> {
  const [{ slug }, search] = await Promise.all([params, searchParams]);
  const category = await loadCategory(slug).catch(() => null);
  if (!category) return { title: "Category", robots: { index: false } };
  const path = categoryHref(category.slug);
  const title = `${category.name}: order online near you`;
  const description = describe(category);
  return {
    title,
    description,
    alternates: { canonical: path },
    ...(pageNumber(search.page) > 1 ? { robots: { index: false, follow: true } } : {}),
    openGraph: { type: "website", url: path, title, description, ...(category.imageUrl ? { images: [{ url: category.imageUrl, alt: category.name }] } : {}) },
  };
}

function breadcrumbSchema(category: CategoryDetail) {
  const trail = [{ name: "Market", url: absoluteUrl("/") }, ...[category.parent, category].filter((c): c is NonNullable<typeof c> => !!c).map((c) => ({ name: c.name, url: absoluteUrl(categoryHref(c.slug)) }))];
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.name, item: item.url })),
  };
}

function Breadcrumbs({ category }: { category: CategoryDetail }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-1 text-sm text-ink-soft">
        <li>
          <Link href="/" className="inline-flex min-h-11 items-center hover:underline">
            Market
          </Link>
        </li>
        {category.parent && (
          <li className="flex items-center gap-1">
            <ChevronRight aria-hidden className="size-4" />
            <Link href={categoryHref(category.parent.slug)} className="inline-flex min-h-11 items-center hover:underline">
              {category.parent.name}
            </Link>
          </li>
        )}
      </ol>
    </nav>
  );
}

function SubCategories({ category }: { category: CategoryDetail }) {
  if (category.children.length === 0) return null;
  return (
    <nav aria-label={`Inside ${category.name}`} className="mt-2">
      <ul className="flex flex-wrap gap-2">
        {category.children.map((child) => (
          <li key={child.id}>
            <Link href={categoryHref(child.slug)} className="inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-4 text-sm font-semibold text-ink hover:border-awning">
              {child.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

async function CategoryBody({ params, searchParams }: { params: PageProps<"/category/[slug]">["params"]; searchParams: Search }) {
  const [{ slug }, search] = await Promise.all([params, searchParams]);
  let category: CategoryDetail | null;
  try {
    category = await loadCategory(slug);
  } catch (error) {
    return <ErrorBoard title="The aisle is being rearranged" message={error instanceof ApiError ? error.message : "We couldn't load this category. Please try again."} />;
  }
  if (!category) notFound();

  return (
    <>
      <JsonLd data={breadcrumbSchema(category)} />
      <ListingView
        query={{ category: category.slug }}
        title={category.name}
        page={pageNumber(search.page)}
        heading={category.name}
        above={<Breadcrumbs category={category} />}
        below={<SubCategories category={category} />}
      />
    </>
  );
}

export default function CategoryPage({ params, searchParams }: PageProps<"/category/[slug]">) {
  return (
    <Suspense fallback={<ListingSkeleton />}>
      <CategoryBody params={params} searchParams={searchParams} />
    </Suspense>
  );
}
