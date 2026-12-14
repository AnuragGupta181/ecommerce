import Image from "next/image";

/**
 * Hand-drawn ballpoint doodles (anidoodle, briefs in docs/design/illustration-prompts.md).
 * Transparent WebP at 1600 x 1200 (portrait ones at 1200 x 1600, see SIZES), so one file covers 2x
 * screens at the ~360 px they are shown: no optimizer pass. Decoration only, so the alt text stays empty.
 */
const DOODLES = {
  login: "/illustrations/doodles/login.webp",
  signup: "/illustrations/doodles/signup.webp",
  forgotPassword: "/illustrations/doodles/forgot-password.webp",
  emptyBasket: "/illustrations/doodles/empty-basket.webp",
  emptyWishlist: "/illustrations/doodles/empty-wishlist.webp",
  emptyOrders: "/illustrations/doodles/empty-orders.webp",
  noResults: "/illustrations/doodles/no-results.webp",
  notFound: "/illustrations/doodles/not-found.webp",
  explorer: "/illustrations/doodles/explorer.webp",
} as const;

const SIZES: Partial<Record<keyof typeof DOODLES, [number, number]>> = { explorer: [1200, 1600] };

export type DoodleName = keyof typeof DOODLES;

/** `eager` for art above the fold (auth pages, 404, empty states); art lower down stays lazy. */
export function Doodle({ name, className = "", eager = false }: { name: DoodleName; className?: string; eager?: boolean }) {
  const [width, height] = SIZES[name] ?? [1600, 1200];
  return (
    <Image
      src={DOODLES[name]}
      alt=""
      aria-hidden
      width={width}
      height={height}
      unoptimized
      loading={eager ? "eager" : "lazy"}
      draggable={false}
      className={`mx-auto h-auto w-full select-none ${className}`}
    />
  );
}
