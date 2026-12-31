import { z } from "zod";

const phone = z.string().trim().regex(/^\+[1-9]\d{9,14}$/, "use the full number with country code, e.g. +91 and 10 digits, no spaces");
const realEmail = z.email().refine((value) => !value.endsWith(".local"), "use a real address, not a .local one");

const storeSetupSchema = z
  .object({
    ADMIN_SEED_EMAIL: realEmail,
    ADMIN_SEED_PASSWORD: z.string().min(12, "use at least 12 characters"),
    STORE_SUPPORT_EMAIL: realEmail,
    STORE_SUPPORT_PHONE: phone,
    // Order alerts. May stay empty until the owner has a number; it is editable in the admin settings.
    STORE_ADMIN_WHATSAPP: z.union([z.literal(""), phone]).default(""),
  })
  .transform((env) => ({
    adminEmail: env.ADMIN_SEED_EMAIL.toLowerCase(),
    supportEmail: env.STORE_SUPPORT_EMAIL,
    supportPhone: env.STORE_SUPPORT_PHONE,
    adminWhatsapp: env.STORE_ADMIN_WHATSAPP,
  }));

/** Values `db:seed --admin-only` needs for a real store. Names the bad variable, never its value. */
export function parseStoreSetup(env: NodeJS.ProcessEnv) {
  const parsed = storeSetupSchema.safeParse(env);
  if (parsed.success) return parsed.data;
  const issues = parsed.error.issues.map((issue) => `  ${issue.path.join(".")}: ${issue.message}`);
  throw new Error(`Cannot set up the store:\n${issues.join("\n")}`);
}
