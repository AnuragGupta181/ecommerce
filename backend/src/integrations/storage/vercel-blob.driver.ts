import { put } from "@vercel/blob";
import { env } from "../../config/env.js";
import { CONTENT_TYPES, objectKey } from "./storage.port.js";
import type { StorageDriver, StoredFile } from "./storage.port.js";

/** Vercel (serverless, read-only disk): Vercel Blob. */
export class VercelBlobDriver implements StorageDriver {
  async save(buffer: Buffer, extension: string, folder: string): Promise<StoredFile> {
    const key = objectKey(extension, folder);
    const blob = await put(key, buffer, { access: "public", contentType: CONTENT_TYPES[extension], token: env.BLOB_READ_WRITE_TOKEN });
    return { key: blob.pathname, url: blob.url };
  }
}
