import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { FooterScene } from "@/components/decor/line-art";
import { COMPANY } from "@/lib/company";

/** Static, so it renders in the page shell. The phone layout's bottom tabs sit below it. */
export function SiteFooter() {
  return (
    <footer className="border-t-4 border-wood-light/60 bg-cream">
      <FooterScene />
      <div className="shell flex flex-col items-center gap-2 py-6 sm:flex-row sm:justify-between">
        <Logo className="h-11 w-auto" />
        <div className="flex flex-col items-center gap-1 sm:items-end">
          <p className="text-ink-soft">Your neighbourhood market, delivered.</p>
          {/* The Icons8 credit lives on the About page (owner decision, docs/CREDITS.md). */}
          <Link href="/about" className="inline-flex min-h-6 items-center text-sm font-semibold text-awning-deep underline underline-offset-2">
            About GroLo
          </Link>
        </div>
      </div>
      <div className="shell flex flex-col items-center gap-1 border-t border-line pt-4 pb-6 text-center text-sm text-ink-soft sm:items-start sm:text-left">
        <p className="font-semibold text-ink">GroLo India is a brand of {COMPANY.legalName}</p>
        <address className="not-italic">{COMPANY.address}</address>
        <p>
          GSTIN {COMPANY.gstin} · LLPIN {COMPANY.llpin}
        </p>
        <p>
          Support:{" "}
          <a href={`mailto:${COMPANY.supportEmail}`} className="inline-flex min-h-6 items-center font-semibold text-awning-deep underline underline-offset-2">
            {COMPANY.supportEmail}
          </a>
        </p>
      </div>
    </footer>
  );
}
