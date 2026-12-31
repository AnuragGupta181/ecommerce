import type { CSSProperties, ElementType, ReactNode } from "react";

/**
 * Market-stall building blocks, adapted from bonkersui's MarketStall (kept in bonkersui/ as the
 * upstream reference). Decoration is aria-hidden; headings stay real headings.
 */

const BUNTING = ["bg-bunting-1", "bg-bunting-2", "bg-bunting-3", "bg-bunting-4", "bg-bunting-5"];

/**
 * A string of pennants. It hangs still (owner decision, 2027-01-01). `desktopFlags`, when larger than `flags`, adds pennants from the `lg`
 * breakpoint up, so the string can run edge to edge on a wide screen; the caller clips the overflow.
 */
export function Bunting({ flags = 15, desktopFlags = flags, className = "" }: { flags?: number; desktopFlags?: number; className?: string }) {
  return (
    <div aria-hidden className={`flex justify-center gap-0.5 ${className}`}>
      {Array.from({ length: Math.max(flags, desktopFlags) }, (_, i) => (
        <span
          key={i}
          className={`h-4 w-4 shrink-0 sm:h-5 sm:w-5 ${i < flags ? "block" : "hidden lg:block"} ${BUNTING[i % BUNTING.length]}`}
          style={{ clipPath: "polygon(0 0, 100% 0, 50% 100%)" }}
        />
      ))}
    </div>
  );
}

/**
 * Striped canopy with a scalloped valance. `stripes` sets how many red/cream stripes fit.
 * `letters` paints one letter per stripe, centred, like a name painted on a shop awning. It is
 * decoration only; the page's real heading names the place.
 */
export function Awning({ stripes = 12, letters = "", className = "" }: { stripes?: number; letters?: string; className?: string }) {
  const first = Math.floor((stripes - letters.length) / 2);
  return (
    <div aria-hidden className={`relative ${className}`}>
      <div className="awning-stripes h-full w-full border-2 border-wood-dark border-b-0" style={{ "--stripes": stripes } as CSSProperties} />
      <div className="absolute inset-x-0 -bottom-4 flex justify-between gap-1 px-1">
        {Array.from({ length: stripes }, (_, i) => (
          <span key={i} className={`block h-5 flex-1 rounded-b-full border-2 border-t-0 border-wood-dark ${i % 2 === 0 ? "bg-awning" : "bg-cream"}`} />
        ))}
      </div>
      {letters ? (
        <div className="absolute inset-x-0 top-0 -bottom-4 flex justify-between gap-1 px-1">
          {Array.from({ length: stripes }, (_, i) => {
            const letter = letters[i - first];
            return (
              <span
                key={i}
                className={`flex flex-1 items-center justify-center pb-1 font-display text-3xl leading-none font-extrabold sm:text-5xl lg:text-6xl ${i % 2 === 0 ? "text-awning-ink" : "text-ink"}`}
              >
                {letter ?? ""}
              </span>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

/** Wooden sign hanging from two cords. Renders whatever heading level the page needs. */
export function HangingSign({ as: Tag = "h2", id, children, swing = true, className = "" }: { as?: ElementType; id?: string; children: ReactNode; swing?: boolean; className?: string }) {
  return (
    <div className={`relative mx-auto w-max max-w-full origin-top pt-3 ${swing ? "motion-safe:animate-swing" : ""} ${className}`}>
      <span aria-hidden className="absolute top-0 left-6 h-3 w-0.5 bg-wood-dark" />
      <span aria-hidden className="absolute top-0 right-6 h-3 w-0.5 bg-wood-dark" />
      <Tag id={id} className="rounded-xl border-[0.1875rem] border-wood-dark bg-sign px-4 py-2 font-display text-xl leading-tight font-bold tracking-tight text-on-wood shadow-crate sm:text-2xl">
        {children}
      </Tag>
    </div>
  );
}

/** A wooden shelf the products sit on. */
export function Shelf({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border-[0.1875rem] border-wood-dark bg-wood-light p-2.5 sm:p-4 ${className}`}>{children}</div>;
}

/** Paper note pinned beside the stall, for the shopkeeper's message. */
export function ShopkeeperNote({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <aside className={`rounded-xl border border-wood-light bg-surface px-4 py-3 text-ink-soft shadow-crate ${className}`}>{children}</aside>;
}

/**
 * Slim navy sign on two short cords for the home shelves: small, quiet motion, so the products
 * stay the focus. Renders the heading itself, so screen readers still get a real h2.
 */
export function SignTitle({ id, children, className = "" }: { id?: string; children: ReactNode; className?: string }) {
  return (
    <div className={`relative mb-1 w-max max-w-full origin-top pt-1.5 motion-safe:animate-swing-soft ${className}`}>
      <span aria-hidden className="absolute top-0 left-3 h-1.5 w-px bg-wood-dark" />
      <span aria-hidden className="absolute top-0 right-3 h-1.5 w-px bg-wood-dark" />
      <h2 id={id} data-sign className="truncate rounded-lg border-2 border-wood-dark bg-sign px-3 py-0.5 font-display text-base leading-snug font-bold text-on-wood">
        {children}
      </h2>
    </div>
  );
}
