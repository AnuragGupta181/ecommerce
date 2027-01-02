import { z } from "zod";
import { patchOf } from "../../shared/utils/patch-schema.js";
import { paginationQuery } from "../../shared/utils/pagination.js";
import { passwordSchema, phoneSchema } from "../auth/auth.schema.js";
import { branchInputSchema } from "../branches/branch.schema.js";

const email = z.email().trim().toLowerCase();

export const ownerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email,
  phone: phoneSchema,
  password: passwordSchema,
});

export const vendorProfileSchema = z.object({
  shopName: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).default(""),
  logoUrl: z.string().trim().max(500).nullish(),
  phone: phoneSchema,
  email,
  address: z.string().trim().min(5).max(300),
  gstin: z.string().trim().toUpperCase().max(20).nullish(),
  idProofType: z.string().trim().max(40).nullish(),
  idProofNumber: z.string().trim().max(40).nullish(),
  idProofUrl: z.string().trim().max(500).nullish(),
  payoutUpi: z.string().trim().max(100).nullish(),
  payoutDetails: z.string().trim().max(500).nullish(),
  /** UPI id shown as a QR at the counter; payoutUpi when empty. */
  counterUpi: z.string().trim().regex(/^[\w.-]{2,}@[a-zA-Z]{2,}$/, "Enter a UPI id like shop@okicici").nullish(),
  /** First warning this many days before a batch expires. No default, so a partial update never resets it. */
  expiryAlertDays: z.number().int().min(1).max(90).optional(),
  /** Staff discount limit without the owner's PIN, basis points (1000 = 10%). */
  staffMaxDiscountBps: z.number().int().min(0).max(10_000).optional(),
  counterReturnDays: z.number().int().min(0).max(90).optional(),
  // NOT FINAL: to be replaced by policies per category (ADR 0016). See docs/RAZORPAY.md, "Code to correct".
  /** Return rules customers see before they buy. They apply to new orders only. */
  onlineReturn: z.boolean().optional(),
  replaceAtShop: z.boolean().optional(),
  refundAtShop: z.boolean().optional(),
  gstScheme: z.enum(["REGULAR", "COMPOSITION", "UNREGISTERED"]).optional(),
  /** Start of bill numbers, e.g. SHARMA → SHARMA/2026-27/000123. */
  billPrefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,10}$/, "2 to 10 letters or digits").nullish(),
});

/** Public signup: the owner login, the shop and its first branch. Starts PENDING. */
export const vendorSignupSchema = z.object({
  owner: ownerSchema,
  shop: vendorProfileSchema,
  branch: branchInputSchema,
});

/** Admin-created vendors are approved straight away and can have a custom commission. */
export const adminCreateVendorSchema = vendorSignupSchema.extend({
  commissionBps: z.number().int().min(0).max(5000).default(1000),
  subscriptionsEnabled: z.boolean().default(false),
});

export const vendorProfileUpdateSchema = patchOf(vendorProfileSchema).extend({
  subscriptionsEnabled: z.boolean().optional(),
});

export const adminVendorUpdateSchema = vendorProfileUpdateSchema.extend({
  commissionBps: z.number().int().min(0).max(5000).optional(),
});

export const vendorStatusActionSchema = z.object({
  action: z.enum(["approve", "reject", "suspend", "reactivate"]),
  reason: z.string().trim().max(500).optional(),
});

export const vendorListQuery = paginationQuery.extend({
  q: z.string().trim().max(100).optional(),
  status: z.enum(["PENDING", "APPROVED", "REJECTED", "SUSPENDED"]).optional(),
});

export const staffInputSchema = ownerSchema;

export type VendorSignupInput = z.infer<typeof vendorSignupSchema>;
export type AdminCreateVendorInput = z.infer<typeof adminCreateVendorSchema>;
export type VendorProfileUpdate = z.infer<typeof vendorProfileUpdateSchema>;
export type AdminVendorUpdate = z.infer<typeof adminVendorUpdateSchema>;
export type VendorStatusAction = z.infer<typeof vendorStatusActionSchema>;
export type VendorListQuery = z.infer<typeof vendorListQuery>;
export type StaffInput = z.infer<typeof staffInputSchema>;

export const ownerPinSchema = z.object({ pin: z.string().regex(/^\d{4,6}$/, "PIN is 4 to 6 digits"), currentPin: z.string().regex(/^\d{4,6}$/).optional() });

