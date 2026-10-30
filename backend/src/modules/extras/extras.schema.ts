import { z } from "zod";
import { patchOf } from "../../shared/utils/patch-schema.js";

export const extraInputSchema = z.object({
  name: z.string().trim().min(2).max(60),
  /** Paise; 0 shows as FREE on the bill. */
  price: z.number().int().min(0).max(1_000_000).default(0),
  gstRateBps: z.number().int().min(0).max(10_000).default(0),
  hsnCode: z.string().trim().regex(/^\d{4,8}$/, "HSN is 4 to 8 digits").nullish(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(1000).default(0),
});

export const extraUpdateSchema = patchOf(extraInputSchema);

export type ExtraInput = z.infer<typeof extraInputSchema>;
export type ExtraUpdate = z.infer<typeof extraUpdateSchema>;
