import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { env } from "../../config/env.js";
import { CONTENT_TYPES, objectKey } from "./storage.port.js";
import type { StorageDriver, StoredFile } from "./storage.port.js";

/** Render / AWS: any S3-compatible bucket (AWS S3, Cloudflare R2, Backblaze B2 …). */
export class S3StorageDriver implements StorageDriver {
  private readonly client = new S3Client({
    region: env.S3_REGION,
    endpoint: env.S3_ENDPOINT,
    forcePathStyle: Boolean(env.S3_ENDPOINT),
    credentials: env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY ? { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY } : undefined,
  });

  async save(buffer: Buffer, extension: string, folder: string): Promise<StoredFile> {
    if (!env.S3_BUCKET || !env.S3_PUBLIC_URL) throw new Error("S3_BUCKET and S3_PUBLIC_URL are required for the s3 storage driver");
    const key = objectKey(extension, folder);
    await this.client.send(new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: key, Body: buffer, ContentType: CONTENT_TYPES[extension], CacheControl: "public, max-age=31536000, immutable" }));
    return { key, url: `${env.S3_PUBLIC_URL.replace(/\/$/, "")}/${key}` };
  }
}
