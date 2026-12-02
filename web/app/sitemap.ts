import type { MetadataRoute } from "next";
import { cacheLife } from "next/cache";
import type { Envelope } from "@/lib/api-error";
import { buildUrl } from "@/lib/server/backend";
import type { CategoryNode, ProductCard } from "@/lib/types";
import { absoluteUrl } from "@/lib/site";

/** Enough for a neighbourhood catalog; one sitemap file holds up to 50,000 URLs. */
const MAX_PRODUCT_PAGES = 20;
const PAGE_LIMIT = 100;

/** A guest's view of the catalog: no cookies, so the result can be cached and shared. */
async function fetchGuest<T>(path: string, query: Record<string, string | number> = {}): Promise<Envelope<T> | null> {
  try {
    const res = await fetch(buildUrl(path, query));
    return res.ok ? ((await res.json()) as Envelope<T>) : null;
  } catch {
    return null;
  }
}

/** Next writes sitemap URLs into the XML as they are, so `&` in a query string must be escaped. */
function xmlUrl(path: string): string {
  return absoluteUrl(path).replace(/&/g, "&amp;");
}

function flatten(nodes: CategoryNode[]): CategoryNode[] {
  return nodes.flatMap((node) => [node, ...flatten(node.children ?? [])]);
}

async function catalogEntries(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  // Rebuilt in the background a few times a day; a failed fetch only drops those entries.
  cacheLife("hours");

  const categories = flatten((await fetchGuest<CategoryNode[]>("/categories"))?.data ?? []);
  const products: ProductCard[] = [];
  for (let page = 1; page <= MAX_PRODUCT_PAGES; page++) {
    const result = await fetchGuest<ProductCard[]>("/products", { page, limit: PAGE_LIMIT, sort: "popular" });
    products.push(...(result?.data ?? []));
    if (!result || page >= (result.meta?.totalPages ?? 1)) break;
  }
  const shops = new Set(products.flatMap((p) => (p.shop ? [p.shop.vendorSlug] : [])));

  return [
    ...categories.map((c) => ({
      url: xmlUrl(`/products?category=${encodeURIComponent(c.slug)}&title=${encodeURIComponent(c.name)}`),
      changeFrequency: "daily" as const,
      priority: 0.7,
    })),
    ...products.map((p) => ({
      url: absoluteUrl(`/product/${encodeURIComponent(p.slug)}`),
      changeFrequency: "daily" as const,
      priority: 0.8,
      ...(p.imageUrl ? { images: [p.imageUrl.replace(/&/g, "&amp;")] } : {}),
    })),
    ...[...shops].map((slug) => ({ url: absoluteUrl(`/shop/${encodeURIComponent(slug)}`), changeFrequency: "weekly" as const, priority: 0.6 })),
  ];
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), changeFrequency: "daily", priority: 1 },
    { url: absoluteUrl("/categories"), changeFrequency: "weekly", priority: 0.8 },
    { url: absoluteUrl("/products"), changeFrequency: "daily", priority: 0.7 },
    { url: absoluteUrl("/offers"), changeFrequency: "daily", priority: 0.6 },
    { url: absoluteUrl("/about"), changeFrequency: "monthly", priority: 0.3 },
  ];
  return [...pages, ...(await catalogEntries())];
}
