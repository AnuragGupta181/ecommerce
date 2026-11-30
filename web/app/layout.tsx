import type { Metadata, Viewport } from "next";
import { Baloo_2, Mukta } from "next/font/google";
import { Suspense } from "react";
import { PendingIntent } from "@/components/auth/pending-intent";
import { BottomTabs } from "@/components/layout/bottom-tabs";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader, SiteHeaderFallback } from "@/components/layout/site-header";
import { Providers } from "@/components/providers";
import { readProfile } from "@/lib/server/session";
import "./globals.css";

// Both families carry Devanagari, so Hindi product names render in the same voice as English.
const baloo = Baloo_2({ subsets: ["latin", "devanagari"], variable: "--font-baloo", display: "swap" });
const mukta = Mukta({ subsets: ["latin", "devanagari"], weight: ["400", "500", "600", "700"], variable: "--font-mukta", display: "swap" });

export const metadata: Metadata = {
  title: { default: "GroLo India — your neighbourhood market, delivered", template: "%s · GroLo" },
  description: "Groceries, dairy, bakery and daily needs from shops near you. Order online, pay on delivery.",
  applicationName: "Haat",
};

export const viewport: Viewport = {
  themeColor: "#b94b3e",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  // Started here, read with use() where needed, so the page shell stays static.
  const profilePromise = readProfile();

  return (
    <html lang="en-IN" className={`${baloo.variable} ${mukta.variable}`}>
      <body className="pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
        <a href="#main" className="sr-only z-50 rounded-xl bg-awning-deep px-4 py-2 font-semibold text-awning-ink focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
          Skip to the market
        </a>
        <Providers profilePromise={profilePromise}>
          <Suspense fallback={<SiteHeaderFallback />}>
            <SiteHeader />
          </Suspense>
          <main id="main" className="mx-auto w-full max-w-7xl px-4 pt-4 pb-10 sm:px-6">
            {children}
          </main>
          <SiteFooter />
          <Suspense>
            <BottomTabs />
            <PendingIntent />
          </Suspense>
        </Providers>
      </body>
    </html>
  );
}
