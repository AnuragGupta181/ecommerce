import Image from "next/image";

/**
 * Hand-drawn ballpoint doodles (anidoodle, briefs in docs/design/illustration-prompts.md).
 * Transparent WebP at 1600 x 1200, so one file covers 2x screens at the ~360 px they are shown:
 * no optimizer pass. Decoration only, so the alt text stays empty.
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
} as const;

export type DoodleName = keyof typeof DOODLES;

/** `eager` for art above the fold (auth pages, 404); empty states stay lazy. */
export function Doodle({ name, className = "", eager = false }: { name: DoodleName; className?: string; eager?: boolean }) {
  return (
    <Image
      src={DOODLES[name]}
      alt=""
      aria-hidden
      width={1600}
      height={1200}
      unoptimized
      loading={eager ? "eager" : "lazy"}
      draggable={false}
      className={`mx-auto h-auto w-full select-none ${className}`}
    />
  );
}
