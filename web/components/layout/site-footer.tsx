import { Logo } from "@/components/brand/logo";

/** Static, so it renders in the page shell. The phone layout's bottom tabs sit below it. */
export function SiteFooter() {
  return (
    <footer className="border-t-4 border-wood-light/60 bg-cream">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-2 px-4 py-6 sm:flex-row sm:justify-between sm:px-6">
        <Logo className="h-11 w-auto" />
        <p className="text-ink-soft">Your neighbourhood market, delivered.</p>
      </div>
    </footer>
  );
}
