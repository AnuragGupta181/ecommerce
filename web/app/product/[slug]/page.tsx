import { ChevronRight, Tag } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BuyBox } from "@/components/product/buy-box";
import { Gallery } from "@/components/product/gallery";
import { Reviews } from "@/components/product/reviews";
import { ProductShelf, SectionTitle } from "@/components/store/sections";
import { JsonLd } from "@/components/seo/json-ld";
import { ErrorBoard } from "@/components/ui/error-board";
import { ApiError } from "@/lib/api-error";
import { listingHref } from "@/lib/listing";
import { backend } from "@/lib/server/backend";
import { absoluteUrl, rupees, SITE_NAME } from "@/lib/site";
import type { ProductCard, ProductDetail } from "@/lib/types";

async function loadProduct(slug: string): Promise<ProductDetail | null> {
  try {
    return await backend.get<ProductDetail>(`/products/${encodeURIComponent(slug)}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/** A search snippet: the product's own words, or a sentence built from its brand and category. */
function summary(product: ProductDetail): string {
  const text = product.description.replace(/\s+/g, " ").trim();
  if (text) return text.length > 160 ? `${text.slice(0, 157).trimEnd()}…` : text;
  const brand = product.brand ? `${product.brand.name} ` : "";
  return `Buy ${brand}${product.name} in ${product.category.name} from shops near you on ${SITE_NAME}. Pay on delivery.`;
}

export async function generateMetadata({ params }: PageProps<"/product/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const product = await loadProduct(slug).catch(() => null);
  if (!product) return { title: "Product", robots: { index: false } };
  const description = summary(product);
  const path = `/product/${encodeURIComponent(product.slug)}`;
  const images = product.images.slice(0, 4).map((image) => ({ url: image.url, alt: image.alt ?? product.name }));
  return {
    title: product.brand ? `${product.name} by ${product.brand.name}` : product.name,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", url: path, title: product.name, description, images },
    twitter: { card: images.length > 0 ? "summary_large_image" : "summary", title: product.name, description, images: images.map((i) => i.url) },
  };
}

/** schema.org Product and BreadcrumbList, so search results can show price, stock and stars. */
function productSchema(product: ProductDetail, crumbs: { name: string; slug: string }[]) {
  const url = absoluteUrl(`/product/${encodeURIComponent(product.slug)}`);
  const prices = product.variants.length > 0 ? product.variants.map((v) => v.price) : [product.price];
  const inStock = product.variants.length > 0 ? product.variants.some((v) => v.inStock) : true;
  const availability = inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock";
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const offers =
    low === high
      ? { "@type": "Offer", url, priceCurrency: "INR", price: rupees(low), availability, itemCondition: "https://schema.org/NewCondition" }
      : { "@type": "AggregateOffer", url, priceCurrency: "INR", lowPrice: rupees(low), highPrice: rupees(high), offerCount: prices.length, availability };

  return [
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.name,
      description: summary(product),
      url,
      image: product.images.map((image) => image.url),
      sku: product.variants[0]?.sku,
      category: product.category.name,
      ...(product.brand ? { brand: { "@type": "Brand", name: product.brand.name } } : {}),
      offers,
      ...(product.rating.count > 0
        ? { aggregateRating: { "@type": "AggregateRating", ratingValue: product.rating.average.toFixed(1), reviewCount: product.rating.count, bestRating: 5, worstRating: 1 } }
        : {}),
      ...(product.topReviews.length > 0
        ? {
            review: product.topReviews.map((review) => ({
              "@type": "Review",
              author: { "@type": "Person", name: review.userName },
              datePublished: review.createdAt.slice(0, 10),
              reviewRating: { "@type": "Rating", ratingValue: review.rating, bestRating: 5, worstRating: 1 },
              ...(review.title ? { name: review.title } : {}),
              ...(review.comment ? { reviewBody: review.comment } : {}),
            })),
          }
        : {}),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { name: "Market", url: absoluteUrl("/") },
        ...crumbs.map((c) => ({ name: c.name, url: absoluteUrl(listingHref({ category: c.slug }, c.name)) })),
        { name: product.name, url },
      ].map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.name, item: item.url })),
    },
  ];
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-surface p-3.5 sm:p-4">
      <div className="mb-2">
        <SectionTitle>{title}</SectionTitle>
      </div>
      {children}
    </section>
  );
}

async function ProductBody({ params }: { params: PageProps<"/product/[slug]">["params"] }) {
  const { slug } = await params;
  let product: ProductDetail | null;
  try {
    product = await loadProduct(slug);
  } catch (error) {
    return <ErrorBoard title="This stall is busy" message={error instanceof ApiError ? error.message : "We couldn't load this product. Please try again."} />;
  }
  if (!product) notFound();
  const similar = await backend.get<ProductCard[]>(`/products/${encodeURIComponent(slug)}/similar`).catch(() => []);
  const crumbs = [product.category.parent, product.category].filter((c): c is NonNullable<typeof c> => !!c);

  return (
    <div className="space-y-5">
      <JsonLd data={productSchema(product, crumbs)} />
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1 text-sm text-ink-soft">
          <li>
            <Link href="/" className="inline-flex min-h-11 items-center hover:underline">
              Market
            </Link>
          </li>
          {crumbs.map((crumb) => (
            <li key={crumb.id} className="flex items-center gap-1">
              <ChevronRight aria-hidden className="size-4" />
              <Link href={listingHref({ category: crumb.slug }, crumb.name)} className="inline-flex min-h-11 items-center hover:underline">
                {crumb.name}
              </Link>
            </li>
          ))}
        </ol>
      </nav>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,32rem)_minmax(0,1fr)] lg:gap-8">
        <Gallery images={product.images} name={product.name} />
        <BuyBox initial={product} />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {product.offers.length > 0 && (
          <Card title="Offers you can use">
            <ul className="space-y-2">
              {product.offers.map((offer) => (
                <li key={offer.code} className="flex gap-2">
                  <Tag aria-hidden className="mt-1 size-4 shrink-0 text-leaf" />
                  <span>
                    <strong className="font-semibold">{offer.code}</strong> · {offer.title}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
        {product.highlights.length > 0 && (
          <Card title="Highlights">
            <ul className="list-disc space-y-1 pl-5 text-ink-soft">
              {product.highlights.map((highlight) => (
                <li key={highlight}>{highlight}</li>
              ))}
            </ul>
          </Card>
        )}
        <Card title="Description">
          <p className="whitespace-pre-line text-ink-soft">{product.description}</p>
        </Card>
        {product.specs.length > 0 && (
          <Card title="Specifications">
            <dl className="divide-y divide-line">
              {product.specs.map((spec) => (
                <div key={spec.label} className="grid grid-cols-[minmax(0,10rem)_1fr] gap-3 py-2">
                  <dt className="text-muted">{spec.label}</dt>
                  <dd>{spec.value}</dd>
                </div>
              ))}
            </dl>
          </Card>
        )}
      </div>

      <div className="rounded-xl border border-line bg-surface p-3.5 sm:p-4">
        <Reviews product={product} />
      </div>

      {similar.length > 0 && <ProductShelf title="Similar products" items={similar} href={listingHref({ category: product.category.slug }, product.category.name)} />}
    </div>
  );
}

function ProductSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading product" className="grid gap-6 lg:grid-cols-2">
      <div className="aspect-square animate-pulse rounded-xl bg-cream" />
      <div className="space-y-4">
        <div className="h-10 w-3/4 animate-pulse rounded-xl bg-cream" />
        <div className="h-8 w-32 animate-pulse rounded-xl bg-cream" />
        <div className="h-40 animate-pulse rounded-xl bg-cream" />
      </div>
    </div>
  );
}

export default function ProductPage({ params }: PageProps<"/product/[slug]">) {
  return (
    <Suspense fallback={<ProductSkeleton />}>
      <ProductBody params={params} />
    </Suspense>
  );
}
