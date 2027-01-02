import { Router, type Request, type Response } from "express";
import { ok } from "../../shared/http/http.js";
import { rawBodyOf } from "../../shared/http/raw-body.js";
import * as service from "./payments.service.js";

/** No login and no bot check: Razorpay's signature over the raw body is the proof. */
export const paymentsRouter = Router();

paymentsRouter.post("/razorpay/webhook", async (req: Request, res: Response) => {
  await service.handleWebhook(rawBodyOf(req), req.header("x-razorpay-signature"));
  res.json(ok({ received: true }));
});
