/**
 * next/image loader. Vercel's Hobby plan allows 5,000 image optimizations a month and the store
 * used them up, so Vercel's optimizer is not used at all:
 *
 * - Cloudinary photos (the production storage driver) are resized and compressed by Cloudinary
 *   itself, through URL transformations, which the Cloudinary plan already covers.
 * - Everything else (bundled logos and art, local-driver photos in dev, other storage hosts) is
 *   served as is. The width only goes into the query string so each srcset entry stays distinct.
 */

type LoaderProps = { src: string; width: number; quality?: number };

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
  const cloudinary = cloudinaryUrl({ src, width, quality });
  if (cloudinary) return cloudinary;
  const separator = src.includes("?") ? "&" : "?";
  return `${src}${separator}w=${width}`;
}
