import { Router, type Request, type Response } from "express";
import { idParam, ok, requireUser, requireVendorId } from "../../shared/http/http.js";
import { paginationQuery } from "../../shared/utils/pagination.js";
import { adminOnly, optionalAuth, vendorOnly } from "../../shared/middleware/auth.js";
import { batchListQuery, batchParams, batchPriceSchema, batchReceiveSchema, batchRecallSchema, batchWriteOffSchema, expiringQuery, listingStockQuery, stockAdjustSchema } from "../branch-stock/branch-stock.schema.js";
import * as stock from "../branch-stock/branch-stock.service.js";
import { requestPoint } from "../geo/geo.js";
import { catalogSearchQuery, listingCreateSchema, listingUpdateSchema, offersQuery, productSuggestSchema, vendorProductSchema, vendorProductUpdateSchema } from "./listings.schema.js";
import * as service from "./listings.service.js";
import { offersForVariant } from "./offers.service.js";
import { tradingForWrites } from "../vendors/vendor-guard.js";
import { suggestProduct } from "./product-suggest.js";
import { suggestLimiter } from "../../shared/middleware/rate-limit.js";

const actorOf = (req: Request) => {
  const auth = requireUser(req);
  return { id: auth.userId, role: auth.role, vendorId: auth.vendorId };
};

/** Public: /offers?variantId= — every shop selling a variant, ranked for the shopper's location. */
export const offersRouter = Router();
offersRouter.get("/", optionalAuth, async (req: Request, res: Response) => {
  const { variantId } = offersQuery.parse(req.query);
  res.json(ok(await offersForVariant(variantId, requestPoint(req))));
});

/** Vendor portal: /vendor/listings (price, cost and stock of the shop's items) */
export const vendorListingsRouter = Router();
vendorListingsRouter.use(vendorOnly);
vendorListingsRouter.use(tradingForWrites);

vendorListingsRouter.get("/", async (req: Request, res: Response) => {
  const { items, meta } = await stock.listListings({ vendorId: requireVendorId(req) }, listingStockQuery.parse(req.query), { includeCost: true });
  res.json(ok(items, meta));
});

vendorListingsRouter.get("/summary", async (req: Request, res: Response) => {
  const branchId = typeof req.query.branchId === "string" ? req.query.branchId : undefined;
  res.json(ok(await stock.stockSummary({ vendorId: requireVendorId(req), branchId })));
});

vendorListingsRouter.get("/expiring", async (req: Request, res: Response) => {
  const { days, branchId } = expiringQuery.parse(req.query);
  res.json(ok(await stock.expiringBatches({ vendorId: requireVendorId(req), branchId }, days)));
});

vendorListingsRouter.get("/catalog", async (req: Request, res: Response) => {
  const { items, meta } = await service.searchCatalog(requireVendorId(req), catalogSearchQuery.parse(req.query));
  res.json(ok(items, meta));
});

vendorListingsRouter.post("/", async (req: Request, res: Response) => {
  res.status(201).json(ok(await service.createListing(requireVendorId(req), listingCreateSchema.parse(req.body), actorOf(req))));
});

vendorListingsRouter.patch("/:id", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await service.updateListing(requireVendorId(req), id, listingUpdateSchema.parse(req.body), actorOf(req))));
});

vendorListingsRouter.delete("/:id", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await service.deleteListing(requireVendorId(req), id, actorOf(req))));
});

vendorListingsRouter.post("/:id/adjust", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await stock.adjustListingStock(requireVendorId(req), id, stockAdjustSchema.parse(req.body), actorOf(req))));
});

vendorListingsRouter.get("/:id/movements", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  const { items, meta } = await stock.listListingMovements({ vendorId: requireVendorId(req) }, id, paginationQuery.parse(req.query));
  res.json(ok(items, meta));
});

vendorListingsRouter.get("/:id/batches", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await stock.listBatches({ vendorId: requireVendorId(req) }, id, batchListQuery.parse(req.query), { includeCost: true })));
});

vendorListingsRouter.post("/:id/batches", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.status(201).json(ok(await stock.receiveBatch(requireVendorId(req), id, batchReceiveSchema.parse(req.body), actorOf(req))));
});

vendorListingsRouter.patch("/:id/batches/:batchId", async (req: Request, res: Response) => {
  const { id, batchId } = batchParams.parse(req.params);
  res.json(ok(await stock.setBatchPrice(requireVendorId(req), id, batchId, batchPriceSchema.parse(req.body), actorOf(req))));
});

vendorListingsRouter.post("/:id/batches/:batchId/write-off", async (req: Request, res: Response) => {
  const { id, batchId } = batchParams.parse(req.params);
  res.json(ok(await stock.writeOffBatch(requireVendorId(req), id, batchId, batchWriteOffSchema.parse(req.body), actorOf(req))));
});

vendorListingsRouter.post("/:id/batches/:batchId/recall", async (req: Request, res: Response) => {
  const { id, batchId } = batchParams.parse(req.params);
  res.json(ok(await stock.recallBatch(requireVendorId(req), id, batchId, batchRecallSchema.parse(req.body), actorOf(req))));
});

vendorListingsRouter.get("/:id/batches/:batchId/orders", async (req: Request, res: Response) => {
  const { id, batchId } = batchParams.parse(req.params);
  res.json(ok(await stock.batchOrders(requireVendorId(req), id, batchId)));
});

vendorListingsRouter.post("/:id/batches/:batchId/hold", async (req: Request, res: Response) => {
  const { id, batchId } = batchParams.parse(req.params);
  res.json(ok(await stock.setBatchHold(requireVendorId(req), id, batchId, true, actorOf(req))));
});

vendorListingsRouter.post("/:id/batches/:batchId/release", async (req: Request, res: Response) => {
  const { id, batchId } = batchParams.parse(req.params);
  res.json(ok(await stock.setBatchHold(requireVendorId(req), id, batchId, false, actorOf(req))));
});

/** Vendor portal: /vendor/products (catalog products the shop created itself) */
export const vendorProductsRouter = Router();
vendorProductsRouter.use(vendorOnly);
vendorProductsRouter.use(tradingForWrites);

vendorProductsRouter.post("/", async (req: Request, res: Response) => {
  res.status(201).json(ok(await service.createVendorProduct(requireVendorId(req), vendorProductSchema.parse(req.body), actorOf(req))));
});

/** Draft listing text from a name (an AI call); nothing is saved. */
vendorProductsRouter.post("/suggest", suggestLimiter, async (req: Request, res: Response) => {
  const { name, ...hints } = productSuggestSchema.parse(req.body);
  res.json(ok(await suggestProduct(name, hints)));
});

vendorProductsRouter.get("/:id", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await service.getVendorProduct(requireVendorId(req), id)));
});

vendorProductsRouter.patch("/:id", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await service.updateVendorProduct(requireVendorId(req), id, vendorProductUpdateSchema.parse(req.body), actorOf(req))));
});

/** Admin: /admin/inventory — read-only view of any vendor's stock (pick vendor, then branch). */
export const adminInventoryRouter = Router();
adminInventoryRouter.use(adminOnly);

adminInventoryRouter.get("/", async (req: Request, res: Response) => {
  const { items, meta } = await stock.listListings({}, listingStockQuery.parse(req.query), { includeCost: false });
  res.json(ok(items, meta));
});

adminInventoryRouter.get("/summary", async (req: Request, res: Response) => {
  const vendorId = typeof req.query.vendorId === "string" ? req.query.vendorId : undefined;
  const branchId = typeof req.query.branchId === "string" ? req.query.branchId : undefined;
  res.json(ok(await stock.stockSummary({ vendorId, branchId })));
});

adminInventoryRouter.get("/listings/:id/movements", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  const { items, meta } = await stock.listListingMovements({}, id, paginationQuery.parse(req.query));
  res.json(ok(items, meta));
});

adminInventoryRouter.get("/expiring", async (req: Request, res: Response) => {
  const { days, branchId } = expiringQuery.parse(req.query);
  const vendorId = typeof req.query.vendorId === "string" ? req.query.vendorId : undefined;
  const rows = await stock.expiringBatches({ vendorId, branchId }, days);
  res.json(ok(rows.map(({ costPrice: _cost, ...row }) => row)));
});

adminInventoryRouter.get("/listings/:id/batches", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await stock.listBatches({}, id, batchListQuery.parse(req.query), { includeCost: false })));
});
