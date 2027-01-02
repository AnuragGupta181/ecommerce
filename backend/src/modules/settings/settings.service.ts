import type { Settings } from "../../generated/prisma/client.js";
import { cacheKeys } from "../../infra/cache/cache-keys.js";
import { bumpVersion, cached } from "../../infra/cache/cached.js";
import { prisma, type Db } from "../../infra/db/prisma.js";
import { gatewayConfigured } from "../../integrations/payments/payment-gateway.js";
import type { UpdateSettingsInput } from "./settings.schema.js";

const SETTINGS_ID = 1;

async function readSettings(db: Db): Promise<Settings> {
  // Read first; only a brand-new database needs the row created.
  return (await db.settings.findUnique({ where: { id: SETTINGS_ID } })) ?? (await db.settings.upsert({ where: { id: SETTINGS_ID }, update: {}, create: { id: SETTINGS_ID } }));
}

/**
 * Settings are read on almost every pricing call but change rarely, so they are shared through
 * Redis (60 s, the worst-case staleness) with a 5 s in-process copy; updateSettings bumps the
 * version so every instance sees a save within seconds. A caller passing its own transaction
 * (placeOrder) always reads the database, so an order is priced on committed settings.
 */
export async function getSettings(db: Db = prisma): Promise<Settings> {
  if (db !== prisma) return readSettings(db);
  return cached(
    cacheKeys.data("settings"),
    { ttlSeconds: 60, l1Seconds: 5, versions: ["settings"], revive: (raw) => ({ ...raw, updatedAt: new Date(raw.updatedAt) }) },
    () => readSettings(prisma),
  );
}

/** Settings safe to expose to shoppers. */
export async function getPublicSettings() {
  const s = await getSettings();
  return {
    storeName: s.storeName,
    supportEmail: s.supportEmail,
    supportPhone: s.supportPhone,
    deliveryFee: s.deliveryFee,
    freeDeliveryThreshold: s.freeDeliveryThreshold,
    coinEarnPer100: s.coinEarnPer100,
    coinMaxRedeemPercent: s.coinMaxRedeemPercent,
    returnWindowDays: s.returnWindowDays,
    codEnabled: s.codEnabled,
    upiOnDeliveryEnabled: s.upiOnDeliveryEnabled,
    onlinePaymentEnabled: s.onlinePaymentEnabled && gatewayConfigured,
    referralEnabled: s.referralEnabled,
    referralReferrerCoins: s.referralReferrerCoins,
    referralRefereeCoins: s.referralRefereeCoins,
    gstRatesBps: s.gstRatesBps,
  };
}

export async function updateSettings(input: UpdateSettingsInput) {
  const settings = await prisma.settings.upsert({
    where: { id: SETTINGS_ID },
    update: input,
    create: { id: SETTINGS_ID, ...input },
  });
  await bumpVersion("settings");
  return settings;
}
