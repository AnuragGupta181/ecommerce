import type { GeocodedPlace, Geocoder } from "./geocode.port.js";

const BASE_URL = "https://nominatim.openstreetmap.org";
const TIMEOUT_MS = 4_000;

type NominatimPlace = { lat?: string; lon?: string; error?: string; address?: Record<string, string> };

/**
 * OpenStreetMap's free geocoder. Its usage policy allows one request a second for the whole
 * application, wants a User-Agent that names the app, results cached and OpenStreetMap credited.
 * geocode.ts does the pacing and caching; the clients show the credit.
 */
export class NominatimGeocoder implements Geocoder {
  constructor(private readonly userAgent: string) {}

  async reverse(lat: number, lng: number): Promise<GeocodedPlace | null> {
    const place = await this.request<NominatimPlace>("/reverse", { lat: String(lat), lon: String(lng), zoom: "16" });
    return place.error ? null : toPlace(place);
  }

  async pincode(pincode: string): Promise<GeocodedPlace | null> {
    const [place] = await this.request<NominatimPlace[]>("/search", { postalcode: pincode, countrycodes: "in", limit: "1" });
    const found = place ? toPlace(place) : null;
    return found && { ...found, pincode };
  }

  private async request<T>(path: string, params: Record<string, string>): Promise<T> {
    const query = new URLSearchParams({ ...params, format: "jsonv2", addressdetails: "1", "accept-language": "en" });
    const res = await fetch(`${BASE_URL}${path}?${query}`, { headers: { "User-Agent": this.userAgent }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error(`Nominatim ${res.status}`);
    return (await res.json()) as T;
  }
}

export function toPlace(place: NominatimPlace): GeocodedPlace | null {
  const lat = Number(place.lat);
  const lng = Number(place.lon);
  if (!place.lat || !place.lon || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const address = place.address ?? {};
  const pincode = address.postcode?.replace(/\s/g, "") ?? "";
  return {
    lat,
    lng,
    name: address.city ?? address.town ?? address.village ?? address.suburb ?? address.municipality ?? address.county ?? address.state_district ?? null,
    state: address.state ?? null,
    pincode: /^\d{6}$/.test(pincode) ? pincode : null,
  };
}
