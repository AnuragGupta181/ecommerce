export type GeocodedPlace = { lat: number; lng: number; name: string | null; state: string | null; pincode: string | null };

/** Turns coordinates into a pincode and back. Null means "no such place"; a failed call throws. */
export interface Geocoder {
  reverse(lat: number, lng: number): Promise<GeocodedPlace | null>;
  pincode(pincode: string): Promise<GeocodedPlace | null>;
}
