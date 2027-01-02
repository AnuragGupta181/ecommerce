import { z } from "zod";
import { gstRateSchema, hsnSchema } from "../gst/gst.schema.js";
import { returnHoursValue, returnPolicyValue } from "../returns/returns.schema.js";
import { patchOf } from "../../shared/utils/patch-schema.js";

export const categoryInputSchema = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z.string().trim().min(2).max(80).optional(),
  imageUrl: z.string().trim().url().nullish(),
  parentId: z.string().min(1).nullish(),
  sortOrder: z.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
  /** Default for new products here; null = the parent's default, or none. */
  gstRateBps: gstRateSchema.nullish(),
  hsnCode: hsnSchema.nullish(),
  /** Return rule and hours to ask; null = the next level's (category, parent, store). */
  returnPolicy: returnPolicyValue.nullish(),
  returnHours: returnHoursValue.nullish(),
});

export const categoryUpdateSchema = patchOf(categoryInputSchema);

export type CategoryInput = z.infer<typeof categoryInputSchema>;
export type CategoryUpdate = z.infer<typeof categoryUpdateSchema>;
