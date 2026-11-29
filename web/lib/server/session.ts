import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { ACCESS_COOKIE, PROFILE_COOKIE, isShopperToken, parseProfile, type ShopperProfile } from "@/lib/auth/session";

/** The signed-in shopper's display profile, or null for guests (or a session proxy.ts just cleared). */
export async function readProfile(): Promise<ShopperProfile | null> {
  const jar = await cookies();
  // The expiry check reads the clock; mark this as request-time so it never runs in a prerender.
  await connection();
  if (!isShopperToken(jar.get(ACCESS_COOKIE)?.value)) return null;
  return parseProfile(jar.get(PROFILE_COOKIE)?.value);
}
