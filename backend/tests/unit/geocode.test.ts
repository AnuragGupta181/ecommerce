import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryKvStore } from "../../src/infra/cache/memory.driver.js";
import { setCacheStore } from "../../src/infra/cache/cache.js";
import { placeAt, placeOfPincode, setGeocoder } from "../../src/integrations/geocode/geocode.js";
import { toPlace } from "../../src/integrations/geocode/nominatim.driver.js";

const rath = { lat: 25.594, lng: 79.567, name: "Rath", state: "Uttar Pradesh", pincode: "210431" };

afterEach(() => {
  setGeocoder(null);
  setCacheStore(new MemoryKvStore());
});

describe("geocoding", () => {
  it("reads the town and pincode from an OpenStreetMap answer", () => {
    expect(toPlace({ lat: "25.594", lon: "79.567", address: { town: "Rath", county: "Hamirpur", state: "Uttar Pradesh", postcode: "210 431" } })).toEqual(rath);
    expect(toPlace({ lat: "25.594", lon: "79.567", address: { village: "Aunta" } })).toMatchObject({ name: "Aunta", state: null, pincode: null });
    expect(toPlace({})).toBeNull();
  });

  it("asks once for nearby points and sends a rounded one", async () => {
    const reverse = vi.fn().mockResolvedValue(rath);
    setGeocoder({ reverse, pincode: vi.fn() });
    expect(await placeAt(25.59391, 79.56654)).toEqual(rath);
    expect(await placeAt(25.59409, 79.56661)).toEqual(rath);
    expect(reverse).toHaveBeenCalledTimes(1);
    expect(reverse).toHaveBeenCalledWith(25.594, 79.567);
  });

  it("answers null when the service fails or is off", async () => {
    setGeocoder({ reverse: vi.fn(), pincode: vi.fn().mockRejectedValue(new Error("down")) });
    expect(await placeOfPincode("210431")).toBeNull();
    setGeocoder(null);
    expect(await placeAt(25.5, 79.5)).toBeNull();
  });
});
