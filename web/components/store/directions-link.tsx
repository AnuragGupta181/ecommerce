import { Navigation } from "lucide-react";
import { directionsUrl } from "@/lib/geo";

/** Opens Google Maps with the way to a shop. Nothing when the shop has no real location. */
export function DirectionsLink({ point, to }: { point: Parameters<typeof directionsUrl>[0]; to: string }) {
  const href = directionsUrl(point);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={`Directions to ${to} (opens Google Maps)`}
      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-awning px-4 text-sm font-semibold text-awning-deep hover:bg-cream"
    >
      <Navigation aria-hidden className="size-4" /> Directions
    </a>
  );
}
