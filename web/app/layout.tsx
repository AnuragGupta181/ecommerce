import type { Metadata, Viewport } from "next";
import { Baloo_2, Mukta } from "next/font/google";
import { Suspense } from "react";
import { PendingIntent } from "@/components/auth/pending-intent";
import { FloatingBasket } from "@/components/layout/basket-link";
import { BottomTabs } from "@/components/layout/bottom-tabs";
import { HideOnAuth, ShowOnAuth } from "@/components/layout/hide-on-auth";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader, SiteHeaderFallback } from "@/components/layout/site-header";
import { Bunting } from "@/components/market/decor";
import { Providers } from "@/components/providers";
import { readProfile } from "@/lib/server/session";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, SITE_URL } from "@/lib/site";
import "./globals.css";

// Both families carry Devanagari, so Hindi product names render in the same voice as English.
const baloo = Baloo_2({ subsets: ["latin", "devanagari"], variable: "--font-baloo", display: "swap" });
const mukta = Mukta({ subsets: ["latin", "devanagari"], weight: ["400", "500", "600", "700"], variable: "--font-mukta", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${SITE_NAME}: ${SITE_TAGLINE}`, template: "%s · GroLo" },
  description: SITE_DESCRIPTION,
  applicationName: "GroLo",
  keywords: ["grocery delivery", "local shops", "kirana", "online grocery", "fruits and vegetables", "dairy", "cash on delivery", "GroLo"],
  // Phone numbers and addresses in shop pages stay plain text, not iOS auto-links.
  formatDetection: { telephone: false, address: false, email: false },
  openGraph: { type: "website", siteName: SITE_NAME, locale: "en_IN", title: `${SITE_NAME}: ${SITE_TAGLINE}`, description: SITE_DESCRIPTION },
  twitter: { card: "summary_large_image", title: `${SITE_NAME}: ${SITE_TAGLINE}`, description: SITE_DESCRIPTION },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
  appleWebApp: { title: "GroLo", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#0b3d6b",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  // Started here, read with use() where needed, so the page shell stays static.
  const profilePromise = readProfile();

  return (
    <html lang="en-IN" className={`${baloo.variable} ${mukta.variable}`}>
      {/* A flex column with a growing <main> keeps the footer at the bottom of short pages. The auth
          pages turn <main> into a flex column too, so their split layout can centre in the free height. */}
      <body className="flex min-h-dvh flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
        <a href="#main" className="sr-only z-50 rounded-xl bg-awning-deep px-4 py-2 font-semibold text-awning-ink focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
          Skip to the market
        </a>
        <Providers profilePromise={profilePromise}>
          {/* Auth pages hide the header but keep its top edge: the navy stripe (desktop) and the bunting. */}
          {/* usePathname inside both reads the URL at request time, so each sits in its own boundary. */}
          <Suspense>
            <ShowOnAuth>
              <div aria-hidden className="awning-stripes hidden h-2.5 [--stripes:24] lg:block" />
              <Bunting flags={21} desktopFlags={110} className="flex overflow-hidden lg:overflow-x-clip lg:overflow-y-visible lg:pt-0.5" />
            </ShowOnAuth>
          </Suspense>
          <Suspense fallback={<SiteHeaderFallback />}>
            <HideOnAuth>
              <Suspense fallback={<SiteHeaderFallback />}>
                <SiteHeader />
              </Suspense>
            </HideOnAuth>
          </Suspense>
          <main id="main" className="shell w-full flex-1 pt-4 pb-10 has-data-auth-page:flex has-data-auth-page:flex-col lg:has-data-auth-page:pb-4">
            {children}
          </main>
          <SiteFooter />
          <Suspense>
            <BottomTabs />
            <FloatingBasket />
            <PendingIntent />
          </Suspense>
        </Providers>
      </body>
    </html>
  );
}
