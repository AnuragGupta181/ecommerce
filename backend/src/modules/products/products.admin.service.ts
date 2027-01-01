import type { GstStatus, Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../../shared/errors/app-error.js";
import { discountPercent } from "../../shared/utils/money.js";
import { pageMeta, toSkipTake } from "../../shared/utils/pagination.js";
import { prisma, type Db } from "../../infra/db/prisma.js";
import { uniqueSlug } from "../../shared/utils/unique-slug.js";
import { applyStockChange } from "../inventory/inventory.service.js";
import { queueIndexProduct, searchProductIds } from "../search/search-index.service.js";
import { queueSearchTags, syncSearchProfile } from "../search/search-profile.service.js";
import { assertGstRate, gstForNewProduct, gstStatusAfterEdit } from "../gst/gst.service.js";
import { rankedPage } from "./ranked-page.js";
import type { AdminProductListQuery, ProductInput, ProductUpdate, VariantInput } from "./products.schema.js";

/** Keeps the denormalised listing columns in sync with the cheapest active variant. */
export async function recomputeProductSummary(db: Db, productId: string) {
  const cheapest = await db.productVariant.findFirst({
    where: { productId, isActive: true },
    orderBy: [{ price: "asc" }, { sortOrder: "asc" }],
    select: { price: true, mrp: true },
  });
  await db.product.update({
    where: { id: productId },
    data: {
      minPrice: cheapest?.price ?? 0,
      minMrp: cheapest?.mrp ?? 0,
      discountPercent: cheapest ? discountPercent(cheapest.mrp, cheapest.price) : 0,
    },
  });
}

const slugTaken = (excludeId?: string) => async (slug: string) =>
  (await prisma.product.count({ where: { slug, id: excludeId ? { not: excludeId } : undefined } })) > 0;

async function assertReferences(db: Db, categoryId?: string, brandId?: string | null, gstRateBps?: number) {
  if (categoryId && !(await db.category.count({ where: { id: categoryId } }))) {
    throw AppError.badRequest("Category not found");
  }
  if (brandId && !(await db.brand.count({ where: { id: brandId } }))) {
    throw AppError.badRequest("Brand not found");
  }
  await assertGstRate(db, gstRateBps);
}

/** Grams and pieces cannot be swapped under stock that is already counted in the other unit. */
async function assertUnitChangeAllowed(db: Db, variantId: string, unit: VariantInput["unit"]) {
  const current = await db.productVariant.findUniqueOrThrow({ where: { id: variantId }, select: { unit: true, label: true } });
  if (current.unit === unit) return;
  const stocked = await db.stockBatch.count({ where: { qtyLeft: { gt: 0 }, branchStock: { variantId } } });
  if (stocked > 0) throw AppError.badRequest(`${current.label} still has shop stock counted in ${current.unit === "WEIGHT" ? "grams" : "pieces"}; sell or write it off before changing the unit`);
}

function variantData(variant: VariantInput, index: number) {
  return {
    sku: variant.sku,
    barcode: variant.barcode ?? null,
    unit: variant.unit,
    label: variant.label,
    attributes: variant.attributes,
    mrp: variant.mrp,
    price: variant.price,
    lowStockThreshold: variant.lowStockThreshold,
    isActive: variant.isActive,
    sortOrder: index,
  };
}

async function createVariant(db: Db, productId: string, variant: VariantInput, index: number, actorId: string) {
  const created = await db.productVariant.create({
    data: { ...variantData(variant, index), productId, stock: 0 },
  });
  await applyStockChange(db, {
    variantId: created.id,
    delta: variant.stock,
    type: "IN",
    reason: "Initial stock",
    actorId,
  });
}

/** Upserts the submitted variants; removed ones are deleted, or deactivated if they appear in orders. */
async function syncVariants(db: Db, productId: string, variants: VariantInput[], actorId: string) {
  const existing = await db.productVariant.findMany({
    where: { productId },
    select: { id: true, _count: { select: { orderItems: true } } },
  });
  const existingIds = new Set(existing.map((variant) => variant.id));
  const keptIds = new Set(variants.map((variant) => variant.id).filter((id): id is string => !!id && existingIds.has(id)));

  for (const variant of existing) {
    if (keptIds.has(variant.id)) continue;
    if (variant._count.orderItems > 0) {
      await db.productVariant.update({ where: { id: variant.id }, data: { isActive: false } });
    } else {
      await db.productVariant.delete({ where: { id: variant.id } });
    }
  }

  for (const [index, variant] of variants.entries()) {
    if (variant.id && keptIds.has(variant.id)) {
      await assertUnitChangeAllowed(db, variant.id, variant.unit);
      await db.productVariant.update({ where: { id: variant.id }, data: variantData(variant, index) });
    } else {
      await createVariant(db, productId, variant, index, actorId);
    }
  }
}

/** Searchable by name at once; new tags (and a fresh vector) follow when the model answers. */
function afterProductSave(id: string, tagsDue: boolean) {
  queueIndexProduct(id);
  if (tagsDue) queueSearchTags(id);
}

/** `extend` runs inside the same transaction (vendors attach their listings there); with it, a shop chose the GST. */
export async function createProduct(input: ProductInput, actorId: string, extend?: (tx: Db, productId: string) => Promise<void>) {
  const slug = await uniqueSlug(input.slug ?? input.name, slugTaken());
  const { images, variants, ...fields } = input;

  const { id, tagsDue } = await prisma.$transaction(async (tx) => {
    await assertReferences(tx, fields.categoryId, fields.brandId, fields.gstRateBps);
    const product = await tx.product.create({
      data: {
        ...fields,
        ...(await gstForNewProduct(tx, fields.categoryId, fields, extend !== undefined)),
        slug,
        images: { create: images.map((image, index) => ({ url: image.url, alt: image.alt, sortOrder: index })) },
      },
    });
    for (const [index, variant] of variants.entries()) {
      await createVariant(tx, product.id, variant, index, actorId);
    }
    await recomputeProductSummary(tx, product.id);
    if (extend) await extend(tx, product.id);
    return { id: product.id, tagsDue: await syncSearchProfile(tx, product.id) };
  });
  afterProductSave(id, tagsDue);
  return getProductAdmin(id);
}

export async function updateProduct(id: string, input: ProductUpdate, actorId: string, { byVendor = false } = {}) {
  const current = await prisma.product.findUnique({ where: { id }, select: { gstRateBps: true, hsnCode: true, gstStatus: true } });
  if (!current) throw AppError.notFound("Product");

  const { images, variants, slug: requestedSlug, ...fields } = input;
  const slug = requestedSlug ? await uniqueSlug(requestedSlug, slugTaken(id)) : undefined;

  const tagsDue = await prisma.$transaction(async (tx) => {
    await assertReferences(tx, fields.categoryId, fields.brandId, fields.gstRateBps);
    await tx.product.update({ where: { id }, data: { ...fields, slug, gstStatus: gstStatusAfterEdit(current, fields, byVendor) } });

    if (images) {
      await tx.productImage.deleteMany({ where: { productId: id } });
      await tx.productImage.createMany({
        data: images.map((image, index) => ({ productId: id, url: image.url, alt: image.alt, sortOrder: index })),
      });
    }
    if (variants) await syncVariants(tx, id, variants, actorId);
    await recomputeProductSummary(tx, id);
    return syncSearchProfile(tx, id);
  });
  afterProductSave(id, tagsDue);
  return getProductAdmin(id);
}

/** Products that appear in orders are archived to preserve order history; others are deleted. */
export async function deleteProduct(id: string) {
  const product = await prisma.product.findUnique({ where: { id }, select: { _count: { select: { orderItems: true } } } });
  if (!product) throw AppError.notFound("Product");
  if (product._count.orderItems > 0) {
    await prisma.product.update({ where: { id }, data: { isActive: false } });
    queueIndexProduct(id);
    return { archived: true };
  }
  await prisma.product.delete({ where: { id } });
  queueIndexProduct(id);
  return { archived: false };
}

export async function getProductAdmin(id: string) {
  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      category: { select: { id: true, name: true } },
      brand: { select: { id: true, name: true } },
      images: { orderBy: { sortOrder: "asc" } },
      variants: { orderBy: { sortOrder: "asc" } },
    },
  });
  if (!product) throw AppError.notFound("Product");
  return product;
}

export async function listProductsAdmin(query: AdminProductListQuery) {
  const and: Prisma.ProductWhereInput[] = [];
  // The index also matches SKU and barcode and includes archived products; Postgres is the fallback.
  const rank = query.q ? await searchProductIds(query.q, { admin: true }) : null;
  if (rank?.length) {
    and.push({ id: { in: rank } });
  } else if (query.q) {
    and.push({
      OR: [
        { name: { contains: query.q, mode: "insensitive" } },
        { slug: { contains: query.q, mode: "insensitive" } },
        { variants: { some: { sku: { contains: query.q, mode: "insensitive" } } } },
      ],
    });
  }
  if (query.categoryId) and.push({ categoryId: query.categoryId });
  if (query.brandId) and.push({ brandId: query.brandId });
  if (query.status === "active") and.push({ isActive: true });
  if (query.status === "inactive") and.push({ isActive: false });
  if (query.status === "low_stock") {
    and.push({ variants: { some: { isActive: true, stock: { gt: 0, lte: prisma.productVariant.fields.lowStockThreshold } } } });
  }
  if (query.status === "out_of_stock") and.push({ variants: { none: { isActive: true, stock: { gt: 0 } } } });
  if (query.tagStatus === "pending") and.push({ OR: [{ searchProfile: { is: { status: "PENDING" } } }, { searchProfile: { is: null } }] });
  if (query.tagStatus === "ready") and.push({ searchProfile: { is: { status: "READY" } } });
  if (query.tagStatus === "failed") and.push({ searchProfile: { is: { status: "FAILED" } } });

  if (query.gstStatus === "todo") and.push({ gstStatus: { not: "CONFIRMED" } });
  else if (query.gstStatus) and.push({ gstStatus: query.gstStatus.toUpperCase() as GstStatus });

  const where: Prisma.ProductWhereInput = { AND: and };
  const byRank = rank?.length ? await rankedPage(where, rank, query) : null;
  const [rows, total] = await Promise.all([
    prisma.product.findMany({
      where: byRank ? { id: { in: byRank.pageIds } } : where,
      orderBy: { updatedAt: "desc" },
      ...(byRank ? {} : toSkipTake(query)),
      select: {
        id: true,
        name: true,
        slug: true,
        isActive: true,
        isFeatured: true,
        minPrice: true,
        minMrp: true,
        discountPercent: true,
        soldCount: true,
        gstRateBps: true,
        hsnCode: true,
        gstStatus: true,
        ratingAvg: true,
        updatedAt: true,
        category: { select: { name: true } },
        brand: { select: { name: true } },
        images: { take: 1, orderBy: { sortOrder: "asc" }, select: { url: true } },
        variants: { where: { isActive: true }, select: { stock: true } },
        searchProfile: { select: { status: true } },
      },
    }),
    byRank ? byRank.total : prisma.product.count({ where }),
  ]);
  byRank?.sortByRank(rows);

  return {
    items: rows.map(({ images, variants, category, brand, searchProfile, ...row }) => ({
      ...row,
      tagStatus: searchProfile?.status ?? "PENDING",
      category: category.name,
      brand: brand?.name ?? null,
      imageUrl: images[0]?.url ?? null,
      variantCount: variants.length,
      totalStock: variants.reduce((sum, variant) => sum + variant.stock, 0),
    })),
    meta: pageMeta(query, total),
  };
}
