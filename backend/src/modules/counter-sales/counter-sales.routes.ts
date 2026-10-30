import { Router, type Request, type Response } from "express";
import { idParam, ok, requireUser, requireVendorId } from "../../shared/http/http.js";
import { vendorOnly } from "../../shared/middleware/auth.js";
import { tradingForWrites } from "../vendors/vendor-guard.js";
import { counterQuoteSchema, counterSaleSchema, posCatalogQuery, posLookupQuery } from "./counter-sales.schema.js";
import { counterSaleListQuery, listCounterSales } from "./counter-sales.service.js";
import { createCounterBill, getCounterSale, posCatalog, posLookup, quoteCounterBill } from "./pos.service.js";

const actorOf = (req: Request) => {
  const auth = requireUser(req);
  return { id: auth.userId, role: auth.role, vendorId: auth.vendorId };
};

/** Vendor portal: /vendor/counter-sales (saved bills) */
export const vendorCounterSalesRouter = Router();
vendorCounterSalesRouter.use(vendorOnly);
vendorCounterSalesRouter.use(tradingForWrites);

vendorCounterSalesRouter.get("/", async (req: Request, res: Response) => {
  const { items, meta } = await listCounterSales(requireVendorId(req), counterSaleListQuery.parse(req.query));
  res.json(ok(items, meta));
});

vendorCounterSalesRouter.post("/", async (req: Request, res: Response) => {
  res.status(201).json(ok(await createCounterBill(requireVendorId(req), counterSaleSchema.parse(req.body), actorOf(req))));
});

vendorCounterSalesRouter.get("/:id", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await getCounterSale(requireVendorId(req), id)));
});

/** Vendor portal: /vendor/pos (the counter screen: catalog for scanning, live bill) */
export const vendorPosRouter = Router();
vendorPosRouter.use(vendorOnly);
vendorPosRouter.use(tradingForWrites);

vendorPosRouter.get("/catalog", async (req: Request, res: Response) => {
  const { branchId } = posCatalogQuery.parse(req.query);
  res.json(ok(await posCatalog(requireVendorId(req), branchId)));
});

vendorPosRouter.get("/lookup", async (req: Request, res: Response) => {
  const { branchId, code } = posLookupQuery.parse(req.query);
  res.json(ok(await posLookup(requireVendorId(req), branchId, code)));
});

// Writes nothing, but a suspended shop cannot bill, so tradingForWrites refusing it is right.
vendorPosRouter.post("/quote", async (req: Request, res: Response) => {
  res.json(ok(await quoteCounterBill(requireVendorId(req), counterQuoteSchema.parse(req.body))));
});
