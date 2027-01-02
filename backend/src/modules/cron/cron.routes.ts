import { timingSafeEqual } from "node:crypto";
import { Router, type NextFunction, type Request, type Response } from "express";
import { env } from "../../config/env.js";
import { AppError } from "../../shared/errors/app-error.js";
import { ok } from "../../shared/http/http.js";
import { runDaily } from "./daily.service.js";
import { sweepPayments } from "../payments/payments.service.js";
import { sweepPickups } from "../orders/pickup.service.js";

/** Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`; nothing else may trigger jobs. */
function requireCronSecret(req: Request, _res: Response, next: NextFunction) {
  const expected = env.CRON_SECRET;
  if (!expected) throw AppError.serviceUnavailable("CRON_SECRET is not configured");
  const given = req.header("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw AppError.unauthorized("Invalid cron secret");
  next();
}

export const cronRouter = Router();
cronRouter.use(requireCronSecret);

// Vercel Cron issues GET requests; POST is kept for manual runs.
cronRouter.get("/daily", async (_req: Request, res: Response) => {
  res.json(ok(await runDaily()));
});
cronRouter.post("/daily", async (_req: Request, res: Response) => {
  res.json(ok(await runDaily()));
});

// Closes unpaid online orders and re-sends refunds; safe to call every few minutes.
cronRouter.get("/payments", async (_req: Request, res: Response) => {
  res.json(ok(await sweepPayments()));
});
cronRouter.post("/payments", async (_req: Request, res: Response) => {
  res.json(ok(await sweepPayments()));
});

// Pickup reminders and expiry; safe to call every few minutes (each action is recorded once).
cronRouter.get("/pickups", async (_req: Request, res: Response) => {
  res.json(ok(await sweepPickups()));
});
cronRouter.post("/pickups", async (_req: Request, res: Response) => {
  res.json(ok(await sweepPickups()));
});

