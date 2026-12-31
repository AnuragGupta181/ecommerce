/**
 * next/image loader. Each photo is resized by whoever stores it:
 *
 * - Photos in our Vercel Blob store (the production storage driver) go through Vercel's optimizer.
 *   `next.config.ts` lets it touch this store only, so nobody can spend our quota on other images.
 * - Cloudinary photos (uploads from before the move) are resized by Cloudinary, through the URL.
 * - Everything else (bundled logos and art, local-driver photos in dev, other storage hosts) is
 *   served as is. The width only goes into the query string so each srcset entry stays distinct.
 */

type LoaderProps = { src: string; width: number; quality?: number };

/** Public host of the `grolo-photos` Blob store. A new store needs its host here. */
export const BLOB_HOST = "l6ecjhrwtg1k5d2k.public.blob.vercel-storage.com";

/** Next only accepts qualities listed in `images.qualities`, which is [75] by default. */
const BLOB_QUALITY = 75;

const CLOUDINARY_UPLOAD = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/;

export function cloudinaryUrl({ src, width, quality }: LoaderProps): string | null {
  const match = CLOUDINARY_UPLOAD.exec(src);
  if (!match) return null;
  const [, base, rest] = match;
  // c_limit never upscales a small photo; f_auto picks WebP or AVIF per browser.
  const transform = ["f_auto", "c_limit", `w_${width}`, `q_${quality ?? "auto"}`].join(",");
  return `${base}${transform}/${rest}`;
}

export default function imageLoader({ src, width, quality }: LoaderProps): string {
  if (src.startsWith(`https://${BLOB_HOST}/`)) return `/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=${BLOB_QUALITY}`;
  const cloudinary = cloudinaryUrl({ src, width, quality });
  if (cloudinary) return cloudinary;
  const separator = src.includes("?") ? "&" : "?";
  return `${src}${separator}w=${width}`;
}
