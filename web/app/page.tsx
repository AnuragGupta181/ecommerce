import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLineArt } from "@/components/decor/line-art";
import { JsonLd } from "@/components/seo/json-ld";
import { StoreFeed, StoreFeedSkeleton } from "@/components/store/store-feed";
import { COMPANY } from "@/lib/company";
import { absoluteUrl, SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = { alternates: { canonical: "/" } };

/** Browser bar colour for the blue theme preview; other pages keep the layout default. */

/** Who runs the site, and the sitelinks search box Google can show under the result. */
const SITE_SCHEMA = [
  { "@context": "https://schema.org", "@type": "Organization", name: SITE_NAME, url: absoluteUrl("/"), logo: absoluteUrl("/apple-icon.png"), description: SITE_DESCRIPTION, legalName: COMPANY.legalName, email: COMPANY.supportEmail, address: COMPANY.address },
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: absoluteUrl("/"),
    inLanguage: "en-IN",
    potentialAction: { "@type": "SearchAction", target: { "@type": "EntryPoint", urlTemplate: `${absoluteUrl("/search")}?q={search_term_string}` }, "query-input": "required name=search_term_string" },
  },
];

/** There is no landing page: the market is the front door. */
export default function StorePage() {
  return (
    <div data-feed className="relative isolate space-y-5 sm:space-y-6">
      <PageLineArt />
      <JsonLd data={SITE_SCHEMA} />
      <h1 className="sr-only">Today&apos;s market on GroLo India: groceries and daily needs from shops near you</h1>
      <Suspense fallback={<StoreFeedSkeleton />}>
        <StoreFeed />
      </Suspense>
    </div>
  );
}
