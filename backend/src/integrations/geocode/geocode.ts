import { setTimeout as sleep } from "node:timers/promises";
import { env, isTest } from "../../config/env.js";
import { cacheKeys } from "../../infra/cache/cache-keys.js";
import { tryCache } from "../../infra/cache/cache.js";
import { logger } from "../../infra/logging/logger.js";
import type { GeocodedPlace, Geocoder } from "./geocode.port.js";
import { NominatimGeocoder } from "./nominatim.driver.js";

/** Pincodes rarely move. A "not found" is kept for a day, in case the map gains it. */
const FOUND_TTL_SECONDS = 30 * 24 * 60 * 60;
const MISSING_TTL_SECONDS = 24 * 60 * 60;
const TURN_TRIES = 4;
const TURN_WAIT_MS = 600;

// Tests never call out, whatever a developer's .env says.
let geocoder: Geocoder | null = env.GEOCODE_DRIVER === "nominatim" && !isTest ? new NominatimGeocoder(env.GEOCODE_USER_AGENT) : null;

/** Tests swap in a fake. */
export function setGeocoder(next: Geocoder | null) {
  geocoder = next;
}

/** One request a second across every instance: whoever creates the key holds this second's turn. */
async function takeTurn(): Promise<boolean> {
  for (let attempt = 0; attempt < TURN_TRIES; attempt++) {
    if (await tryCache("geocode-turn", (kv) => kv.setIfAbsent(cacheKeys.geocodeTurn(), 1, 1), false)) return true;
    await sleep(TURN_WAIT_MS);
  }
  return false;
}

/** Null when the place is unknown or the lookup is busy, off or down: a name is a nicety, never a blocker. */
async function lookup(key: string, call: (geocoder: Geocoder) => Promise<GeocodedPlace | null>): Promise<GeocodedPlace | null> {
  if (!geocoder) return null;
  const cached = await tryCache("geocode", (kv) => kv.get<{ place: GeocodedPlace | null }>(cacheKeys.geocode(key)), null);
  if (cached) return cached.place;
  if (!(await takeTurn())) return null;
  try {
    const place = await call(geocoder);
    await tryCache("geocode", (kv) => kv.set(cacheKeys.geocode(key), { place }, place ? FOUND_TTL_SECONDS : MISSING_TTL_SECONDS), undefined);
    return place;
  } catch (err) {
    logger.warn({ err }, "Geocoder unavailable");
    return null;
  }
}

/** Rounded to about 100 m: enough for a pincode, it shares cache entries and keeps the exact spot private. */
export function placeAt(lat: number, lng: number) {
  const [roundLat, roundLng] = [Number(lat.toFixed(3)), Number(lng.toFixed(3))];
  return lookup(`at:${roundLat},${roundLng}`, (service) => service.reverse(roundLat, roundLng));
}

export function placeOfPincode(pincode: string) {
  return lookup(`pin:${pincode}`, (service) => service.pincode(pincode));
}
