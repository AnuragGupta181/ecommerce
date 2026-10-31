import { Router, type Request, type Response } from "express";
import { idParam, ok, requireUser, requireVendorId } from "../../shared/http/http.js";
import { adminOnly, authenticate, vendorOnly } from "../../shared/middleware/auth.js";
import { tradingForWrites } from "../vendors/vendor-guard.js";
import * as purchases from "./membership-purchase.service.js";
import { adminMembershipQuery, claimPurchaseSchema, confirmPurchaseSchema, membershipListQuery, membershipLookupQuery, planPatchSchema, planSchema, purchaseListQuery, refundSchema, rejectPurchaseSchema, sellSchema, startPurchaseSchema } from "./memberships.schema.js";
import * as service from "./memberships.service.js";

const actorOf = (req: Request) => {
  const auth = requireUser(req);
  return { id: auth.userId, role: auth.role, vendorId: auth.vendorId };
};

/** Vendor portal: /vendor/membership-plans (owner edits) and /vendor/memberships. */
export const vendorMembershipPlansRouter = Router();
vendorMembershipPlansRouter.use(vendorOnly);
vendorMembershipPlansRouter.use(tradingForWrites);

vendorMembershipPlansRouter.get("/", async (req: Request, res: Response) => {
  res.json(ok(await service.listPlans(requireVendorId(req))));
});

vendorMembershipPlansRouter.post("/", async (req: Request, res: Response) => {
  res.status(201).json(ok(await service.createPlan(requireVendorId(req), planSchema.parse(req.body), actorOf(req))));
});

vendorMembershipPlansRouter.patch("/:id", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await service.updatePlan(requireVendorId(req), id, planPatchSchema.parse(req.body), actorOf(req))));
});

export const vendorMembershipsRouter = Router();
vendorMembershipsRouter.use(vendorOnly);
vendorMembershipsRouter.use(tradingForWrites);

vendorMembershipsRouter.get("/", async (req: Request, res: Response) => {
  const { items, meta } = await service.listMemberships(requireVendorId(req), membershipListQuery.parse(req.query));
  res.json(ok(items, meta));
});

vendorMembershipsRouter.get("/lookup", async (req: Request, res: Response) => {
  const { phone, total } = membershipLookupQuery.parse(req.query);
  res.json(ok(await service.membershipForPhone(requireVendorId(req), phone, total)));
});

vendorMembershipsRouter.post("/", async (req: Request, res: Response) => {
  res.status(201).json(ok(await service.sellMembership(requireVendorId(req), sellSchema.parse(req.body), actorOf(req))));
});

vendorMembershipsRouter.get("/:id", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await service.getMembership(requireVendorId(req), id)));
});

vendorMembershipsRouter.post("/:id/refund", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await service.refundMembership(requireVendorId(req), id, refundSchema.parse(req.body), actorOf(req))));
});

/** Admin: /admin/memberships — every shop's members and what the shops hold, read-only. */
export const adminMembershipsRouter = Router();
adminMembershipsRouter.use(adminOnly);

adminMembershipsRouter.get("/", async (req: Request, res: Response) => {
  const { items, meta } = await service.listMembershipsAdmin(adminMembershipQuery.parse(req.query));
  res.json(ok(items, meta));
});

/** Customer: /memberships — their memberships at shops, by the phone on their account. */
export const customerMembershipsRouter = Router();
customerMembershipsRouter.use(authenticate);

customerMembershipsRouter.get("/", async (req: Request, res: Response) => {
  res.json(ok(await service.customerMemberships(requireUser(req).userId)));
});

customerMembershipsRouter.get("/purchases", async (req: Request, res: Response) => {
  res.json(ok(await purchases.myPurchases(requireUser(req).userId)));
});

customerMembershipsRouter.post("/purchases", async (req: Request, res: Response) => {
  res.status(201).json(ok(await purchases.startPurchase(requireUser(req).userId, startPurchaseSchema.parse(req.body).planId)));
});

customerMembershipsRouter.post("/purchases/:id/claim", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await purchases.claimPurchase(requireUser(req).userId, id, claimPurchaseSchema.parse(req.body ?? {}).reference)));
});

customerMembershipsRouter.post("/purchases/:id/cancel", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await purchases.cancelPurchase(requireUser(req).userId, id)));
});

/** Vendor portal: /vendor/membership-purchases — memberships customers paid for from the app. */
export const vendorMembershipPurchasesRouter = Router();
vendorMembershipPurchasesRouter.use(vendorOnly);
vendorMembershipPurchasesRouter.use(tradingForWrites);

vendorMembershipPurchasesRouter.get("/", async (req: Request, res: Response) => {
  const { items, meta } = await purchases.listPurchases(requireVendorId(req), purchaseListQuery.parse(req.query));
  res.json(ok(items, meta));
});

vendorMembershipPurchasesRouter.post("/:id/confirm", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await purchases.confirmPurchase(requireVendorId(req), id, confirmPurchaseSchema.parse(req.body ?? {}), actorOf(req))));
});

vendorMembershipPurchasesRouter.post("/:id/reject", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await purchases.rejectPurchase(requireVendorId(req), id, rejectPurchaseSchema.parse(req.body).reason, actorOf(req))));
});
