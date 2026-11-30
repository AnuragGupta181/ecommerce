import type { Metadata } from "next";
import { Suspense } from "react";
import { Awning, HangingSign } from "@/components/market/decor";
import { JsonLd } from "@/components/seo/json-ld";
import { StoreFeed, StoreFeedSkeleton } from "@/components/store/store-feed";
import { absoluteUrl, SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = { alternates: { canonical: "/" } };

/** Who runs the site, and the sitelinks search box Google can show under the result. */
const SITE_SCHEMA = [
  { "@context": "https://schema.org", "@type": "Organization", name: SITE_NAME, url: absoluteUrl("/"), logo: absoluteUrl("/apple-icon.png"), description: SITE_DESCRIPTION },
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
    <div className="space-y-8 sm:space-y-10">
      <JsonLd data={SITE_SCHEMA} />
      <section aria-labelledby="market-title" className="overflow-hidden rounded-[1.5rem] border border-wood-light/60 bg-cream px-3 pt-4 pb-6 shadow-stall sm:px-6">
        <Awning className="h-12 sm:h-16" stripes={9} letters="GROLO" />
        <div className="mt-7">
          <HangingSign as="h1" id="market-title">
            Today&apos;s market<span className="sr-only"> on GroLo India: groceries and daily needs from shops near you</span>
          </HangingSign>
        </div>
        <p className="mx-auto mt-3 max-w-xl text-center text-ink-soft">Fresh stock from shops in your neighbourhood. Order now, pay when it reaches your door.</p>
      </section>
      <Suspense fallback={<StoreFeedSkeleton />}>
        <StoreFeed />
      </Suspense>
    </div>
  );
}
