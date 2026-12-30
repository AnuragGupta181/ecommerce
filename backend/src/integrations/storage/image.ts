import sharp from "sharp";
import { AppError } from "../../shared/errors/app-error.js";

/** Large enough for a zoomed product photo or a readable ID proof on any screen. */
const MAX_EDGE = 2000;
const QUALITY = 82;
/** Stops a small file that unpacks into a huge picture from exhausting memory. */
const MAX_PIXELS = 64_000_000;

/** Read from the file itself; the client-sent name and MIME type are not trusted. SVG is left out: it can hold scripts. */
const READABLE = new Set(["jpeg", "png", "webp", "gif", "tiff", "heif"]);

const UNSUPPORTED = "This image cannot be read. Use a JPEG, PNG, WebP, AVIF or GIF photo";

/**
 * Every upload is stored as one WebP: usually far smaller than the JPEG or PNG it came from, and
 * shown by every current browser and phone. Turns the photo upright, then drops its metadata,
 * which can include the GPS position where it was taken.
 */
export async function toWebp(input: Buffer): Promise<Buffer> {
  try {
    const image = sharp(input, { limitInputPixels: MAX_PIXELS });
    const { format } = await image.metadata();
    if (!format || !READABLE.has(format)) throw AppError.badRequest(UNSUPPORTED);
    return await image
      .rotate()
      .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true })
      .webp({ quality: QUALITY })
      .toBuffer();
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw AppError.badRequest(UNSUPPORTED);
  }
}
