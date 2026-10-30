import { Router, type Request, type Response } from "express";
import { idParam, ok, requireUser, requireVendorId } from "../../shared/http/http.js";
import { vendorOnly } from "../../shared/middleware/auth.js";
import { tradingForWrites } from "../vendors/vendor-guard.js";
import { counterQuoteSchema, counterSaleSchema, linkBarcodeSchema, posCatalogQuery, posCustomerQuery, posLookupQuery, posSeriesQuery, resolveMismatchSchema, stockInSchema, stockOutSchema } from "./counter-sales.schema.js";
import { linkBarcode, stockIn, stockOut } from "./pos-stock.service.js";
import { listPickups, sweepPickups } from "../orders/pickup.service.js";
import { counterSaleListQuery, listCounterSales } from "./counter-sales.service.js";
import { createCounterBill, getCounterSale, listMismatches, posCatalog, posCustomer, posLookup, posSeries, quoteCounterBill, resolveMismatch } from "./pos.service.js";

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

vendorPosRouter.get("/customer", async (req: Request, res: Response) => {
  const { phone, total } = posCustomerQuery.parse(req.query);
  res.json(ok(await posCustomer(requireVendorId(req), phone, total)));
});

vendorPosRouter.get("/pickups", async (req: Request, res: Response) => {
  const vendorId = requireVendorId(req);
  // Reminders and cancellations also run here, so a shop without frequent cron still sees them.
  await sweepPickups(new Date(), { vendorId });
  res.json(ok(await listPickups(vendorId, typeof req.query.branchId === "string" ? req.query.branchId : undefined)));
});

vendorPosRouter.get("/series", async (req: Request, res: Response) => {
  const { series } = posSeriesQuery.parse(req.query);
  res.json(ok(await posSeries(requireVendorId(req), series)));
});

vendorPosRouter.get("/mismatches", async (req: Request, res: Response) => {
  res.json(ok(await listMismatches(requireVendorId(req), { open: req.query.all !== "1" })));
});

vendorPosRouter.post("/mismatches/:id/resolve", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await resolveMismatch(requireVendorId(req), id, resolveMismatchSchema.parse(req.body ?? {}).note, actorOf(req))));
});

vendorPosRouter.get("/lookup", async (req: Request, res: Response) => {
  const { branchId, code } = posLookupQuery.parse(req.query);
  res.json(ok(await posLookup(requireVendorId(req), branchId, code)));
});

// Writes nothing, but a suspended shop cannot bill, so tradingForWrites refusing it is right.
vendorPosRouter.post("/quote", async (req: Request, res: Response) => {
  res.json(ok(await quoteCounterBill(requireVendorId(req), counterQuoteSchema.parse(req.body))));
});

vendorPosRouter.post("/stock-in", async (req: Request, res: Response) => {
  res.status(201).json(ok(await stockIn(requireVendorId(req), stockInSchema.parse(req.body), actorOf(req))));
});

vendorPosRouter.post("/stock-out", async (req: Request, res: Response) => {
  res.json(ok(await stockOut(requireVendorId(req), stockOutSchema.parse(req.body), actorOf(req))));
});

vendorPosRouter.post("/link-barcode", async (req: Request, res: Response) => {
  res.json(ok(await linkBarcode(requireVendorId(req), linkBarcodeSchema.parse(req.body), actorOf(req))));
});

