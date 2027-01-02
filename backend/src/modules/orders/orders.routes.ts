import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { idParam, ok, requireUser, requireVendorId } from "../../shared/http/http.js";
import { adminOnly, authenticate, vendorOnly } from "../../shared/middleware/auth.js";
import { orderLimiter } from "../../shared/middleware/rate-limit.js";
import { requireTradingVendor } from "../vendors/vendor-guard.js";
import { requestPoint } from "../geo/geo.js";
import * as adminService from "./orders.admin.service.js";
import {
  adminNoteSchema,
  adminOrderListQuery,
  assignRiderSchema,
  cancelOrderSchema,
  confirmPaymentSchema,
  customerOrderListQuery,
  deliverInsteadSchema,
  handOverSchema,
  idempotencyKeyHeader,
  placeOrderSchema,
  quoteSchema,
  refundOrderSchema,
  returnRequestSchema,
  updateStatusSchema,
  upiPaidSchema,
} from "./orders.schema.js";
import * as service from "./orders.service.js";
import * as payments from "../payments/payments.service.js";
import { confirmOnlinePaymentSchema } from "../payments/payments.schema.js";
import * as pickup from "./pickup.service.js";

export const ordersRouter = Router();
ordersRouter.use(authenticate);

ordersRouter.post("/quote", async (req: Request, res: Response) => {
  res.json(ok(await service.quote(requireUser(req).userId, quoteSchema.parse(req.body), requestPoint(req))));
});

ordersRouter.post("/", orderLimiter, async (req: Request, res: Response) => {
  const idempotencyKey = idempotencyKeyHeader.parse(req.header("idempotency-key"));
  res
    .status(201)
    .json(ok(await service.placeOrder(requireUser(req).userId, placeOrderSchema.parse(req.body), requestPoint(req), idempotencyKey)));
});

ordersRouter.get("/", async (req: Request, res: Response) => {
  const { items, meta } = await service.listOrders(requireUser(req).userId, customerOrderListQuery.parse(req.query));
  res.json(ok(items, meta));
});

ordersRouter.get("/:id", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await service.getOrder(requireUser(req).userId, id)));
});

/** Opens (or reopens) the online payment of an order that waits for it. */
ordersRouter.post("/:id/payment", orderLimiter, async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await payments.startPayment(requireUser(req).userId, id)));
});

/** After the checkout window closes. `onlinePayment.paid` can still be false for a moment; ask again. */
ordersRouter.post("/:id/payment/confirm", orderLimiter, async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  await payments.confirmPayment(requireUser(req).userId, id, confirmOnlinePaymentSchema.parse(req.body));
  res.json(ok(await service.getOrder(requireUser(req).userId, id)));
});

ordersRouter.post("/:id/upi-paid", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  const { reference } = upiPaidSchema.parse(req.body ?? {});
  await pickup.claimUpiPayment(requireUser(req).userId, id, reference);
  res.json(ok(await service.getOrder(requireUser(req).userId, id)));
});

ordersRouter.post("/:id/deliver-instead", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  const { addressId } = deliverInsteadSchema.parse(req.body);
  await pickup.deliverInstead(requireUser(req).userId, id, addressId);
  res.json(ok(await service.getOrder(requireUser(req).userId, id)));
});

ordersRouter.post("/:id/cancel", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  const { reason } = cancelOrderSchema.parse(req.body);
  await service.cancelOrder(requireUser(req).userId, id, reason);
  res.json(ok(await service.getOrder(requireUser(req).userId, id)));
});

ordersRouter.post("/:id/return", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  const { reason } = returnRequestSchema.parse(req.body);
  await service.requestReturn(requireUser(req).userId, id, reason);
  res.json(ok(await service.getOrder(requireUser(req).userId, id)));
});

const statusCountsQuery = z.object({ vendorId: z.string().min(1).optional() });

export const adminOrdersRouter = Router();
adminOrdersRouter.use(adminOnly);

adminOrdersRouter.get("/", async (req: Request, res: Response) => {
  const { items, meta } = await adminService.listOrdersAdmin(adminOrderListQuery.parse(req.query));
  res.json(ok(items, meta));
});

adminOrdersRouter.get("/status-counts", async (req: Request, res: Response) => {
  const { vendorId } = statusCountsQuery.parse(req.query);
  res.json(ok(await adminService.orderStatusCounts({ vendorId })));
});

adminOrdersRouter.get("/:id", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await adminService.getOrderAdmin(id)));
});

adminOrdersRouter.patch("/:id/status", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  const { status, note, refused } = updateStatusSchema.parse(req.body);
  await adminService.updateOrderStatus(id, status, note, { id: requireUser(req).userId, role: "ADMIN" }, {}, refused);
  res.json(ok(await adminService.getOrderAdmin(id)));
});

adminOrdersRouter.post("/:id/refund", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await adminService.refundOnlineOrder(id, refundOrderSchema.parse(req.body), { id: requireUser(req).userId, role: "ADMIN" })));
});

adminOrdersRouter.patch("/:id/assign-rider", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  const { riderId, note } = assignRiderSchema.parse(req.body);
  res.json(ok(await adminService.assignRider(id, riderId, note, { id: requireUser(req).userId, role: "ADMIN" })));
});

adminOrdersRouter.post("/:id/resend-notifications", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await adminService.resendRiderNotifications(id)));
});

adminOrdersRouter.patch("/:id/note", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  const { adminNote } = adminNoteSchema.parse(req.body);
  res.json(ok(await adminService.updateAdminNote(id, adminNote)));
});

/** Vendor portal: /vendor/orders — the same order tools as the admin, limited to the vendor's own orders. */
export const vendorOrdersRouter = Router();
vendorOrdersRouter.use(vendorOnly);

const vendorScope = (req: Request) => ({ vendorId: requireVendorId(req) });
const vendorActor = (req: Request) => ({ id: requireUser(req).userId, role: "VENDOR" as const });

vendorOrdersRouter.get("/", async (req: Request, res: Response) => {
  const { items, meta } = await adminService.listOrdersAdmin(adminOrderListQuery.parse(req.query), vendorScope(req));
  res.json(ok(items, meta));
});

vendorOrdersRouter.get("/status-counts", async (req: Request, res: Response) => {
  res.json(ok(await adminService.orderStatusCounts(vendorScope(req))));
});

vendorOrdersRouter.get("/:id", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await adminService.getOrderAdmin(id, vendorScope(req))));
});

vendorOrdersRouter.patch("/:id/status", requireTradingVendor, async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  const { status, note, refused } = updateStatusSchema.parse(req.body);
  await adminService.updateOrderStatus(id, status, note, vendorActor(req), vendorScope(req), refused);
  res.json(ok(await adminService.getOrderAdmin(id, vendorScope(req))));
});

vendorOrdersRouter.post("/:id/confirm-payment", requireTradingVendor, async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  const { reference } = confirmPaymentSchema.parse(req.body ?? {});
  await pickup.confirmPickupPayment(id, requireVendorId(req), vendorActor(req), reference);
  res.json(ok(await adminService.getOrderAdmin(id, vendorScope(req))));
});

vendorOrdersRouter.post("/:id/hand-over", requireTradingVendor, async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  await pickup.handOverPickup(id, requireVendorId(req), handOverSchema.parse(req.body), vendorActor(req));
  res.json(ok(await adminService.getOrderAdmin(id, vendorScope(req))));
});

vendorOrdersRouter.patch("/:id/assign-rider", requireTradingVendor, async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  const { riderId, note } = assignRiderSchema.parse(req.body);
  res.json(ok(await adminService.assignRider(id, riderId, note, vendorActor(req), vendorScope(req))));
});

vendorOrdersRouter.post("/:id/resend-notifications", async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  res.json(ok(await adminService.resendRiderNotifications(id, vendorScope(req))));
});
