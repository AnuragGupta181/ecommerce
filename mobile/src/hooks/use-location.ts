import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Location from "expo-location";
import { useCallback } from "react";
import { api } from "@/lib/api";
import { areaLabel, notServedMessage, presetByPincode, withPincode, type Point } from "@/lib/geo";
import { useLocationStore, type DeliveryLocation } from "@/lib/location-store";

export type DetectedPlace = {
  lat: number;
  lng: number;
  label: string;
  /** Reverse-geocoded parts, used to prefill a new address. Any of them may be missing. */
  street: string | null;
  area: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
};

/** What our API knows about a point or a pincode. */
type GeocodedPlace = Point & { name: string | null; pincode: string | null; state?: string | null };

/** Without a limit a phone indoors, or a browser, can search for a fix forever. */
const FIX_TIMEOUT_MS = 20_000;
/** Beyond this the fix is a network guess, often another town: worse than asking. */
const MAX_ACCURACY_M = 5_000;

async function readFix(): Promise<Location.LocationObject> {
  const recent = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000, requiredAccuracy: 200 }).catch(() => null);
  if (recent) return recent;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), FIX_TIMEOUT_MS);
  });
  try {
    return await Promise.race([Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), timeout]);
  } catch {
    throw new Error("We couldn't find you. Check that location is on, or pick your area from the list.");
  } finally {
    clearTimeout(timer);
  }
}

/** Asks for foreground permission, reads the GPS fix and names it. Throws a readable message. */
export async function detectCurrentPlace(): Promise<DetectedPlace> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) throw new Error("Location permission is off. Pick your area from the list instead.");
  const { latitude: lat, longitude: lng, accuracy } = (await readFix()).coords;
  if (accuracy !== null && accuracy > MAX_ACCURACY_M) throw new Error("Your device only gave a rough location. Pick your area from the list instead.");

  return describePoint({ lat, lng });
}

/** Names a spot, chosen by GPS or on a map. Never throws: parts it cannot find are null. */
export async function describePoint({ lat, lng }: Point): Promise<DetectedPlace> {
  // Naming the spot is nice to have; a failed lookup still leaves a usable point.
  const [place] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng }).catch(() => []);
  // Browsers have no geocoder of their own, so the web build asks our API for the pincode and state.
  const named = place?.postalCode && place.region ? null : await api.get<GeocodedPlace | null>("/geo/place", { lat, lng }).catch(() => null);
  const area = place?.district ?? place?.subregion ?? null;
  const city = place?.city ?? named?.name ?? null;
  return {
    lat,
    lng,
    label: [area, city].filter(Boolean).join(", ") || areaLabel({ lat, lng }) || "Current location",
    street: [place?.streetNumber, place?.street].filter(Boolean).join(" ") || place?.name || null,
    area,
    city,
    state: place?.region ?? named?.state ?? null,
    pincode: place?.postalCode ?? named?.pincode ?? null,
  };
}

/** Where a typed pincode is, to compare it with the pin. Null when unknown: it only adds a hint. */
export function usePincodePlace(pincode: string) {
  return useQuery({
    queryKey: ["geo", "pincode", pincode],
    queryFn: async (): Promise<Point | null> => presetByPincode(pincode) ?? (await api.get<GeocodedPlace | null>(`/geo/pincodes/${pincode}`).catch(() => null)),
    enabled: /^[1-9]\d{5}$/.test(pincode),
    staleTime: Infinity,
    retry: false,
  });
}

/** Changing location re-prices everything, so every cached query is refetched. */
export function useSetLocation() {
  const queryClient = useQueryClient();
  return useCallback(
    async (location: DeliveryLocation) => {
      await useLocationStore.getState().setLocation(location);
      await queryClient.invalidateQueries();
    },
    [queryClient],
  );
}

/** The shopper is outside every served area; `point` lets the sheet list the nearest ones first. */
export class NotServedError extends Error {
  readonly point: Point;
  constructor(place: DetectedPlace) {
    super(notServedMessage({ name: place.city ?? place.area, pincode: place.pincode }));
    this.name = "NotServedError";
    this.point = { lat: place.lat, lng: place.lng };
  }
}

export function useDetectLocation() {
  const setLocation = useSetLocation();
  return useMutation({
    mutationFn: async () => {
      const place = await detectCurrentPlace();
      const area = areaLabel(place);
      if (!area) throw new NotServedError(place);
      await setLocation({ lat: place.lat, lng: place.lng, label: withPincode(area, place.pincode), source: "gps" });
      return place;
    },
  });
}

export const useDeliveryLocation = () => useLocationStore((state) => state.location);
