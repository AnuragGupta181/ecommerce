import { ChevronRight, Tag } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BuyBox } from "@/components/product/buy-box";
import { Gallery } from "@/components/product/gallery";
import { Reviews } from "@/components/product/reviews";
import { ProductShelf } from "@/components/store/sections";
import { ErrorBoard } from "@/components/ui/error-board";
import { ApiError } from "@/lib/api-error";
import { listingHref } from "@/lib/listing";
import { backend } from "@/lib/server/backend";
import type { ProductCard, ProductDetail } from "@/lib/types";

async function loadProduct(slug: string): Promise<ProductDetail | null> {
  try {
    return await backend.get<ProductDetail>(`/products/${encodeURIComponent(slug)}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function generateMetadata({ params }: PageProps<"/product/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const product = await loadProduct(slug).catch(() => null);
  if (!product) return { title: "Product" };
  return { title: product.name, description: product.description.slice(0, 160), openGraph: { images: product.images[0] ? [product.images[0].url] : [] } };
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border-2 border-line bg-surface p-4 sm:p-5">
      <h2 className="mb-2 font-display text-xl font-bold">{title}</h2>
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
    <div className="space-y-8">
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

      <div className="grid gap-6 lg:grid-cols-[minmax(0,34rem)_minmax(0,1fr)] lg:gap-10">
        <Gallery images={product.images} name={product.name} />
        <BuyBox initial={product} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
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

      <div className="rounded-2xl border-2 border-line bg-surface p-4 sm:p-5">
        <Reviews product={product} />
      </div>

      {similar.length > 0 && <ProductShelf title="Similar products" items={similar} href={listingHref({ category: product.category.slug }, product.category.name)} />}
    </div>
  );
}

function ProductSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading product" className="grid gap-6 lg:grid-cols-2">
      <div className="aspect-square animate-pulse rounded-2xl bg-cream" />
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
