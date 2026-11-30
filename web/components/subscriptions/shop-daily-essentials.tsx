import { DailyEssentials } from "@/components/store/sections";
import { backend } from "@/lib/server/backend";
import type { Plan } from "@/lib/types";

/**
 * The shop page's "Daily essentials" (mobile app/shop/[slug].tsx): this shop's plans, priced for
 * the shopper's location. Renders nothing when the shop has none or the plans can't be loaded,
 * so a plans outage never takes the shop page down with it.
 */
export async function ShopDailyEssentials({ vendorSlug }: { vendorSlug: string }) {
  const plans = await backend.get<Plan[]>("/plans", { vendor: vendorSlug, limit: 50 }).catch((): Plan[] => []);
  return <DailyEssentials plans={plans} />;
}
