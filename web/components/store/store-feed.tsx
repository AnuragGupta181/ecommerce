import { ErrorBoard } from "@/components/ui/error-board";
import { ApiError } from "@/lib/api-error";
import { listingHref } from "@/lib/listing";
import { backend } from "@/lib/server/backend";
import type { HomeFeed } from "@/lib/types";
import { BannerBoard } from "./banner-board";
import { DailyEssentials } from "./daily-essentials";
import { NearbyStalls } from "./nearby-stalls";
import { HomeShelf } from "./home-shelf";
import { CategoryBaskets } from "./sections";

/** Rails ranked across the whole catalogue need a few products before the ranking means anything. */
const RANKED_RAILS = new Set(["deals", "bestsellers", "top_rated", "new", "budget"]);
const MIN_RANKED_ITEMS = 6;

function showRail(rail: HomeFeed["rails"][number]): boolean {
  return rail.items.length >= (RANKED_RAILS.has(rail.key) ? MIN_RANKED_ITEMS : 1);
}

/**
 * Request-time half of the store: prices, shops and stock depend on the shopper and their location.
 * Shops and daily essentials need a location, so they appear only once the shopper picks an area.
 */
export async function StoreFeed() {
  let feed: HomeFeed;
  try {
    feed = await backend.get<HomeFeed>("/home");
  } catch (error) {
    return <ErrorBoard title="The market is setting up" message={error instanceof ApiError ? error.message : "We couldn't load the stalls. Please try again in a moment."} />;
  }

  const banners = [...feed.banners.carousel, ...feed.banners.strip];
  const rails = new Map(feed.rails.filter(showRail).map((rail) => [rail.key, rail]));
  const shelf = (key: string, first = false) => {
    const rail = rails.get(key);
    rails.delete(key);
    return rail ? <HomeShelf key={rail.key} title={rail.title} items={rail.items} href={listingHref(rail.query, rail.title)} first={first} /> : null;
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {feed.shops && <NearbyStalls shops={feed.shops} />}
      <CategoryBaskets categories={feed.categories} />
      {shelf("deals", true)}
      <BannerBoard banners={banners} />
      {feed.dailyEssentials && <DailyEssentials plans={feed.dailyEssentials} />}
      {shelf("fresh_groceries")}
      {shelf("medicines_wellness")}
      {shelf("bestsellers")}
      {shelf("top_rated")}
      {shelf("new")}
      {shelf("budget")}
      {/* Rails the backend adds later still show, after the ones placed above. */}
      {[...rails.keys()].map((key) => shelf(key))}
    </div>
  );
}

export function StoreFeedSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading the market" className="space-y-5">
      <div className="h-28 animate-pulse rounded-xl bg-cream sm:h-36" />
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-64 w-[calc(50%-0.25rem)] shrink-0 animate-pulse rounded-xl bg-cream sm:w-44" />
        ))}
      </div>
    </div>
  );
}
