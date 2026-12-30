import { describe, expect, it } from "vitest";
import { parseStoreSetup } from "../../prisma/store-setup.js";

const valid = {
  ADMIN_SEED_EMAIL: "Owner@example.com",
  ADMIN_SEED_PASSWORD: "a-long-password",
  STORE_SUPPORT_EMAIL: "help@example.com",
  STORE_SUPPORT_PHONE: "+911234567890",
  STORE_ADMIN_WHATSAPP: "+911234567890",
};

describe("parseStoreSetup", () => {
  it("accepts real values and lowercases the admin email", () => {
    expect(parseStoreSetup(valid).adminEmail).toBe("owner@example.com");
  });

  it("refuses missing and placeholder values", () => {
    expect(() => parseStoreSetup({ ...valid, STORE_ADMIN_WHATSAPP: undefined })).toThrow("STORE_ADMIN_WHATSAPP");
    expect(() => parseStoreSetup({ ...valid, ADMIN_SEED_EMAIL: "admin@haat.local" })).toThrow("ADMIN_SEED_EMAIL");
    expect(() => parseStoreSetup({ ...valid, STORE_SUPPORT_PHONE: "98000" })).toThrow("STORE_SUPPORT_PHONE");
  });

  it("does not print the password it rejects", () => {
    expect(() => parseStoreSetup({ ...valid, ADMIN_SEED_PASSWORD: "short-pw" })).toThrow(/^((?!short-pw)[\s\S])*$/);
  });
});
