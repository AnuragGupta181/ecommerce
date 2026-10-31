import { z } from "zod";
import { paginationQuery } from "../../shared/utils/pagination.js";
import { patchOf } from "../../shared/utils/patch-schema.js";

/** Paise, up to ₹10 lakh. */
const paise = z.number().int().min(0).max(100_000_000);
const ownerPin = z.string().regex(/^\d{4,6}$/, "PIN is 4 to 6 digits").optional();
const series = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,4}$/).optional();

export const planSchema = z.object({
  name: z.string().trim().min(2).max(60),
  deposit: paise.min(10_000, "The deposit is at least ₹100"),
  bonus: paise.default(0),
  durationDays: z.number().int().min(30).max(1_095).default(365),
  isActive: z.boolean().default(true),
});
export const planPatchSchema = patchOf(planSchema);

/** Money in or out at the counter for a membership. */
const counterMoney = { mode: z.enum(["CASH", "UPI"]), reference: z.string().trim().max(60).optional(), branchId: z.string().min(1), series };

export const sellSchema = z.object({
  planId: z.string().min(1),
  phone: z.string().trim().min(10).max(20),
  name: z.string().trim().max(80).optional(),
  ...counterMoney,
});

export const refundSchema = z.object({ ...counterMoney, ownerPin });

export const membershipLookupQuery = z.object({ phone: z.string().trim().min(10).max(20), total: z.coerce.number().int().min(0).default(0) });

export const membershipListQuery = paginationQuery.extend({
  status: z.enum(["ACTIVE", "EXPIRED", "CLOSED"]).optional(),
  q: z.string().trim().max(60).optional(),
});

export const adminMembershipQuery = membershipListQuery.extend({ vendorId: z.string().min(1).optional() });

export type PlanInput = z.infer<typeof planSchema>;
export type PlanPatch = z.infer<typeof planPatchSchema>;
export type SellInput = z.infer<typeof sellSchema>;
export type RefundInput = z.infer<typeof refundSchema>;
export type MembershipListQuery = z.infer<typeof membershipListQuery>;
export type AdminMembershipQuery = z.infer<typeof adminMembershipQuery>;
