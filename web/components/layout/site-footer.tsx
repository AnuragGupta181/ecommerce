import { Logo } from "@/components/brand/logo";
import { FooterScene } from "@/components/decor/line-art";

/** Static, so it renders in the page shell. The phone layout's bottom tabs sit below it. */
export function SiteFooter() {
  return (
    <footer className="border-t-4 border-wood-light/60 bg-cream">
      <FooterScene />
      <div className="shell flex flex-col items-center gap-2 py-6 sm:flex-row sm:justify-between">
        <Logo className="h-11 w-auto" />
        <div className="flex flex-col items-center gap-1 sm:items-end">
          <p className="text-ink-soft">Your neighbourhood market, delivered.</p>
          {/* Required by the Icons8 free licence for the star icon and line art (docs/CREDITS.md). */}
          <p className="text-sm text-ink-soft">
            Illustrations and icons by{" "}
            <a href="https://icons8.com" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-6 items-center font-semibold text-awning-deep underline underline-offset-2">
              Icons8
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
