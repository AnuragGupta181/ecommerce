import type { BannerPlacement, Prisma } from "../../generated/prisma/client.js";
import { cacheKeys } from "../../infra/cache/cache-keys.js";
import { bumpVersion, cached } from "../../infra/cache/cached.js";
import { prisma } from "../../infra/db/prisma.js";
import type { BannerInput, BannerUpdate } from "./banners.schema.js";

function liveWhere(now = new Date()): Prisma.BannerWhereInput {
  return {
    isActive: true,
    AND: [
      { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
      { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
    ],
  };
}

const publicSelect = {
  id: true,
  title: true,
  subtitle: true,
  imageUrl: true,
  linkType: true,
  linkValue: true,
  placement: true,
} satisfies Prisma.BannerSelect;

/** Short TTL because banners start and end on a schedule, which no write signals; edits bump `catalog`. */
export function listLiveBanners(placement?: BannerPlacement) {
  return cached(cacheKeys.data("banners", placement ?? "all"), { ttlSeconds: 60, l1Seconds: 15, versions: ["catalog"] }, () =>
    prisma.banner.findMany({
      where: { ...liveWhere(), ...(placement ? { placement } : {}) },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      select: publicSelect,
    }),
  );
}

export function listBannersAdmin() {
  return prisma.banner.findMany({ orderBy: [{ placement: "asc" }, { sortOrder: "asc" }] });
}

export async function createBanner(input: BannerInput) {
  const banner = await prisma.banner.create({ data: input });
  await bumpVersion("catalog");
  return banner;
}

export async function updateBanner(id: string, input: BannerUpdate) {
  const banner = await prisma.banner.update({ where: { id }, data: input });
  await bumpVersion("catalog");
  return banner;
}

export async function deleteBanner(id: string) {
  await prisma.banner.delete({ where: { id } });
  await bumpVersion("catalog");
}
