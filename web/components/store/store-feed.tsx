import { cookies } from "next/headers";
import { ShopkeeperNote } from "@/components/market/decor";
import { ErrorBoard } from "@/components/ui/error-board";
import { ApiError } from "@/lib/api-error";
import { formatINR } from "@/lib/format";
import { listingHref } from "@/lib/listing";
import { LOCATION_COOKIE, parseLocation } from "@/lib/location";
import { backend } from "@/lib/server/backend";
import type { HomeFeed, StoreSettings } from "@/lib/types";
import { BannerBoard } from "./banner-board";
import { CategoryBaskets, DailyEssentials, NearbyStalls, ProductShelf } from "./sections";

/** Request-time half of the store: prices, shops and stock depend on the shopper and their location. */
export async function StoreFeed() {
  const location = parseLocation((await cookies()).get(LOCATION_COOKIE)?.value);
  let feed: HomeFeed;
  let settings: StoreSettings | null;
  try {
    [feed, settings] = await Promise.all([backend.get<HomeFeed>("/home"), backend.get<StoreSettings>("/settings").catch(() => null)]);
  } catch (error) {
    return <ErrorBoard title="The market is setting up" message={error instanceof ApiError ? error.message : "We couldn't load the stalls. Please try again in a moment."} />;
  }

  const banners = [...feed.banners.carousel, ...feed.banners.strip];
  return (
    <div className="space-y-10 sm:space-y-12">
      {!location && (
        <ShopkeeperNote className="border-awning-deep">
          <strong className="font-semibold text-ink">Tell us where you are</strong> to see shops that deliver to you, their prices and delivery fees. Use
          &ldquo;Choose your area&rdquo; at the top.
        </ShopkeeperNote>
      )}
      <BannerBoard banners={banners} />
      <CategoryBaskets categories={feed.categories} />
      {feed.shops && <NearbyStalls shops={feed.shops} />}
      {feed.rails.map((rail, index) => (
        <ProductShelf key={rail.key} title={rail.title} items={rail.items} href={listingHref(rail.query, rail.title)} first={index === 0} />
      ))}
      {feed.dailyEssentials && <DailyEssentials plans={feed.dailyEssentials} />}
      {settings && (
        <ShopkeeperNote>
          {settings.freeDeliveryThreshold > 0 ? <>Free delivery on orders above {formatINR(settings.freeDeliveryThreshold)}. </> : null}
          {settings.codEnabled ? "Pay in cash or UPI when your order arrives. " : null}
          {settings.coinMaxRedeemPercent > 0 ? `Use GroLo Coins for up to ${settings.coinMaxRedeemPercent}% of an order.` : null}
        </ShopkeeperNote>
      )}
    </div>
  );
}

export function StoreFeedSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading the market" className="space-y-10">
      <div className="h-44 animate-pulse rounded-2xl bg-cream sm:h-56" />
      <div className="grid grid-cols-4 gap-3 sm:grid-cols-6 lg:grid-cols-8">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="aspect-square animate-pulse rounded-full bg-cream" />
        ))}
      </div>
      <div className="h-96 animate-pulse rounded-2xl bg-cream" />
    </div>
  );
}
