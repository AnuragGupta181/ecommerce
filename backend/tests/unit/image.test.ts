import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { toWebp } from "../../src/integrations/storage/image.js";

const photo = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: "#d69a5e" } });

describe("toWebp", () => {
  it.each(["jpeg", "png", "webp", "gif", "avif"] as const)("stores a %s upload as WebP", async (format) => {
    const result = await sharp(await toWebp(await photo(60, 40).toFormat(format).toBuffer())).metadata();
    expect(result).toMatchObject({ format: "webp", width: 60, height: 40 });
  });

  it("shrinks a large photo and never enlarges a small one", async () => {
    const large = await sharp(await toWebp(await photo(4000, 3000).jpeg().toBuffer())).metadata();
    expect([large.width, large.height]).toEqual([2000, 1500]);
  });

  it("turns a phone photo upright and drops its metadata", async () => {
    const sideways = await photo(60, 40).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    const result = await sharp(await toWebp(sideways)).metadata();
    expect([result.width, result.height]).toEqual([40, 60]);
    expect(result.exif).toBeUndefined();
    expect(result.orientation).toBeUndefined();
  });

  it("keeps transparency", async () => {
    const logo = await sharp({ create: { width: 10, height: 10, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    expect((await sharp(await toWebp(logo)).metadata()).hasAlpha).toBe(true);
  });

  it("refuses SVG and files that are not images", async () => {
    await expect(toWebp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(toWebp(Buffer.from("not an image at all"))).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
