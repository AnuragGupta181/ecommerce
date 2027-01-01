import type { GstScheme, GstStatus } from "../../generated/prisma/client.js";
import { AppError } from "../../shared/errors/app-error.js";
import type { Db } from "../../infra/db/prisma.js";
import { gstSplit } from "../pricing/pricing.js";
import { getSettings } from "../settings/settings.service.js";
import { isInterState } from "./gst-identity.js";

export type GstChoice = { gstRateBps?: number; hsnCode?: string | null };

export async function assertGstRate(db: Db, gstRateBps: number | null | undefined) {
  if (gstRateBps === undefined || gstRateBps === null) return;
  const { gstRatesBps } = await getSettings(db);
  if (gstRatesBps.includes(gstRateBps)) return;
  throw new AppError("VALIDATION_ERROR", "Choose one of the GST rates in settings", [{ path: "gstRateBps", message: `Allowed: ${gstRatesBps.map((rate) => `${rate / 100}%`).join(", ")}` }]);
}

/** A category's own GST default, else its parent's. */
export async function categoryGst(db: Db, categoryId: string): Promise<{ gstRateBps: number | null; hsnCode: string | null }> {
  const select = { gstRateBps: true, hsnCode: true } as const;
  const category = await db.category.findUnique({ where: { id: categoryId }, select: { ...select, parent: { select } } });
  // Rate and HSN belong together, so they come from the same level.
  const source = category?.gstRateBps != null ? category : category?.parent;
  return { gstRateBps: source?.gstRateBps ?? null, hsnCode: source?.hsnCode ?? null };
}

/**
 * GST for a new product: what was typed, else the category's default, else UNSET (never a silent
 * 0%). The admin's choice is final; a shop's choice is final only when it matches the category.
 */
export async function gstForNewProduct(db: Db, categoryId: string, input: GstChoice, byVendor: boolean) {
  const fallback = await categoryGst(db, categoryId);
  const gstRateBps = input.gstRateBps ?? fallback.gstRateBps;
  const hsnCode = input.hsnCode ?? (input.gstRateBps === undefined || input.gstRateBps === fallback.gstRateBps ? fallback.hsnCode : null);
  if (gstRateBps === null) return { gstRateBps: 0, hsnCode, gstStatus: "UNSET" as GstStatus };
  const matches = gstRateBps === fallback.gstRateBps && hsnCode === fallback.hsnCode;
  return { gstRateBps, hsnCode, gstStatus: (byVendor && !matches ? "NEEDS_REVIEW" : "CONFIRMED") as GstStatus };
}

/** GST status after an edit, or undefined when the edit leaves GST alone. */
export function gstStatusAfterEdit(current: { gstRateBps: number; hsnCode: string | null; gstStatus: GstStatus }, input: GstChoice, byVendor: boolean): GstStatus | undefined {
  if (!byVendor) return input.gstRateBps === undefined ? undefined : "CONFIRMED";
  const rateChanged = input.gstRateBps !== undefined && (input.gstRateBps !== current.gstRateBps || current.gstStatus === "UNSET");
  const hsnChanged = input.hsnCode !== undefined && input.hsnCode !== current.hsnCode;
  if (!rateChanged && !(hsnChanged && current.gstStatus !== "UNSET")) return undefined;
  return "NEEDS_REVIEW";
}

/** The GST saved on an order line, so a later rate change never rewrites an old invoice. */
export function orderLineGst(lineTotal: number, product: { gstRateBps: number; hsnCode: string | null; gstStatus: GstStatus }, scheme: GstScheme) {
  if (product.gstStatus === "UNSET") return { hsnCode: product.hsnCode, gstRateBps: null, taxable: null, tax: null };
  const { taxable, tax } = scheme === "REGULAR" ? gstSplit(lineTotal, product.gstRateBps) : { taxable: lineTotal, tax: 0 };
  return { hsnCode: product.hsnCode, gstRateBps: product.gstRateBps, taxable, tax };
}

/** Shops without a regular GST registration may sell only inside their own state. */
export const mayShip = (scheme: GstScheme, shopState: string, customerState: string) => scheme === "REGULAR" || !isInterState(shopState, customerState);

export const otherStateError = (shopName: string) => new AppError("SHOP_UNAVAILABLE", `${shopName} can deliver only inside its own state. Choose another shop or address.`);

/**
 * A platform may list a shop only with a GSTIN, or, for a small shop without one, the GST
 * portal's enrolment number for selling through e-commerce (Notification 34/2023).
 */
export function assertGstReady(shop: { gstScheme: GstScheme; gstin: string | null; gstEnrolmentNo: string | null }) {
  if (shop.gstScheme !== "UNREGISTERED") {
    if (!shop.gstin) throw AppError.badRequest("This shop says it is GST registered but has no GSTIN. Add it before approving.");
    return;
  }
  if (shop.gstin) throw AppError.badRequest("This shop has a GSTIN but is marked as not registered. Set its GST type before approving.");
  if (!shop.gstEnrolmentNo) throw AppError.badRequest("This shop has no GSTIN. Add its GST enrolment number for e-commerce before approving.");
}
