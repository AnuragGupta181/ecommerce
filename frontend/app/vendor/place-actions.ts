"use server";

import { publicApi } from "@/lib/server/api";
import type { DetectedPlace } from "@/lib/branch-point";

/** The town at a GPS point. Public, because shop sign-up has no session yet. Null when unknown: it never blocks the form. */
export async function placeAt(lat: number, lng: number): Promise<DetectedPlace | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return publicApi.get<DetectedPlace | null>(`/geo/place?lat=${lat}&lng=${lng}`).catch(() => null);
}
