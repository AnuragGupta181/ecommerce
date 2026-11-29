import { isValidPoint, locationHeader, type Point } from "./geo";

/**
 * Where the shopper is. A device preference, not account data: guests shop by location too.
 * Kept in a readable cookie so the browser can set it from geolocation and the server can send
 * it as `X-Location` on every API call (prices, offers and fees depend on it).
 */
export const LOCATION_COOKIE = "haat_loc";
export const LOCATION_MAX_AGE = 180 * 24 * 60 * 60;

export type DeliveryLocation = Point & { label: string; source: "gps" | "manual" };

export function parseLocation(raw: string | undefined | null): DeliveryLocation | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(decodeURIComponent(raw)) as Partial<DeliveryLocation>;
    if (typeof value.lat !== "number" || typeof value.lng !== "number" || !isValidPoint({ lat: value.lat, lng: value.lng })) return null;
    return {
      lat: value.lat,
      lng: value.lng,
      label: typeof value.label === "string" && value.label ? value.label.slice(0, 80) : "Pinned location",
      source: value.source === "gps" ? "gps" : "manual",
    };
  } catch {
    return null;
  }
}

export function serializeLocation(location: DeliveryLocation): string {
  return encodeURIComponent(JSON.stringify(location));
}

/** The `X-Location` value for a raw cookie, or undefined when unset or malformed. */
export function locationHeaderFromCookie(raw: string | undefined): string | undefined {
  return locationHeader(parseLocation(raw));
}
