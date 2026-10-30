import { AppError } from "../../shared/errors/app-error.js";
import { prisma, type Db } from "../../infra/db/prisma.js";
import { audit } from "../audit/audit.service.js";
import type { AuditActor } from "../audit/audit.types.js";
import { getSettings } from "../settings/settings.service.js";
import type { ExtraInput, ExtraUpdate } from "./extras.schema.js";

/** Bill add-ons that are not stock: carry bags, packing. */

async function assertRate(db: Db, rateBps: number | undefined) {
  if (rateBps === undefined) return;
  const { gstRatesBps } = await getSettings(db);
  if (!gstRatesBps.includes(rateBps)) throw new AppError("VALIDATION_ERROR", "Choose one of the GST rates in settings", [{ path: "gstRateBps", message: "Not an allowed rate" }]);
}

export function listExtras(vendorId: string, { activeOnly = false } = {}) {
  return prisma.vendorExtra.findMany({ where: { vendorId, ...(activeOnly ? { isActive: true } : {}) }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
}

export async function createExtra(vendorId: string, input: ExtraInput, actor: AuditActor) {
  await assertRate(prisma, input.gstRateBps);
  return prisma.$transaction(async (tx) => {
    const extra = await tx.vendorExtra.create({ data: { ...input, vendorId } });
    await audit(tx, actor, { action: "extra.create", entity: "vendor_extra", entityId: extra.id, vendorId, data: { name: extra.name, price: extra.price } });
    return extra;
  });
}

export async function updateExtra(vendorId: string, id: string, input: ExtraUpdate, actor: AuditActor) {
  await assertRate(prisma, input.gstRateBps);
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.vendorExtra.updateMany({ where: { id, vendorId }, data: input });
    if (count === 0) throw AppError.notFound("Extra");
    await audit(tx, actor, { action: "extra.update", entity: "vendor_extra", entityId: id, vendorId, data: input });
    return tx.vendorExtra.findUniqueOrThrow({ where: { id } });
  });
}

export async function deleteExtra(vendorId: string, id: string, actor: AuditActor) {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.vendorExtra.deleteMany({ where: { id, vendorId } });
    if (count === 0) throw AppError.notFound("Extra");
    await audit(tx, actor, { action: "extra.delete", entity: "vendor_extra", entityId: id, vendorId });
    return { deleted: true };
  });
}
