import type { ReturnPolicy } from "../../generated/prisma/client.js";
import { prisma, type Db } from "../../infra/db/prisma.js";
import { AppError } from "../../shared/errors/app-error.js";
import { audit } from "../audit/audit.service.js";
import type { AuditActor } from "../audit/audit.types.js";
import { getSettings } from "../settings/settings.service.js";
import { isOwner } from "../vendors/owner-pin.service.js";
import { resolveRule, type Rule } from "./return-policy.js";

const level = { returnPolicy: true, returnHours: true } as const;

/** The return rule of each product at each shop, keyed by `ruleKey`. `vendorId` null = the admin's rule. */
export async function returnRules(db: Db, wanted: { productId: string; vendorId: string | null }[]): Promise<Map<string, Rule>> {
  const rules = new Map<string, Rule>();
  if (wanted.length === 0) return rules;
  const vendorIds = [...new Set(wanted.flatMap((row) => row.vendorId ?? []))];
  const [settings, products] = await Promise.all([
    getSettings(db),
    db.product.findMany({
      where: { id: { in: [...new Set(wanted.map((row) => row.productId))] } },
      select: { id: true, categoryId: true, ...level, category: { select: { parentId: true, ...level, parent: { select: level } } } },
    }),
  ]);
  const categoryIds = [...new Set(products.flatMap((product) => [product.categoryId, product.category.parentId ?? []].flat()))];
  const own = vendorIds.length > 0 ? await db.vendorReturnPolicy.findMany({ where: { vendorId: { in: vendorIds }, categoryId: { in: categoryIds } }, select: { vendorId: true, categoryId: true, policy: true, hours: true } }) : [];
  const ownBy = new Map(own.map((row) => [`${row.vendorId}:${row.categoryId}`, row]));
  const productBy = new Map(products.map((product) => [product.id, product]));
  for (const { productId, vendorId } of wanted) {
    const product = productBy.get(productId);
    if (!product) continue;
    const shop = [ownBy.get(`${vendorId}:${product.categoryId}`), ownBy.get(`${vendorId}:${product.category.parentId}`)];
    rules.set(ruleKey(productId, vendorId), resolveRule(shop, [product, product.category, product.category.parent], { policy: settings.returnPolicy, hours: settings.returnHours }));
  }
  return rules;
}

export const ruleKey = (productId: string, vendorId: string | null) => `${productId}:${vendorId ?? ""}`;

/** Every category with the admin's rule and the shop's own, for the shop's and the admin's page. */
export async function listShopPolicies(vendorId: string) {
  const [settings, categories, own] = await Promise.all([
    getSettings(prisma),
    prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, parentId: true, ...level, parent: { select: level } },
    }),
    prisma.vendorReturnPolicy.findMany({ where: { vendorId }, select: { categoryId: true, policy: true, hours: true, updatedAt: true } }),
  ]);
  const ownBy = new Map(own.map((row) => [row.categoryId, row]));
  const store = { policy: settings.returnPolicy, hours: settings.returnHours };
  return categories.map((category) => {
    const mine = ownBy.get(category.id);
    const parents = category.parentId ? ownBy.get(category.parentId) : undefined;
    return {
      categoryId: category.id,
      name: category.name,
      parentId: category.parentId,
      admin: resolveRule([], [category, category.parent], store),
      own: mine ? { policy: mine.policy, hours: mine.hours, updatedAt: mine.updatedAt } : null,
      /** What customers get at this shop. */
      effective: resolveRule([mine, parents], [category, category.parent], store),
    };
  });
}

async function assertMayChange(actor: AuditActor) {
  if (actor.role !== "ADMIN" && !(await isOwner(actor))) throw AppError.forbidden("Only the owner can change return rules");
}

/** Sets the shop's rule for a category. New orders only: each order item keeps the rule it was sold with. */
export async function setShopPolicy(vendorId: string, categoryId: string, input: { policy: ReturnPolicy; hours?: number | null }, actor: AuditActor) {
  await assertMayChange(actor);
  const category = (await listShopPolicies(vendorId)).find((row) => row.categoryId === categoryId);
  if (!category) throw AppError.notFound("Category");
  if (input.hours && input.hours < category.admin.hours) throw AppError.badRequest(`Give customers at least ${category.admin.hours} hours, the store's limit for ${category.name}`);
  const data = { policy: input.policy, hours: input.hours ?? null, updatedById: actor.id };
  await prisma.$transaction(async (tx) => {
    if (!(await tx.vendor.count({ where: { id: vendorId } }))) throw AppError.notFound("Vendor");
    await tx.vendorReturnPolicy.upsert({ where: { vendorId_categoryId: { vendorId, categoryId } }, update: data, create: { vendorId, categoryId, ...data } });
    await audit(tx, actor, { action: "return_policy.set", entity: "category", entityId: categoryId, vendorId, data: { category: category.name, policy: input.policy, hours: input.hours ?? null } });
  });
  return listShopPolicies(vendorId);
}

/** Back to the admin's rule. */
export async function removeShopPolicy(vendorId: string, categoryId: string, actor: AuditActor) {
  await assertMayChange(actor);
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.vendorReturnPolicy.deleteMany({ where: { vendorId, categoryId } });
    if (count > 0) await audit(tx, actor, { action: "return_policy.remove", entity: "category", entityId: categoryId, vendorId });
  });
  return listShopPolicies(vendorId);
}
