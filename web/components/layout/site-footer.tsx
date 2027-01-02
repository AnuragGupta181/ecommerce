import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { FooterScene } from "@/components/decor/line-art";
import { COMPANY } from "@/lib/company";

const LINK = "inline-flex min-h-6 items-center font-semibold text-awning-deep underline underline-offset-2";

/**
 * Static, so it renders in the page shell. The phone layout's bottom tabs sit below it. Desktop:
 * brand and links on the left edge, drawings in the middle, company details on the right edge.
 */
export function SiteFooter() {
  return (
    <footer className="border-t-4 border-wood-light/60 bg-cream">
      <div className="shell flex flex-col gap-5 py-8 text-sm text-ink-soft lg:flex-row lg:items-center lg:justify-between lg:gap-6">
        <div className="flex flex-col items-start gap-1">
          <Logo className="mb-1 h-11 w-auto" />
          <p className="text-base">Your neighbourhood market, delivered.</p>
          {/* The Icons8 credit lives on the About page (owner decision, docs/CREDITS.md). */}
          <Link href="/about" className={LINK}>
            About GroLo
          </Link>
          <Link href="/returns" className={LINK}>
            Returns and refunds
          </Link>
          <p>
            Support:{" "}
            <a href={`mailto:${COMPANY.supportEmail}`} className={LINK}>
              {COMPANY.supportEmail}
            </a>
          </p>
        </div>
        <FooterScene />
        <div className="flex flex-col gap-1 lg:items-end lg:text-right">
          <p className="font-semibold text-ink">GroLo India is a brand of {COMPANY.legalName}</p>
          <address className="not-italic">{COMPANY.address}</address>
          <p>
            GSTIN {COMPANY.gstin} · LLPIN {COMPANY.llpin}
          </p>
        </div>
      </div>
    </footer>
  );
}
