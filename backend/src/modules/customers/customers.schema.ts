import { z } from "zod";
import { paginationQuery } from "../../shared/utils/pagination.js";

const reason = z.string().trim().min(3, "Say why in a few words").max(300);

export const shopCodBlockSchema = z.object({ blocked: z.boolean(), reason: reason.optional() });
export const reportCustomerSchema = z.object({ reason, orderId: z.string().min(1).optional() });
export const defaulterSchema = z.object({ isDefaulter: z.boolean(), reason: reason.optional() });

export const customerReportQuery = paginationQuery.extend({
  status: z.enum(["OPEN", "RESOLVED"]).optional(),
  userId: z.string().min(1).optional(),
});

export const resolveReportSchema = z.object({ resolution: reason, markDefaulter: z.boolean().default(false) });

export type CustomerReportQuery = z.infer<typeof customerReportQuery>;
export type ResolveReportInput = z.infer<typeof resolveReportSchema>;

export const shopCustomerQuery = paginationQuery.extend({
  activity: z.enum(["NEW", "DAILY", "ACTIVE", "OCCASIONAL", "SLIPPING", "LOST"]).optional(),
  vip: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
  q: z.string().trim().max(100).optional(),
});

export type ShopCustomerQuery = z.infer<typeof shopCustomerQuery>;
