/**
 * The store's public address, for canonical URLs, the sitemap, robots.txt and share cards.
 * Set SITE_URL when a custom domain arrives; until then Vercel's production URL is used.
 */
function resolveSiteUrl(): string {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return process.env.NODE_ENV === "production" ? "https://haat-store-omega.vercel.app" : "http://localhost:3001";
}

export const SITE_URL = resolveSiteUrl();
export const SITE_NAME = "GroLo India";
export const SITE_TAGLINE = "Your neighbourhood market, delivered";
export const SITE_DESCRIPTION =
  "Order groceries, fruit and vegetables, dairy, bakery and daily needs from trusted shops near you. Delivered by the shop's own riders. Pay on delivery with cash or UPI.";

export function absoluteUrl(path: string): string {
  return new URL(path, `${SITE_URL}/`).toString();
}

/** Paise to the decimal rupee string schema.org expects ("12450" -> "124.50"). */
export function rupees(paise: number): string {
  return (paise / 100).toFixed(2);
}
