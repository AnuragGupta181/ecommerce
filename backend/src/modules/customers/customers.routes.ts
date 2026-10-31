import { Router, type Request, type Response } from "express";
import { idParam, ok, requireUser, requireVendorId } from "../../shared/http/http.js";
import { adminOnly, vendorOnly } from "../../shared/middleware/auth.js";
import { prisma } from "../../infra/db/prisma.js";
import { tradingForWrites } from "../vendors/vendor-guard.js";
import { customerReportQuery, defaulterSchema, reportCustomerSchema, resolveReportSchema, shopCodBlockSchema, shopCustomerQuery } from "./customers.schema.js";
import { listShopCustomers } from "./customer-tags.service.js";
import * as risk from "./customer-risk.service.js";

const actorOf = (req: Request) => {
  const auth = requireUser(req);
  return { id: auth.userId, role: auth.role, vendorId: auth.vendorId };
};

/** Vendor portal: /vendor/customers — the shop's customers with tags, and each one's pay-later risk. */
export const vendorCustomersRouter = Router();
vendorCustomersRouter.use(vendorOnly);
vendorCustomersRouter.use(tradingForWrites);

vendorCustomersRouter.get("/", async (req: Request, res: Response) => {
  const { items, meta } = await listShopCustomers(requireVendorId(req), shopCustomerQuery.parse(req.query));
  res.json(ok(items, meta));
});

vendorCustomersRouter.put("/:id/cod-block", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await risk.setShopCodBlock(requireVendorId(req), id, shopCodBlockSchema.parse(req.body), actorOf(req))));
});

vendorCustomersRouter.post("/:id/report", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.status(201).json(ok(await risk.reportCustomer(requireVendorId(req), id, reportCustomerSchema.parse(req.body), actorOf(req))));
});

/** Admin: /admin/customers/:id/… risk actions, beside the customer routes in users.routes.ts. */
export const adminCustomerRiskRouter = Router();
adminCustomerRiskRouter.use(adminOnly);

adminCustomerRiskRouter.get("/:id/risk", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await risk.riskSummary(prisma, id, null)));
});

adminCustomerRiskRouter.patch("/:id/defaulter", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await risk.setDefaulter(id, defaulterSchema.parse(req.body), actorOf(req))));
});

adminCustomerRiskRouter.delete("/:id/cod-block", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await risk.clearCodBlock(id, actorOf(req))));
});

/** Admin: /admin/customer-reports — shops asking the admin to look at a customer. */
export const adminCustomerReportsRouter = Router();
adminCustomerReportsRouter.use(adminOnly);

adminCustomerReportsRouter.get("/", async (req: Request, res: Response) => {
  const { items, meta } = await risk.listCustomerReports(customerReportQuery.parse(req.query));
  res.json(ok(items, meta));
});

adminCustomerReportsRouter.patch("/:id", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await risk.resolveCustomerReport(id, resolveReportSchema.parse(req.body), actorOf(req))));
});
