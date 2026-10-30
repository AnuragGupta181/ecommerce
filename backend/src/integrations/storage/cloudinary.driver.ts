import { createHash } from "node:crypto";
import { env } from "../../config/env.js";
import { CONTENT_TYPES, objectKey } from "./storage.port.js";
import type { StorageDriver, StoredFile } from "./storage.port.js";

/** Cloudinary signed upload (works from any host). Configured by CLOUDINARY_URL. */
export class CloudinaryDriver implements StorageDriver {
  private config() {
    const raw = env.CLOUDINARY_URL;
    const match = raw ? /^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/.exec(raw) : null;
    if (!match || match[1]!.includes("<") || match[2]!.includes("<")) {
      throw new Error("CLOUDINARY_URL is missing or still has placeholder credentials (cloudinary://<api_key>:<api_secret>@<cloud_name>)");
    }
    return { apiKey: match[1]!, apiSecret: match[2]!, cloudName: match[3]! };
  }

  async save(buffer: Buffer, extension: string, folder: string): Promise<StoredFile> {
    const { apiKey, apiSecret, cloudName } = this.config();
    const publicId = objectKey(extension, folder).replace(/\.[^.]+$/, "");
    const timestamp = String(Math.floor(Date.now() / 1000));
    // Signature: SHA-1 of the alphabetically sorted signed params followed by the secret.
    const signature = createHash("sha1").update(`public_id=${publicId}&timestamp=${timestamp}${apiSecret}`).digest("hex");
    const form = new FormData();
    form.append("file", `data:${CONTENT_TYPES[extension] ?? "application/octet-stream"};base64,${buffer.toString("base64")}`);
    form.append("public_id", publicId);
    form.append("timestamp", timestamp);
    form.append("api_key", apiKey);
    form.append("signature", signature);
    const resource = extension === "pdf" ? "raw" : "image";
    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${resource}/upload`, { method: "POST", body: form, signal: AbortSignal.timeout(20_000) });
    const json = (await res.json().catch(() => null)) as { secure_url?: string; public_id?: string; error?: { message?: string } } | null;
    if (!res.ok || !json?.secure_url) throw new Error(`Cloudinary upload failed: ${json?.error?.message ?? res.status}`);
    return { key: json.public_id ?? publicId, url: json.secure_url };
  }
}
