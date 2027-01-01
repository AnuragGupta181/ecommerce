/** Pure location helpers: header formatting, manual entry parsing and the preset areas list. */

export type Point = { lat: number; lng: number };

/** ~11 m precision is plenty for distance and fees, and keeps the header short. */
const DECIMALS = 4;

/** Value of the `X-Location` header the backend reads (`<lat>,<lng>`). */
export function locationHeader(point: Point | null): string | undefined {
  if (!point || !isValidPoint(point)) return undefined;
  return `${point.lat.toFixed(DECIMALS)},${point.lng.toFixed(DECIMALS)}`;
}

export function isValidPoint(point: Point): boolean {
  return Number.isFinite(point.lat) && Number.isFinite(point.lng) && Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180;
}

/** Accepts "12.93, 77.55" or "12.93 77.55" as typed or pasted from a maps app. */
export function parseLatLng(text: string): Point | null {
  const parts = text
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean);
  if (parts.length !== 2) return null;
  const [lat, lng] = parts.map(Number);
  const point = { lat, lng };
  return isValidPoint(point) ? point : null;
}

export function formatDistance(km: number | null | undefined): string | null {
  if (km === null || km === undefined) return null;
  if (km < 1) return `${Math.max(100, Math.round((km * 1000) / 100) * 100)} m`;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
}

export type PresetArea = Point & { name: string; pincode: string };

/** The areas the launch shops serve; picking one is the no-GPS fallback. */
export const PRESET_AREAS: PresetArea[] = [
  { name: "Rath", pincode: "210431", lat: 25.5937, lng: 79.5665 },
  { name: "Gohand", pincode: "210430", lat: 25.6986, lng: 79.5447 },
  { name: "Sarila", pincode: "210432", lat: 25.7749, lng: 79.6741 },
  { name: "Muskara", pincode: "210506", lat: 25.6615, lng: 79.7954 },
  { name: "Hamirpur", pincode: "210301", lat: 25.9516, lng: 80.1511 },
];

export function presetByPincode(pincode: string): PresetArea | undefined {
  return PRESET_AREAS.find((area) => area.pincode === pincode.trim());
}

/** In town, a GPS fix takes the town's name; in the villages around it, "Near" the closest town. */
const IN_AREA_KM = 4;
/** How far around each town we deliver. Beyond it the shopper is told so and offered the nearest area. */
const SERVED_KM = 15;

export type AreaDistance = PresetArea & { km: number };

export function areasByDistance(point: Point): AreaDistance[] {
  return PRESET_AREAS.map((area) => ({ ...area, km: haversineKm(point, area) })).sort((a, b) => a.km - b.km);
}

/** Names a point after the closest launch area; null when we do not deliver there. */
export function areaLabel(point: Point): string | null {
  const [closest] = areasByDistance(point);
  if (!closest || closest.km > SERVED_KM) return null;
  return closest.km <= IN_AREA_KM ? closest.name : `Near ${closest.name}`;
}

/** "Rath 210431"; just the name while the pincode is unknown. */
export function withPincode(name: string, pincode: string | null | undefined): string {
  return pincode ? `${name} ${pincode}` : name;
}

/** What to tell a shopper we cannot reach. `place` is whatever is known: a town, a pincode, both or neither. */
export function notServedMessage(place: { name: string | null; pincode: string | null } | null): string {
  const where = [place?.name, place?.pincode].filter(Boolean).join(" ");
  return `We do not deliver to your location${where ? ` (${where})` : ""} yet. You can pick the nearest area we serve below.`;
}

/** Pincode areas are wide, so only a pin well outside one is worth a question. */
const PINCODE_FAR_KM = 20;

/** Shown while typing an address. Saving stays allowed: checkout decides, because each shop has its own range. */
export function addressOutsideMessage(point: Point | null): string | null {
  if (!point || areaLabel(point)) return null;
  return "This address is outside the areas we deliver to. You can save it, but shops may not deliver there yet.";
}

/** A question when the typed pincode and the pin are in different places; null when they agree or one is unknown. */
export function pincodeMismatchMessage(pin: Point | null, pincode: string, pincodePoint: Point | null | undefined): string | null {
  if (!pin || !pincodePoint) return null;
  const km = haversineKm(pin, pincodePoint);
  return km > PINCODE_FAR_KM ? `The delivery pin is about ${Math.round(km)} km from pincode ${pincode}. Check both: the delivery charge follows the pin.` : null;
}

export type PlaceParts = { city: string; state: string; pincode: string };

/**
 * Fills the empty address fields from a detected place. When a filled one says something else,
 * `replacement` holds the detected values, so the form can offer to swap them instead of guessing.
 */
export function mergePlace(typed: PlaceParts, found: { [Key in keyof PlaceParts]?: string | null }): { filled: PlaceParts; replacement: PlaceParts | null } {
  const keys = ["city", "state", "pincode"] as const;
  // Only these three: callers pass the whole form, and its old pin must not come back with them.
  const filled: PlaceParts = { city: typed.city, state: typed.state, pincode: typed.pincode };
  const replacement: PlaceParts = { ...filled };
  let differs = false;
  for (const key of keys) {
    const value = found[key];
    if (!value) continue;
    filled[key] = typed[key].trim() || value;
    replacement[key] = value;
    if (filled[key].trim().toLowerCase() !== value.toLowerCase()) differs = true;
  }
  return { filled, replacement: differs ? replacement : null };
}

/** Google Maps directions, which open the Maps app on a phone and need no key. Null when the shop has no real point. */
export function directionsUrl(point: { lat?: number | null; lng?: number | null } | null | undefined): string | null {
  if (typeof point?.lat !== "number" || typeof point.lng !== "number" || !isValidPoint({ lat: point.lat, lng: point.lng }) || (point.lat === 0 && point.lng === 0)) return null;
  return `https://www.google.com/maps/dir/?api=1&destination=${point.lat},${point.lng}`;
}

function haversineKm(a: Point, b: Point): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
