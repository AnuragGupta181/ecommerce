import type { Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../../shared/errors/app-error.js";
import { pageMeta, toSkipTake } from "../../shared/utils/pagination.js";
import { cached } from "../../infra/cache/cached.js";
import { cacheKeys } from "../../infra/cache/cache-keys.js";
import { prisma } from "../../infra/db/prisma.js";
import { sha256 } from "../../shared/utils/crypto.js";
import { categoryWithDescendantIds } from "../categories/categories.service.js";
import { listPublicCoupons } from "../coupons/coupons.service.js";
import { wishlistedIds } from "../wishlist/wishlist.service.js";
import type { Point } from "../geo/geo.types.js";
import { loadOffers, rankOffers, visibleListingWhere } from "../listings/offers.service.js";
import { searchProductIds } from "../search/search-index.service.js";
import { recordSearch, trendingSearches } from "../search/search-terms.service.js";
import { returnRules, ruleKey } from "../returns/return-rules.service.js";
import { productCardSelect, toProductCards } from "./products.presenter.js";
import { rankedPage } from "./ranked-page.js";
import type { ProductListQuery } from "./products.schema.js";

const sellable: Prisma.ProductWhereInput = { variants: { some: { isActive: true, branchStock: { some: visibleListingWhere } } } };

/** `searchIds`: the products that matched `q`; the query here only applies the other filters. */
async function buildWhere(query: ProductListQuery, searchIds?: string[]): Promise<Prisma.ProductWhereInput> {
  // Only items some approved shop actually lists are browsable.
  const and: Prisma.ProductWhereInput[] = [{ isActive: true }, sellable];

  if (query.category) and.push({ categoryId: { in: await categoryWithDescendantIds(query.category) } });
  if (query.brand?.length) and.push({ brand: { slug: { in: query.brand } } });
  if (query.minPrice !== undefined) and.push({ minPrice: { gte: query.minPrice } });
  if (query.maxPrice !== undefined) and.push({ minPrice: { lte: query.maxPrice } });
  if (query.rating !== undefined) and.push({ ratingAvg: { gte: query.rating } });
  if (query.discount !== undefined) and.push({ discountPercent: { gte: query.discount } });
  if (query.inStock) and.push({ variants: { some: { isActive: true, branchStock: { some: { ...visibleListingWhere, stock: { gt: 0 } } } } } });
  if (query.featured) and.push({ isFeatured: true });
  if (query.ids?.length) and.push({ id: { in: query.ids } });
  if (query.vendor) and.push({ variants: { some: { isActive: true, branchStock: { some: { ...visibleListingWhere, branch: { isActive: true, vendor: { slug: query.vendor, status: "APPROVED" } } } } } } });

  if (searchIds) and.push({ id: { in: searchIds } });
  return { AND: and };
}

function buildOrderBy(query: ProductListQuery): Prisma.ProductOrderByWithRelationInput[] {
  const byId: Prisma.ProductOrderByWithRelationInput = { id: "asc" };
  switch (query.sort) {
    case "popular":
      return [{ soldCount: "desc" }, byId];
    case "price_asc":
      return [{ minPrice: "asc" }, byId];
    case "price_desc":
      return [{ minPrice: "desc" }, byId];
    case "newest":
      return [{ createdAt: "desc" }, byId];
    case "discount":
      return [{ discountPercent: "desc" }, byId];
    case "rating":
      return [{ ratingAvg: "desc" }, { ratingCount: "desc" }, byId];
    case "relevance":
      return [{ isFeatured: "desc" }, { soldCount: "desc" }, { ratingAvg: "desc" }, byId];
  }
}

/** `searchProductIds` matches and ranks `q` (Hindi, Hinglish, local names); every other filter is applied here. */
async function resolveQuery(query: ProductListQuery, semantic: boolean): Promise<{ where: Prisma.ProductWhereInput; rank: string[] | null }> {
  const rank = query.q ? await searchProductIds(query.q, { semantic }) : null;
  return { where: await buildWhere(query, rank ?? undefined), rank };
}

export async function listProducts(query: ProductListQuery, userId?: string, point: Point | null = null) {
  const { where, rank } = await resolveQuery(query, true);
  const { rows, total } = rank && query.sort === "relevance" ? await relevancePage(where, rank, query) : await sortedPage(where, query);
  if (query.q && query.page === 1) void recordSearch(query.q, { zeroResults: total === 0 });

  const wishlisted = await wishlistedIds(userId, rows.map((row) => row.id));
  return { items: await toProductCards(rows, wishlisted, point, query.vendor), meta: pageMeta(query, total) };
}

async function relevancePage(where: Prisma.ProductWhereInput, rank: string[], query: ProductListQuery) {
  const page = await rankedPage(where, rank, query);
  const rows = await prisma.product.findMany({ where: { id: { in: page.pageIds } }, select: productCardSelect });
  return { rows: page.sortByRank(rows), total: page.total };
}

async function sortedPage(where: Prisma.ProductWhereInput, query: ProductListQuery) {
  const [rows, total] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy: buildOrderBy(query),
      select: productCardSelect,
      ...toSkipTake(query),
    }),
    prisma.product.count({ where }),
  ]);
  return { rows, total };
}

/** Brands and price range available for the current category/search, for the filter sheet. */
export async function getFacets(query: ProductListQuery) {
  // Same matches as the list (the query vector is cached), so every brand shown has results.
  const { where } = await resolveQuery({ ...query, brand: undefined, minPrice: undefined, maxPrice: undefined }, true);
  const [brandGroups, price] = await Promise.all([
    prisma.product.groupBy({ by: ["brandId"], where: { AND: [where, { brandId: { not: null } }] }, _count: true }),
    prisma.product.aggregate({ where, _min: { minPrice: true }, _max: { minPrice: true } }),
  ]);
  const brandIds = brandGroups.map((group) => group.brandId).filter((id): id is string => id !== null);
  const brands = await prisma.brand.findMany({
    where: { id: { in: brandIds } },
    select: { id: true, name: true, slug: true },
    orderBy: { name: "asc" },
  });
  const counts = new Map(brandGroups.map((group) => [group.brandId, group._count]));
  return {
    brands: brands.map((brand) => ({ ...brand, count: counts.get(brand.id) ?? 0 })),
    price: { min: price._min.minPrice ?? 0, max: price._max.minPrice ?? 0 },
  };
}

export async function getProductDetail(slug: string, userId?: string, point: Point | null = null) {
  const product = await prisma.product.findFirst({
    where: { slug, isActive: true },
    include: {
      brand: { select: { id: true, name: true, slug: true } },
      category: {
        select: { id: true, name: true, slug: true, parent: { select: { id: true, name: true, slug: true } } },
      },
      images: { orderBy: { sortOrder: "asc" }, select: { id: true, url: true, alt: true } },
      variants: {
        where: { isActive: true, unit: "PIECE" },
        orderBy: [{ sortOrder: "asc" }, { price: "asc" }],
        select: { id: true, sku: true, label: true, attributes: true, mrp: true, price: true, stock: true },
      },
    },
  });
  if (!product) throw AppError.notFound("Product");

  const [ratingGroups, topReviews, wishlisted, offers, shopOffers] = await Promise.all([
    prisma.review.groupBy({ by: ["rating"], where: { productId: product.id, isHidden: false }, _count: true }),
    prisma.review.findMany({
      where: { productId: product.id, isHidden: false },
      orderBy: [{ rating: "desc" }, { createdAt: "desc" }],
      take: 3,
      select: { id: true, rating: true, title: true, comment: true, createdAt: true, user: { select: { name: true } } },
    }),
    wishlistedIds(userId, [product.id]),
    listPublicCoupons(3),
    loadOffers(prisma, product.variants.map((variant) => variant.id), point),
  ]);
  const shops = [...shopOffers.values()].flat().map((offer) => offer.shop.vendorId);
  const rules = await returnRules(prisma, [...new Set([null, ...shops])].map((vendorId) => ({ productId: product.id, vendorId })));
  const best = rankOffers(product.variants.flatMap((variant) => shopOffers.get(variant.id) ?? []))[0];

  const breakdown = Object.fromEntries([5, 4, 3, 2, 1].map((star) => [star, 0])) as Record<number, number>;
  for (const group of ratingGroups) breakdown[group.rating] = group._count;

  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    description: product.description,
    highlights: product.highlights,
    specs: product.specs as { label: string; value: string }[],
    tags: product.tags,
    brand: product.brand,
    category: product.category,
    images: product.images,
    variants: product.variants.map(({ stock: _catalogStock, ...variant }) => {
      const variantOffers = shopOffers.get(variant.id) ?? [];
      const pick = variantOffers[0];
      return {
        ...variant,
        attributes: variant.attributes as Record<string, string>,
        // Price and stock of the default shop for this variant; `offers` lists every shop.
        price: pick?.price ?? variant.price,
        mrp: pick?.mrp ?? variant.mrp,
        inStock: variantOffers.some((offer) => offer.inStock),
        stock: pick?.stockLeft ?? null,
        // Each shop may have its own return rule.
        offers: variantOffers.map((offer) => ({ ...offer, returns: rules.get(ruleKey(product.id, offer.shop.vendorId))! })),
      };
    }),
    price: best?.price ?? product.minPrice,
    mrp: best?.mrp ?? product.minMrp,
    discountPercent: best?.discountPercent ?? product.discountPercent,
    rating: {
      average: Math.round(product.ratingAvg * 10) / 10,
      count: product.ratingCount,
      breakdown,
    },
    /** Used when no shop sells it now; otherwise the chosen offer's rule counts. */
    returns: rules.get(ruleKey(product.id, best?.shop.vendorId ?? null))!,
    topReviews: topReviews.map(({ user, ...review }) => ({ ...review, userName: user.name })),
    offers,
    isWishlisted: wishlisted.has(product.id),
  };
}

export async function getSimilarProducts(slug: string, userId?: string, point: Point | null = null) {
  const product = await prisma.product.findUnique({ where: { slug }, select: { id: true, categoryId: true, brandId: true } });
  if (!product) throw AppError.notFound("Product");
  const rows = await prisma.product.findMany({
    where: { isActive: true, id: { not: product.id }, categoryId: product.categoryId, ...sellable },
    orderBy: [{ soldCount: "desc" }, { ratingAvg: "desc" }],
    take: 12,
    select: productCardSelect,
  });
  const wishlisted = await wishlistedIds(userId, rows.map((row) => row.id));
  return toProductCards(rows, wishlisted, point);
}

const SUGGESTED_PRODUCTS = 6;

/**
 * Which products, categories and brands match a half-typed query. Cached per query until the index
 * or catalog changes; ids only, so prices are always live. Keyword + typo search, never an AI call.
 */
function suggestionIds(q: string) {
  const key = q.trim().toLowerCase();
  return cached(cacheKeys.data("suggest", sha256(key).slice(0, 24)), { ttlSeconds: 300, l1Seconds: 30, versions: ["search", "catalog"] }, async () => {
    const contains = { contains: key, mode: "insensitive" as const };
    const [ranked, categories, brands] = await Promise.all([
      searchProductIds(key),
      prisma.category.findMany({ where: { isActive: true, name: contains }, take: 3, select: { id: true, name: true, slug: true } }),
      prisma.brand.findMany({ where: { isActive: true, name: contains }, take: 3, select: { id: true, name: true, slug: true } }),
    ]);
    // Keep products some shop sells before cutting the list, or unlisted ones could fill it. More
    // than shown, because a listing can end while this is cached.
    const { pageIds } = await rankedPage({ isActive: true, ...sellable, id: { in: ranked } }, ranked, { page: 1, limit: SUGGESTED_PRODUCTS * 3 });
    return { productIds: pageIds, categories, brands };
  });
}

export async function getSuggestions(q: string, point: Point | null = null) {
  const { productIds, categories, brands } = await suggestionIds(q);
  const rows = await prisma.product.findMany({ where: { id: { in: productIds }, isActive: true, ...sellable }, select: productCardSelect });
  const position = new Map(productIds.map((id, i) => [id, i]));
  rows.sort((a, b) => (position.get(a.id) ?? 0) - (position.get(b.id) ?? 0));
  const cards = await toProductCards(rows.slice(0, SUGGESTED_PRODUCTS), new Set(), point);
  return {
    products: cards.map((card) => ({ id: card.id, slug: card.slug, name: card.name, imageUrl: card.imageUrl, price: card.price, mrp: card.mrp, inStock: card.inStock })),
    categories,
    brands,
  };
}

export function getTrendingSearches() {
  return trendingSearches(10);
}

/** Product cards for a curated rail on the home screen. */
export async function productRail(
  where: Prisma.ProductWhereInput,
  orderBy: Prisma.ProductOrderByWithRelationInput[],
  userId?: string,
  take = 10,
  point: Point | null = null,
) {
  const rows = await productRailRows(where, orderBy, take);
  const wishlisted = await wishlistedIds(userId, rows.map((row) => row.id));
  return toProductCards(rows, wishlisted, point);
}

/** Just the catalog rows of a rail; the caller loads offers and wishlist (see the home feed). */
export function productRailRows(where: Prisma.ProductWhereInput, orderBy: Prisma.ProductOrderByWithRelationInput[], take = 10) {
  return prisma.product.findMany({ where: { AND: [{ isActive: true }, sellable, where] }, orderBy, take, select: productCardSelect });
}
