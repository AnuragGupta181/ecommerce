/** What the API knows about a point; any part may be missing. */
export type DetectedPlace = { lat: number; lng: number; name: string | null; state?: string | null; pincode: string | null };

/** The same box around India that the API accepts. */
const LIMITS = {
  lat: { min: 6, max: 38, label: "latitude" },
  lng: { min: 68, max: 98, label: "longitude" },
} as const;

/** Rath: where the map opens for a shop without a location yet. */
export const MAP_START = { lat: 25.5937, lng: 79.5665 };

/** False for a shop saved without a location (0, 0) or with one outside India. */
export function isInIndia({ lat, lng }: { lat: number; lng: number }): boolean {
  return lat >= LIMITS.lat.min && lat <= LIMITS.lat.max && lng >= LIMITS.lng.min && lng <= LIMITS.lng.max;
}

/**
 * Errors for a typed shop point, or null when it can be sent. An empty field would otherwise become
 * 0, which puts the shop in the sea and every customer out of range.
 */
export function branchPointErrors(draft: { lat: string; lng: string }, prefix = ""): Record<string, string> | null {
  const errors: Record<string, string> = {};
  for (const key of ["lat", "lng"] as const) {
    const { min, max, label } = LIMITS[key];
    const text = draft[key].trim();
    const value = Number(text);
    if (!text) errors[`${prefix}${key}`] = `Enter the ${label}, or use "Use my location"`;
    else if (!Number.isFinite(value)) errors[`${prefix}${key}`] = `Enter the ${label} as a number, like ${key === "lat" ? "25.5937" : "79.5665"}`;
    else if (value < min || value > max) errors[`${prefix}${key}`] = `In India the ${label} is between ${min} and ${max}`;
  }
  return Object.keys(errors).length ? errors : null;
}

export const BRANCH_POINT_MESSAGE = "Check the shop's location: latitude and longitude";
