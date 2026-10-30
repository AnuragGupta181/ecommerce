import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "../../config/env.js";
import { objectKey } from "./storage.port.js";
import type { StorageDriver, StoredFile } from "./storage.port.js";

/** Development: the local uploads directory, served at /uploads. */
export class LocalStorageDriver implements StorageDriver {
  async save(buffer: Buffer, extension: string, folder: string): Promise<StoredFile> {
    const key = objectKey(extension, folder);
    const absolute = path.resolve(env.UPLOAD_DIR, key);
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, buffer);
    return { key, url: `${env.PUBLIC_URL.replace(/\/$/, "")}/uploads/${key}` };
  }
}
