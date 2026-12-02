import { Logo } from "@/components/brand/logo";
import { FooterScene } from "@/components/decor/line-art";

/** Static, so it renders in the page shell. The phone layout's bottom tabs sit below it. */
export function SiteFooter() {
  return (
    <footer className="border-t-4 border-wood-light/60 bg-cream">
      <FooterScene />
      <div className="shell flex flex-col items-center gap-2 py-6 sm:flex-row sm:justify-between">
        <Logo className="h-11 w-auto" />
        <p className="text-ink-soft">Your neighbourhood market, delivered.</p>
      </div>
    </footer>
  );
}
