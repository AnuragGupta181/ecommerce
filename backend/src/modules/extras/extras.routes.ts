import { Router, type Request, type Response } from "express";
import { idParam, ok, requireUser, requireVendorId } from "../../shared/http/http.js";
import { vendorOnly } from "../../shared/middleware/auth.js";
import { tradingForWrites } from "../vendors/vendor-guard.js";
import { extraInputSchema, extraUpdateSchema } from "./extras.schema.js";
import * as service from "./extras.service.js";

const actorOf = (req: Request) => {
  const auth = requireUser(req);
  return { id: auth.userId, role: auth.role, vendorId: auth.vendorId };
};

/** Vendor portal: /vendor/extras (carry bags and other bill add-ons) */
export const vendorExtrasRouter = Router();
vendorExtrasRouter.use(vendorOnly);
vendorExtrasRouter.use(tradingForWrites);

vendorExtrasRouter.get("/", async (req: Request, res: Response) => {
  res.json(ok(await service.listExtras(requireVendorId(req))));
});

vendorExtrasRouter.post("/", async (req: Request, res: Response) => {
  res.status(201).json(ok(await service.createExtra(requireVendorId(req), extraInputSchema.parse(req.body), actorOf(req))));
});

vendorExtrasRouter.patch("/:id", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await service.updateExtra(requireVendorId(req), id, extraUpdateSchema.parse(req.body), actorOf(req))));
});

vendorExtrasRouter.delete("/:id", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await service.deleteExtra(requireVendorId(req), id, actorOf(req))));
});
