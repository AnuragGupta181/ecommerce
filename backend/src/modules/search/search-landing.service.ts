import { cached } from "../../infra/cache/cached.js";
import { cacheKeys } from "../../infra/cache/cache-keys.js";
import { prisma } from "../../infra/db/prisma.js";
import type { Point } from "../geo/geo.types.js";
import { loadOffers } from "../listings/offers.service.js";
import { cardsFromOffers, productCardSelect, variantIdsOf } from "../products/products.presenter.js";
import { productRailRows } from "../products/products.service.js";
import { wishlistedIds } from "../wishlist/wishlist.service.js";
import { trendingSearches } from "./search-terms.service.js";

const NEW_ARRIVAL_DAYS = 30;
const RAIL_SIZE = 10;
const POPULAR_CATEGORIES = 8;

/** Same rule as the home "New arrivals" rail; ids only, so prices stay live. */
function newArrivalIds() {
  return cached(cacheKeys.data("search-landing", "new"), { ttlSeconds: 600, l1Seconds: 60, versions: ["search"] }, async () => {
    const since = new Date(Date.now() - NEW_ARRIVAL_DAYS * 24 * 60 * 60 * 1000);
    const rows = await productRailRows({ createdAt: { gte: since } }, [{ createdAt: "desc" }], RAIL_SIZE);
    return rows.map((row) => row.id);
  });
}

/** Categories whose products sell most, as chips. */
function popularCategories() {
  return cached(cacheKeys.data("search-landing", "categories"), { ttlSeconds: 1_800, l1Seconds: 120, versions: ["catalog"] }, async () => {
    const groups = await prisma.product.groupBy({ by: ["categoryId"], where: { isActive: true }, _sum: { soldCount: true }, orderBy: { _sum: { soldCount: "desc" } }, take: POPULAR_CATEGORIES * 2 });
    const categories = await prisma.category.findMany({ where: { id: { in: groups.map((group) => group.categoryId) }, isActive: true }, select: { id: true, name: true, slug: true, imageUrl: true } });
    const byId = new Map(categories.map((category) => [category.id, category]));
    return groups.flatMap((group) => byId.get(group.categoryId) ?? []).slice(0, POPULAR_CATEGORIES);
  });
}

/** Products from the shopper's delivered orders, most recent first. */
async function buyAgainIds(userId: string | undefined): Promise<string[]> {
  if (!userId) return [];
  const items = await prisma.orderItem.findMany({
    where: { order: { userId, status: "DELIVERED" } },
    orderBy: { order: { createdAt: "desc" } },
    select: { productId: true },
    take: 60,
  });
  return [...new Set(items.map((item) => item.productId))].slice(0, RAIL_SIZE);
}

/**
 * Everything the search screen shows before the shopper types, in one call. Recent searches and
 * recently viewed ids stay on the device; the viewed ids come in so their cards carry live prices.
 */
export async function searchLanding(viewed: string[], userId: string | undefined, point: Point | null) {
  const [trending, categories, newIds, buyIds] = await Promise.all([trendingSearches(10), popularCategories(), newArrivalIds(), buyAgainIds(userId)]);
  const wanted = [...new Set([...viewed, ...buyIds, ...newIds])];
  const rows = await prisma.product.findMany({ where: { id: { in: wanted }, isActive: true }, select: productCardSelect });
  const [wishlisted, byVariant] = await Promise.all([wishlistedIds(userId, rows.map((row) => row.id)), loadOffers(prisma, variantIdsOf(rows), point)]);
  const byId = new Map(rows.map((row) => [row.id, row]));
  // One offers query for all three rails; each rail keeps its own order.
  const rail = (ids: string[]) => cardsFromOffers(ids.flatMap((id) => byId.get(id) ?? []), wishlisted, byVariant);
  return {
    recentlyViewed: rail(viewed),
    trending,
    popularCategories: categories,
    buyAgain: rail(buyIds),
    newArrivals: rail(newIds),
  };
}
