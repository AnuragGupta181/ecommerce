import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { idParam, ok, requireUser, requireVendorId } from "../../shared/http/http.js";
import { adminOnly, vendorOnly } from "../../shared/middleware/auth.js";
import { tradingForWrites } from "../vendors/vendor-guard.js";
import * as rules from "./return-rules.service.js";
import { acceptReturnSchema, counterRequestSchema, refundQuoteSchema, rejectReturnSchema, returnListQuery, returnLookupQuery, shopPolicySchema } from "./returns.schema.js";
import * as service from "./returns.service.js";

const actorOf = (req: Request) => {
  const auth = requireUser(req);
  return { id: auth.userId, role: auth.role, vendorId: auth.vendorId };
};
const categoryParam = z.object({ categoryId: z.string().min(1) });

/** Vendor portal: /vendor/returns. Goods of online orders brought back to the counter. */
export const vendorReturnsRouter = Router();
vendorReturnsRouter.use(vendorOnly, tradingForWrites);
const scopeOf = (req: Request) => ({ vendorId: requireVendorId(req) });

vendorReturnsRouter.get("/", async (req: Request, res: Response) => {
  const { items, meta } = await service.listReturns(returnListQuery.parse(req.query), scopeOf(req));
  res.json(ok(items, meta));
});

vendorReturnsRouter.get("/lookup", async (req: Request, res: Response) => {
  res.json(ok(await service.lookup(requireVendorId(req), returnLookupQuery.parse(req.query).q)));
});

vendorReturnsRouter.post("/", async (req: Request, res: Response) => {
  res.status(201).json(ok(await service.requestAtCounter(requireVendorId(req), counterRequestSchema.parse(req.body), actorOf(req))));
});

vendorReturnsRouter.get("/:id", async (req: Request, res: Response) => {
  res.json(ok(await service.getReturn(idParam.parse(req.params).id, scopeOf(req))));
});

vendorReturnsRouter.post("/:id/quote", async (req: Request, res: Response) => {
  res.json(ok(await service.quoteRefund(idParam.parse(req.params).id, refundQuoteSchema.parse(req.body).items, scopeOf(req))));
});

vendorReturnsRouter.post("/:id/accept", async (req: Request, res: Response) => {
  res.json(ok(await service.acceptReturn(idParam.parse(req.params).id, acceptReturnSchema.parse(req.body), actorOf(req), scopeOf(req))));
});

vendorReturnsRouter.post("/:id/reject", async (req: Request, res: Response) => {
  res.json(ok(await service.rejectReturn(idParam.parse(req.params).id, rejectReturnSchema.parse(req.body).reason, actorOf(req), scopeOf(req))));
});

/** Vendor portal: /vendor/return-policies. The shop's own rule per category. */
export const vendorReturnPoliciesRouter = Router();
vendorReturnPoliciesRouter.use(vendorOnly, tradingForWrites);

vendorReturnPoliciesRouter.get("/", async (req: Request, res: Response) => {
  res.json(ok(await rules.listShopPolicies(requireVendorId(req))));
});

vendorReturnPoliciesRouter.put("/:categoryId", async (req: Request, res: Response) => {
  res.json(ok(await rules.setShopPolicy(requireVendorId(req), categoryParam.parse(req.params).categoryId, shopPolicySchema.parse(req.body), actorOf(req))));
});

vendorReturnPoliciesRouter.delete("/:categoryId", async (req: Request, res: Response) => {
  res.json(ok(await rules.removeShopPolicy(requireVendorId(req), categoryParam.parse(req.params).categoryId, actorOf(req))));
});

/** Admin: /admin/returns. The same steps for any shop; the admin's login replaces the owner's PIN. */
export const adminReturnsRouter = Router();
adminReturnsRouter.use(adminOnly);

adminReturnsRouter.get("/", async (req: Request, res: Response) => {
  const { items, meta } = await service.listReturns(returnListQuery.parse(req.query));
  res.json(ok(items, meta));
});

adminReturnsRouter.get("/:id", async (req: Request, res: Response) => {
  res.json(ok(await service.getReturn(idParam.parse(req.params).id)));
});

adminReturnsRouter.post("/:id/quote", async (req: Request, res: Response) => {
  res.json(ok(await service.quoteRefund(idParam.parse(req.params).id, refundQuoteSchema.parse(req.body).items, {})));
});

adminReturnsRouter.post("/:id/accept", async (req: Request, res: Response) => {
  res.json(ok(await service.acceptReturn(idParam.parse(req.params).id, acceptReturnSchema.parse(req.body), actorOf(req))));
});

adminReturnsRouter.post("/:id/reject", async (req: Request, res: Response) => {
  res.json(ok(await service.rejectReturn(idParam.parse(req.params).id, rejectReturnSchema.parse(req.body).reason, actorOf(req))));
});

/** Admin: /admin/return-policies/:vendorId. See, change and remove a shop's own rules. */
export const adminReturnPoliciesRouter = Router();
adminReturnPoliciesRouter.use(adminOnly);
const vendorParam = z.object({ vendorId: z.string().min(1) });

adminReturnPoliciesRouter.get("/:vendorId", async (req: Request, res: Response) => {
  res.json(ok(await rules.listShopPolicies(vendorParam.parse(req.params).vendorId)));
});

adminReturnPoliciesRouter.put("/:vendorId/:categoryId", async (req: Request, res: Response) => {
  res.json(ok(await rules.setShopPolicy(vendorParam.parse(req.params).vendorId, categoryParam.parse(req.params).categoryId, shopPolicySchema.parse(req.body), actorOf(req))));
});

adminReturnPoliciesRouter.delete("/:vendorId/:categoryId", async (req: Request, res: Response) => {
  res.json(ok(await rules.removeShopPolicy(vendorParam.parse(req.params).vendorId, categoryParam.parse(req.params).categoryId, actorOf(req))));
});
