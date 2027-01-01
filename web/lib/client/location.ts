import type { Point } from "@/lib/geo";
import { api } from "@/lib/client/api";
import { LOCATION_COOKIE, LOCATION_MAX_AGE, serializeLocation, type DeliveryLocation } from "@/lib/location";

export function writeLocationCookie(location: DeliveryLocation) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${LOCATION_COOKIE}=${serializeLocation(location)}; Path=/; Max-Age=${LOCATION_MAX_AGE}; SameSite=Lax${secure}`;
}

export type GeocodedPlace = Point & { name: string | null; state?: string | null; pincode: string | null };

/** The town and pincode at a point. Null when unknown or unreachable: it never blocks the choice. */
export function placeAt(point: Point): Promise<GeocodedPlace | null> {
  return api.get<GeocodedPlace | null>("/geo/place", point).catch(() => null);
}

export function placeOfPincode(pincode: string): Promise<GeocodedPlace | null> {
  return api.get<GeocodedPlace | null>(`/geo/pincodes/${pincode}`).catch(() => null);
}

/** Beyond this the fix is an internet-provider guess, often another city: a hint, not an answer. */
export const MAX_ACCURACY_M = 5_000;
const PICK_INSTEAD = "Pick your area from the list or enter your pincode.";

function readPosition(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, options));
}

/**
 * The shopper's position, or an Error with a message to show. Call it from a tap, never on page
 * load: browsers and shoppers both refuse prompts nobody asked for. It asks for GPS first, since
 * delivery fees go by distance, then settles for the quicker Wi-Fi or mobile network fix.
 */
export async function currentPosition(): Promise<Point & { accuracy: number }> {
  if (!("geolocation" in navigator)) throw new Error(`This browser can't share your location. ${PICK_INSTEAD}`);
  let position: GeolocationPosition;
  try {
    position = await readPosition({ enableHighAccuracy: true, timeout: 20_000, maximumAge: 60_000 }).catch((error: GeolocationPositionError) => {
      if (error.code === error.PERMISSION_DENIED) throw error;
      return readPosition({ enableHighAccuracy: false, timeout: 10_000, maximumAge: 5 * 60_000 });
    });
  } catch (cause) {
    const { code } = cause as GeolocationPositionError;
    throw new Error(
      code === 1
        ? `Location is blocked. Allow it in your browser and device settings and try again. ${PICK_INSTEAD}`
        : code === 3
          ? `Your browser did not answer in time. Check that this device lets the browser use location (on Windows: Settings, Privacy & security, Location). ${PICK_INSTEAD}`
          : `We couldn't find you. Check that location is on for this device. ${PICK_INSTEAD}`,
    );
  }
  const { latitude: lat, longitude: lng, accuracy } = position.coords;
  return { lat, lng, accuracy };
}
