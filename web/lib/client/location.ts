import { PRESET_AREAS, type Point } from "@/lib/geo";
import { LOCATION_COOKIE, LOCATION_MAX_AGE, serializeLocation, type DeliveryLocation } from "@/lib/location";

/** Browsers have no reverse geocoder; naming a GPS fix after the closest launch area (within 4 km) reads better than coordinates. */
export function nearestAreaName(point: Point, withinKm = 4): string | null {
  let best: { name: string; km: number } | null = null;
  for (const area of PRESET_AREAS) {
    const km = haversineKm(point, area);
    if (km <= withinKm && (!best || km < best.km)) best = { name: area.name, km };
  }
  return best?.name ?? null;
}

function haversineKm(a: Point, b: Point): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function writeLocationCookie(location: DeliveryLocation) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${LOCATION_COOKIE}=${serializeLocation(location)}; Path=/; Max-Age=${LOCATION_MAX_AGE}; SameSite=Lax${secure}`;
}

export function currentPosition(): Promise<Point> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("This browser can't share your location. Pick your area from the list instead."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ lat: position.coords.latitude, lng: position.coords.longitude }),
      (error) =>
        reject(new Error(error.code === error.PERMISSION_DENIED ? "Location permission is off. Pick your area from the list instead." : "We couldn't find you. Pick your area from the list instead.")),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 5 * 60_000 },
    );
  });
}
