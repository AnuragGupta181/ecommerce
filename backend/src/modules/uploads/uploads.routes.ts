import { Router, type Request, type Response } from "express";
import multer from "multer";
import { env } from "../../config/env.js";
import { AppError } from "../../shared/errors/app-error.js";
import { ok } from "../../shared/http/http.js";
import { adminOnly, authenticate, vendorOnly } from "../../shared/middleware/auth.js";
import { toWebp } from "../../integrations/storage/image.js";
import { storage } from "../../integrations/storage/storage.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.UPLOAD_MAX_MB * 1024 * 1024, files: 1 },
});

async function saveImage(req: Request, folder: string) {
  if (!req.file) throw AppError.badRequest("Attach an image in the 'file' field");
  return storage.save(await toWebp(req.file.buffer), "webp", folder);
}

export const adminUploadsRouter = Router();
adminUploadsRouter.use(adminOnly);

adminUploadsRouter.post("/", upload.single("file"), async (req: Request, res: Response) => {
  res.status(201).json(ok(await saveImage(req, "catalog")));
});

export const uploadsRouter = Router();

uploadsRouter.post("/avatar", authenticate, upload.single("file"), async (req: Request, res: Response) => {
  res.status(201).json(ok(await saveImage(req, "avatars")));
});

/** A customer's photo of goods they want to return. */
uploadsRouter.post("/return-photo", authenticate, upload.single("file"), async (req: Request, res: Response) => {
  res.status(201).json(ok(await saveImage(req, "returns")));
});

/** Vendor portal: /vendor/uploads (product photos, shop logo, ID proof photo) */
export const vendorUploadsRouter = Router();
vendorUploadsRouter.use(vendorOnly);

vendorUploadsRouter.post("/", upload.single("file"), async (req: Request, res: Response) => {
  res.status(201).json(ok(await saveImage(req, "vendors")));
});
