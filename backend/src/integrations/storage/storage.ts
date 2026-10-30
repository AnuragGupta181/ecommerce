import { env } from "../../config/env.js";
import { CloudinaryDriver } from "./cloudinary.driver.js";
import { LocalStorageDriver } from "./local.driver.js";
import { S3StorageDriver } from "./s3.driver.js";
import type { StorageDriver } from "./storage.port.js";
import { VercelBlobDriver } from "./vercel-blob.driver.js";

export type { StorageDriver, StoredFile } from "./storage.port.js";

function createDriver(): StorageDriver {
  switch (env.STORAGE_DRIVER) {
    case "cloudinary":
      return new CloudinaryDriver();
    case "vercel-blob":
      return new VercelBlobDriver();
    case "s3":
      return new S3StorageDriver();
    case "local":
      return new LocalStorageDriver();
  }
}

export const storage: StorageDriver = createDriver();
