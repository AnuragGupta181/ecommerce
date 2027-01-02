import { z } from "zod";
import { returnHoursValue, returnPolicyValue } from "../returns/returns.schema.js";

const paise = z.number().int().min(0);

export const updateSettingsSchema = z
  .object({
    storeName: z.string().trim().min(1).max(80),
    supportEmail: z.email(),
    supportPhone: z.string().trim().max(20),
    adminEmail: z.union([z.email(), z.literal("")]),
    adminWhatsapp: z.string().trim().max(20),
    deliveryFee: paise,
    freeDeliveryThreshold: paise,
    coinEarnPer100: z.number().int().min(0).max(100),
    coinMaxRedeemPercent: z.number().int().min(0).max(100),
    /** Return rule where neither the category nor the product has one (ADR 0016). */
    returnPolicy: returnPolicyValue,
    returnHours: returnHoursValue,
    codEnabled: z.boolean(),
    upiOnDeliveryEnabled: z.boolean(),
    referralEnabled: z.boolean(),
    referralReferrerCoins: z.number().int().min(0),
    referralRefereeCoins: z.number().int().min(0),
    /** Allowed GST rates in basis points (500 = 5%). */
    gstRatesBps: z.array(z.number().int().min(0).max(10_000)).min(1).max(12),
  })
  .partial();

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
