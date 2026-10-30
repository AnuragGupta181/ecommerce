import path from "node:path";
import { randomToken } from "../../shared/utils/crypto.js";

export type StoredFile = { url: string; key: string };

export interface StorageDriver {
  save(buffer: Buffer, extension: string, folder: string): Promise<StoredFile>;
}

export const CONTENT_TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf" };

/** folder/2026/10/<random>.ext — unguessable, and grouped by month for housekeeping. */
export function objectKey(extension: string, folder: string) {
  const now = new Date();
  return path.posix.join(folder, String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, "0"), `${randomToken(12)}.${extension}`);
}
