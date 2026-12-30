import sharp from "sharp";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "../../src/infra/db/prisma.js";
import { storage } from "../../src/integrations/storage/storage.js";
import { api, createUserSession } from "../helpers.js";

let admin: Awaited<ReturnType<typeof createUserSession>>;

beforeAll(async () => {
  admin = await createUserSession("ADMIN");
});
afterEach(() => {
  vi.restoreAllMocks();
});
afterAll(() => prisma.$disconnect());

describe("image uploads", () => {
  it("stores a JPEG photo as WebP", async () => {
    const save = vi.spyOn(storage, "save").mockResolvedValue({ key: "k", url: "https://img.test/k.webp" });
    const photo = await sharp({ create: { width: 50, height: 50, channels: 3, background: "#0b3d6b" } }).jpeg().toBuffer();
    await api().post("/api/v1/admin/uploads").set(admin.auth).attach("file", photo, "photo.jpg").expect(201);
    const [stored, extension] = save.mock.calls[0]!;
    expect(extension).toBe("webp");
    expect((await sharp(stored).metadata()).format).toBe("webp");
  });

  it("refuses a file that only claims to be an image", async () => {
    const save = vi.spyOn(storage, "save");
    await api().post("/api/v1/admin/uploads").set(admin.auth).attach("file", Buffer.from("plain text, not a photo"), "photo.png").expect(400);
    expect(save).not.toHaveBeenCalled();
  });
});
