import { prisma } from "../../infra/db/prisma.js";
import { AppError } from "../../shared/errors/app-error.js";
import { audit } from "../audit/audit.service.js";
import type { AuditActor } from "../audit/audit.types.js";
import { queueIndexProduct } from "./search-index.service.js";
import { emptyTags, generateSearchTags } from "./search-profile.service.js";
import { TAG_BUCKETS, type TagBucket, type TagEdit } from "./search-tags.schema.js";

/** Who may write: admins any product, a vendor only products their shop created. */
export type TagScope = { kind: "admin" } | { kind: "vendor"; vendorId: string };

async function assertCanEdit(productId: string, scope: TagScope) {
  const product = await prisma.product.findUnique({ where: { id: productId }, select: { createdByVendorId: true } });
  if (!product) throw AppError.notFound("Product");
  if (scope.kind === "vendor" && product.createdByVendorId !== scope.vendorId) {
    throw AppError.forbidden("You can only edit search tags of products your shop created");
  }
  return product;
}

/** Tags grouped by bucket plus where they came from. Readable by any vendor: tags are not private. */
export async function getSearchTags(productId: string, scope: TagScope) {
  const product = await prisma.product.findUnique({ where: { id: productId }, select: { createdByVendorId: true, searchProfile: true } });
  if (!product) throw AppError.notFound("Product");
  const profile = product.searchProfile;
  const tags = profile ?? emptyTags();
  return {
    productId,
    status: profile?.status ?? "PENDING",
    attempts: profile?.attempts ?? 0,
    lastError: profile?.lastError ?? null,
    provider: profile?.provider ?? null,
    model: profile?.model ?? null,
    generatedAt: profile?.generatedAt ?? null,
    lockedBuckets: (profile?.lockedBuckets ?? []) as TagBucket[],
    buckets: Object.fromEntries(TAG_BUCKETS.map((bucket) => [bucket, tags[bucket]])) as Record<TagBucket, string[]>,
    canEdit: scope.kind === "admin" || product.createdByVendorId === scope.vendorId,
  };
}

export async function updateSearchTags(productId: string, input: TagEdit, scope: TagScope, actor: AuditActor) {
  await assertCanEdit(productId, scope);
  const edited = TAG_BUCKETS.filter((bucket) => input.buckets[bucket] !== undefined);
  if (edited.length === 0) throw AppError.badRequest("Send at least one tag group");
  const values = Object.fromEntries(edited.map((bucket) => [bucket, input.buckets[bucket]]));

  await prisma.$transaction(async (tx) => {
    const current = await tx.productSearchProfile.findUnique({ where: { productId }, select: { lockedBuckets: true } });
    const lockedBuckets = [...new Set([...(current?.lockedBuckets ?? []), ...edited])];
    await tx.productSearchProfile.upsert({ where: { productId }, create: { productId, ...values, lockedBuckets }, update: { ...values, lockedBuckets } });
    await audit(tx, actor, { action: "product.search_tags.update", entity: "product", entityId: productId, vendorId: scope.kind === "vendor" ? scope.vendorId : undefined, data: { buckets: edited } });
  });
  queueIndexProduct(productId, { embed: true });
  return getSearchTags(productId, scope);
}

/**
 * Asks the model again now (a few seconds) instead of waiting for the cron. The buckets named are
 * unlocked first; other hand-edited buckets keep their values.
 */
export async function regenerateSearchTags(productId: string, buckets: TagBucket[], scope: TagScope, actor: AuditActor) {
  await assertCanEdit(productId, scope);
  await prisma.$transaction(async (tx) => {
    const current = await tx.productSearchProfile.findUnique({ where: { productId }, select: { lockedBuckets: true } });
    const lockedBuckets = (current?.lockedBuckets ?? []).filter((bucket) => !buckets.includes(bucket as TagBucket));
    await tx.productSearchProfile.upsert({ where: { productId }, create: { productId }, update: { lockedBuckets } });
    await audit(tx, actor, { action: "product.search_tags.regenerate", entity: "product", entityId: productId, vendorId: scope.kind === "vendor" ? scope.vendorId : undefined, data: { buckets } });
  });
  const outcome = await generateSearchTags(productId, { force: true });
  if (outcome === "busy") throw AppError.conflict("Tags for this product are being generated right now; try again in a minute");
  if (outcome === "failed") {
    const { lastError } = await prisma.productSearchProfile.findUniqueOrThrow({ where: { productId }, select: { lastError: true } });
    throw AppError.serviceUnavailable(`Could not generate tags: ${lastError ?? "AI unavailable"}`);
  }
  return getSearchTags(productId, scope);
}
