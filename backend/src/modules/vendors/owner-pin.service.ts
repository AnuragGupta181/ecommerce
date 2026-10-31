import { AppError } from "../../shared/errors/app-error.js";
import { hashPassword, verifyPassword } from "../../shared/utils/password.js";
import { prisma } from "../../infra/db/prisma.js";
import { audit } from "../audit/audit.service.js";
import type { AuditActor } from "../audit/audit.types.js";

/**
 * The owner's PIN lets staff at the counter do owner-only things (big discounts, lower prices,
 * refunds, write-offs) with the owner standing by. Five wrong tries lock it for 15 minutes.
 */

const MAX_TRIES = 5;
const LOCK_MS = 15 * 60_000;

async function vendorRoleOf(actor: AuditActor) {
  const user = await prisma.user.findUnique({ where: { id: actor.id }, select: { vendorRole: true } });
  return user?.vendorRole ?? null;
}

export async function isOwner(actor: AuditActor) {
  return (await vendorRoleOf(actor)) === "OWNER";
}

export async function setOwnerPin(vendorId: string, actor: AuditActor, input: { pin: string; currentPin?: string }) {
  if (!(await isOwner(actor))) throw AppError.forbidden("Only the owner can set the PIN");
  const vendor = await prisma.vendor.findUniqueOrThrow({ where: { id: vendorId }, select: { ownerPinHash: true } });
  if (vendor.ownerPinHash && !(input.currentPin && (await verifyPassword(input.currentPin, vendor.ownerPinHash)))) {
    throw AppError.badRequest("Enter the current PIN to change it");
  }
  const ownerPinHash = await hashPassword(input.pin);
  await prisma.$transaction(async (tx) => {
    await tx.vendor.update({ where: { id: vendorId }, data: { ownerPinHash, pinFailedCount: 0, pinLockedUntil: null } });
    await audit(tx, actor, { action: "vendor.owner_pin", entity: "vendor", entityId: vendorId, vendorId });
  });
  return { pinSet: true };
}

/**
 * Passes when the actor is the owner, or when `pin` is the owner's PIN. Returns who approved.
 * Runs outside the caller's transaction, so a wrong try is counted even when the action fails.
 */
export async function ownerApproval(vendorId: string, actor: AuditActor, pin: string | undefined, what: string): Promise<{ approvedBy: "OWNER" | "OWNER_PIN" }> {
  if (await isOwner(actor)) return { approvedBy: "OWNER" };
  const vendor = await prisma.vendor.findUniqueOrThrow({ where: { id: vendorId }, select: { ownerPinHash: true, pinFailedCount: true, pinLockedUntil: true } });
  if (!vendor.ownerPinHash) throw new AppError("PIN_REQUIRED", `${what} needs the owner. Ask the owner to set a PIN in Shop settings.`);
  if (vendor.pinLockedUntil && vendor.pinLockedUntil > new Date()) throw new AppError("PIN_REQUIRED", "Too many wrong PINs. Try again in 15 minutes or ask the owner.");
  if (!pin) throw new AppError("PIN_REQUIRED", `${what} needs the owner's PIN`, { needsPin: true });
  if (!(await verifyPassword(pin, vendor.ownerPinHash))) {
    const tries = vendor.pinFailedCount + 1;
    await prisma.vendor.update({ where: { id: vendorId }, data: { pinFailedCount: tries >= MAX_TRIES ? 0 : tries, pinLockedUntil: tries >= MAX_TRIES ? new Date(Date.now() + LOCK_MS) : null } });
    throw new AppError("PIN_REQUIRED", "Wrong PIN", { needsPin: true });
  }
  if (vendor.pinFailedCount) await prisma.vendor.update({ where: { id: vendorId }, data: { pinFailedCount: 0 } });
  return { approvedBy: "OWNER_PIN" };
}
