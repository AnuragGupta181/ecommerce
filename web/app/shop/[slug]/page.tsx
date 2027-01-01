import { Phone } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmptyShelf, ListingSkeleton, ProductGrid } from "@/components/listing/product-grid";
import { PageLineArt } from "@/components/decor/line-art";
import { DirectionsLink } from "@/components/store/directions-link";
import { ShopMap } from "@/components/store/shop-map";
import { SectionTitle } from "@/components/store/sections";
import { MembershipPlans } from "@/components/memberships/membership-plans";
import { ShopDailyEssentials } from "@/components/subscriptions/shop-daily-essentials";
import { ShopSupportActions } from "@/components/support/support-actions";
import { JsonLd } from "@/components/seo/json-ld";
import { ErrorBoard } from "@/components/ui/error-board";
import { ApiError } from "@/lib/api-error";
import { formatINR } from "@/lib/format";
import { directionsUrl } from "@/lib/geo";
import { listingHref } from "@/lib/listing";
import { OFFER_LABEL, shopLabel, shopMeta } from "@/lib/product";
import { backend } from "@/lib/server/backend";
import { absoluteUrl, SITE_NAME } from "@/lib/site";
import type { ProductCard, ShopBranch, VendorPage } from "@/lib/types";

async function loadShop(slug: string): Promise<VendorPage | null> {
  try {
    return await backend.get<VendorPage>(`/vendors/${encodeURIComponent(slug)}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

function shopSummary(shop: VendorPage): string {
  const text = shop.description?.replace(/\s+/g, " ").trim();
  if (text) return text.length > 160 ? `${text.slice(0, 157).trimEnd()}…` : text;
  return `Order groceries and daily needs from ${shop.shopName}${shop.address ? `, ${shop.address}` : ""} on ${SITE_NAME}. Delivered by the shop, pay on delivery.`;
}

export async function generateMetadata({ params }: PageProps<"/shop/[slug]">): Promise<Metadata> {
  const shop = await loadShop((await params).slug).catch(() => null);
  if (!shop) return { title: "Shop", robots: { index: false } };
  const description = shopSummary(shop);
  const path = `/shop/${encodeURIComponent(shop.slug)}`;
  return {
    title: shop.shopName,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", url: path, title: shop.shopName, description, ...(shop.logoUrl ? { images: [{ url: shop.logoUrl, alt: shop.shopName }] } : {}) },
  };
}

/** Where a branch is, or null while it has no real location. */
function branchPoint(branch: ShopBranch) {
  return directionsUrl(branch) && branch.lat !== undefined && branch.lng !== undefined ? { lat: branch.lat, lng: branch.lng } : null;
}

const branchAddress = (branch: ShopBranch) => [branch.address, branch.city, branch.pincode].filter(Boolean).join(", ");

/** schema.org GroceryStore, so the shop can appear as a local business in search. */
function shopSchema(shop: VendorPage) {
  // One shop, one place: with several branches a single point would be wrong for the others.
  const [only] = shop.branches.length === 1 ? shop.branches : [];
  const point = only && branchPoint(only);
  return {
    "@context": "https://schema.org",
    "@type": "GroceryStore",
    name: shop.shopName,
    url: absoluteUrl(`/shop/${encodeURIComponent(shop.slug)}`),
    description: shopSummary(shop),
    ...(shop.logoUrl ? { image: shop.logoUrl, logo: shop.logoUrl } : {}),
    ...(shop.phone ? { telephone: shop.phone } : {}),
    ...(shop.address ? { address: { "@type": "PostalAddress", streetAddress: shop.address, addressCountry: "IN" } } : {}),
    ...(point ? { geo: { "@type": "GeoCoordinates", latitude: point.lat, longitude: point.lng } } : {}),
    paymentAccepted: "Cash, UPI",
    currenciesAccepted: "INR",
  };
}

async function ShopBody({ params }: { params: PageProps<"/shop/[slug]">["params"] }) {
  const { slug } = await params;
  let shop: VendorPage | null;
  try {
    shop = await loadShop(slug);
  } catch (error) {
    return <ErrorBoard title="This stall is closed for a moment" message={error instanceof ApiError ? error.message : "We couldn't load this shop. Please try again."} />;
  }
  if (!shop) notFound();
  const products = await backend.page<ProductCard>("/products", { vendor: slug, sort: "popular", limit: 24 }).catch(() => ({ data: [] as ProductCard[], meta: undefined }));

  return (
    <div className="relative isolate space-y-5">
      <PageLineArt />
      <JsonLd data={shopSchema(shop)} />
      <section className="rounded-xl border border-line bg-surface p-3.5 sm:p-4">
        <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:items-start sm:text-left">
          {shop.logoUrl && (
            <span className="relative size-16 shrink-0 overflow-hidden rounded-xl border border-line bg-page sm:size-20">
              <Image src={shop.logoUrl} alt="" fill sizes="80px" className="object-cover" />
            </span>
          )}
          <div className="flex min-w-0 flex-1 flex-col items-center gap-2 sm:items-start">
            <h1 className="font-display text-xl leading-tight font-bold text-ink sm:text-2xl">{shop.shopName}</h1>
            {shop.description && <p className="max-w-2xl text-ink-soft">{shop.description}</p>}
            <p className="text-sm text-ink-soft">
              {shop.listingCount} items · {shop.deliveredOrders} orders delivered
            </p>
            <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
              {shop.phone && (
                <a href={`tel:${shop.phone}`} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-awning px-4 text-sm font-semibold text-awning-deep hover:bg-cream">
                  <Phone aria-hidden className="size-4" /> Call the shop
                </a>
              )}
              <ShopSupportActions vendorId={shop.id} />
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="branches-title">
        <div className="mb-2">
          <SectionTitle id="branches-title">{shop.branches.length > 1 ? "Branches" : "Delivery"}</SectionTitle>
        </div>
        <ul className="grid grid-cards gap-2 sm:gap-3">
          {shop.branches.map((branch) => {
            const label = shopLabel(branch);
            const point = branchPoint(branch);
            const address = branchAddress(branch);
            const place = `${shop.shopName}, ${branch.branchName}`;
            return (
              <li key={branch.branchId} className="rounded-xl border border-line bg-surface p-3">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-semibold">{branch.branchName}</p>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-sm font-semibold ${label === "AVAILABLE" ? "bg-cream text-leaf" : "bg-cream text-danger"}`}>{OFFER_LABEL[label]}</span>
                </div>
                <p className="mt-1 text-sm text-ink-soft">
                  {shopMeta(branch)}
                  {branch.freeDeliveryAbove ? ` · free above ${formatINR(branch.freeDeliveryAbove)}` : ""}
                </p>
                {!branch.isOpen && branch.statusMessage && <p className="mt-1 text-sm text-ink-soft">{branch.statusMessage}</p>}
                {address && <p className="mt-1 text-sm text-ink">{address}</p>}
                {point && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <DirectionsLink point={point} to={place} />
                    <ShopMap point={point} name={place} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <MembershipPlans plans={shop.membershipPlans ?? []} shopName={shop.shopName} />
      <ShopDailyEssentials vendorSlug={slug} />

      <section aria-labelledby="shop-products-title">
        <div className="mb-2 flex items-center justify-between gap-3">
          <SectionTitle id="shop-products-title">From this shop</SectionTitle>
          {(products.meta?.total ?? 0) > products.data.length && (
            <Link href={listingHref({ vendor: slug, sort: "popular" }, shop.shopName)} className="inline-flex min-h-11 items-center text-sm font-semibold text-awning-deep hover:underline">
              See all {products.meta?.total} items
            </Link>
          )}
        </div>
        {products.data.length > 0 ? (
          <ProductGrid items={products.data} label={`Products from ${shop.shopName}`} />
        ) : (
          <EmptyShelf title="Shelves are empty" message="This shop has nothing listed for your area right now." />
        )}
      </section>
    </div>
  );
}

export default function ShopPage({ params }: PageProps<"/shop/[slug]">) {
  return (
    <Suspense fallback={<ListingSkeleton />}>
      <ShopBody params={params} />
    </Suspense>
  );
}
