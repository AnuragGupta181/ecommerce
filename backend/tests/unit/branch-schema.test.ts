import { describe, expect, it } from "vitest";
import { branchInputSchema, branchUpdateSchema } from "../../src/modules/branches/branch.schema.js";

const branch = { name: "Rath", address: "1 Main Bazaar", city: "Rath", state: "Uttar Pradesh", pincode: "210431", lat: 25.5937, lng: 79.5665 };
const badFields = (input: object) => branchInputSchema.safeParse(input).error?.issues.map((issue) => issue.path.join("."));

describe("shop branch location", () => {
  it("accepts places in India, islands included", () => {
    expect(branchInputSchema.safeParse(branch).success).toBe(true);
    expect(branchInputSchema.safeParse({ ...branch, lat: 6.8, lng: 93.9 }).success).toBe(true);
  });

  it("refuses an empty location, whether it arrives as 0 or null", () => {
    expect(badFields({ ...branch, lat: 0, lng: 0 })).toEqual(["lat", "lng"]);
    expect(badFields({ ...branch, lat: null })).toEqual(["lat"]);
  });

  it("refuses swapped numbers and places outside India", () => {
    expect(badFields({ ...branch, lat: branch.lng, lng: branch.lat })).toEqual(["lat", "lng"]);
    expect(badFields({ ...branch, lat: 51.5, lng: -0.12 })).toEqual(["lat", "lng"]);
  });

  it("checks the location on edit too, but only when it is sent", () => {
    expect(branchUpdateSchema.safeParse({ lat: 0, lng: 0 }).success).toBe(false);
    expect(branchUpdateSchema.safeParse({ name: "Rath 2" }).success).toBe(true);
  });
});
