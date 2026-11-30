import type { MetadataRoute } from "next";
import { AUTH_PAGES, PROTECTED_PREFIXES } from "@/lib/auth/routes";
import { SITE_URL } from "@/lib/site";

/** Crawl the market, not shoppers' private pages, sign-in forms or the API pass-through. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", ...PROTECTED_PREFIXES, ...AUTH_PAGES] },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
