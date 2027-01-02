import ExcelJS from "exceljs";
import { z } from "zod";
import { AppError } from "../../shared/errors/app-error.js";
import { prisma } from "../../infra/db/prisma.js";
import { addDays, todayIST } from "../pricing/subscription.js";
import { stockValueByListing } from "../branch-stock/branch-stock.service.js";
import { unitCost } from "../branch-stock/fefo.js";
import { gstSplit } from "../pricing/pricing.js";
import { commissionOn } from "../payouts/settlement.js";
import { loadLedger } from "../subscriptions/ledger.js";
import { fromDbDate, toDbDate } from "../subscriptions/subscription-dates.js";
import { optionalDayRange } from "../../shared/utils/day-range.js";
import { SOLD_STATUSES } from "../orders/order-status.js";
import { returnedFrom } from "../returns/returned-totals.js";
import type { ReportRange } from "./reports.types.js";

export const reportQuery = z.object({
  preset: z.enum(["this_week", "this_month", "last_month", "custom"]).default("this_month"),
  ...optionalDayRange,
});

/** The IST calendar day of an instant, as YYYY-MM-DD. */
const istDay = (date: Date) => new Date(date.getTime() + 330 * 60_000).toISOString().slice(0, 10);

/** Ranges are whole IST days; `to` is inclusive. */
export function resolveRange(query: z.infer<typeof reportQuery>, now = new Date()): ReportRange {
  const today = todayIST(now);
  const istStart = (iso: string) => new Date(Date.parse(`${iso}T00:00:00Z`) - 330 * 60_000);
  const istEnd = (iso: string) => new Date(Date.parse(`${addDays(iso, 1)}T00:00:00Z`) - 330 * 60_000 - 1);
  if (query.preset === "custom") {
    if (!query.from || !query.to || query.from > query.to) throw AppError.badRequest("Pick a valid from and to date");
    return { from: query.from, to: query.to, label: `${istDay(query.from)} to ${istDay(query.to)}` };
  }
  if (query.preset === "this_week") {
    const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
    const start = addDays(today, -weekday);
    return { from: istStart(start), to: istEnd(today), label: `Week of ${start}` };
  }
  const [year, month] = today.split("-").map(Number) as [number, number];
  if (query.preset === "this_month") {
    const start = `${year}-${String(month).padStart(2, "0")}-01`;
    return { from: istStart(start), to: istEnd(today), label: start.slice(0, 7) };
  }
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  const start = `${prevYear}-${String(prevMonth).padStart(2, "0")}-01`;
  const end = addDays(`${year}-${String(month).padStart(2, "0")}-01`, -1);
  return { from: istStart(start), to: istEnd(end), label: start.slice(0, 7) };
}

const rupees = (paise: number | null | undefined) => (paise ?? 0) / 100;
const MONEY = '"₹"#,##0.00';

function sheet(workbook: ExcelJS.Workbook, name: string, columns: { header: string; key: string; width?: number; money?: boolean }[]) {
  const ws = workbook.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = columns.map((column) => ({ header: column.header, key: column.key, width: column.width ?? 16, style: column.money ? { numFmt: MONEY } : {} }));
  ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B3D6B" } };
  return ws;
}

/** Everything a shop sold in the range, with profit where it set cost prices. */
async function vendorData(vendorId: string, range: ReportRange) {
  const vendor = await prisma.vendor.findUnique({ where: { id: vendorId }, select: { shopName: true, commissionBps: true } });
  if (!vendor) throw AppError.notFound("Vendor");
  const delivered = { vendorId, status: { in: SOLD_STATUSES }, deliveredAt: { gte: range.from, lte: range.to } };
  const [orders, counterSales, drops, listings, subscriptions, payouts, statusCounts] = await Promise.all([
    prisma.order.findMany({ where: delivered, orderBy: { deliveredAt: "asc" }, include: { items: true, branch: { select: { name: true } }, returns: { where: { status: "REFUNDED" }, include: { items: true } } } }),
    prisma.counterSale.findMany({ where: { vendorId, createdAt: { gte: range.from, lte: range.to } }, include: { items: true } }),
    prisma.subscriptionDelivery.findMany({
      where: { status: "DELIVERED", deliveredAt: { gte: range.from, lte: range.to }, subscription: { vendorId } },
      include: { subscription: { select: { number: true, plan: { select: { name: true } } } } },
    }),
    prisma.branchVariantStock.findMany({
      where: { branch: { vendorId } },
      include: { branch: { select: { name: true } }, variant: { select: { sku: true, label: true, product: { select: { name: true } } } }, stockMovements: { where: { createdAt: { gte: range.from, lte: range.to } }, select: { type: true, quantity: true, batchDelta: true, batch: { select: { costPrice: true } } } } },
    }),
    prisma.subscription.findMany({ where: { vendorId, startDate: { lte: toDbDate(istDay(range.to)) }, endDate: { gte: toDbDate(istDay(range.from)) } }, include: { plan: { select: { name: true } }, user: { select: { name: true } } } }),
    prisma.payout.findMany({ where: { vendorId, createdAt: { gte: range.from, lte: range.to } } }),
    prisma.order.groupBy({ by: ["status"], where: { vendorId, createdAt: { gte: range.from, lte: range.to } }, _count: true }),
  ]);
  const stockValue = await stockValueByListing(prisma, { branch: { vendorId } });
  return { vendor, orders, counterSales, drops, listings, stockValue, subscriptions, payouts, statusCounts };
}

export async function vendorWorkbook(vendorId: string, range: ReportRange) {
  const data = await vendorData(vendorId, range);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "GroLo";

  // Sales lines (online + counter) with profit.
  // costTotal is exact per sale (summed over the batches the units left); `cost` is per unit, for display.
  const salesRows: { date: Date; channel: string; ref: string; product: string; qty: number; price: number; cost: number | null; costTotal: number | null; total: number }[] = [];
  for (const order of data.orders) for (const item of order.items) salesRows.push({ date: order.deliveredAt!, channel: "Online", ref: order.orderNumber, product: `${item.productName} ${item.variantLabel !== "Default" ? item.variantLabel : ""}`.trim(), qty: item.quantity, price: item.price, cost: unitCost(item.costTotal, item.quantity), costTotal: item.costTotal, total: item.lineTotal });
  for (const sale of data.counterSales) for (const item of sale.items) salesRows.push({ date: sale.createdAt, channel: "Counter", ref: sale.number, product: `${item.productName} ${item.variantLabel !== "Default" ? item.variantLabel : ""}`.trim(), qty: item.quantity, price: item.price, cost: unitCost(item.costTotal, item.quantity), costTotal: item.costTotal, total: item.lineTotal });
  for (const drop of data.drops) salesRows.push({ date: drop.deliveredAt!, channel: "Subscription", ref: drop.subscription.number, product: drop.subscription.plan.name, qty: drop.quantity, price: drop.quantity ? Math.round(drop.goodsAmount / drop.quantity) : drop.goodsAmount, cost: unitCost(drop.costTotal, drop.quantity), costTotal: drop.costTotal, total: drop.goodsAmount });
  // Returned goods do not go back on sale, so the refund is lost in full: no cost comes back.
  for (const order of data.orders) for (const back of order.returns) for (const line of back.items) {
    const item = order.items.find((entry) => entry.id === line.orderItemId);
    if (item) salesRows.push({ date: back.closedAt ?? order.deliveredAt!, channel: "Online return", ref: order.orderNumber, product: `${item.productName} ${item.variantLabel !== "Default" ? item.variantLabel : ""}`.trim(), qty: -line.quantity, price: item.price, cost: 0, costTotal: 0, total: -line.amount });
  }
  const profitOf = (row: (typeof salesRows)[number]) => (row.costTotal === null ? null : row.total - row.costTotal);

  const revenue = salesRows.reduce((sum, row) => sum + row.total, 0);
  const profit = salesRows.reduce((sum, row) => sum + (profitOf(row) ?? 0), 0);
  // Batches without a cost are valued at the listing price, as stock value is.
  const writeOffs = data.listings.flatMap((listing) =>
    listing.stockMovements.filter((move) => move.type === "WRITE_OFF").map((move) => ({ units: -(move.batchDelta ?? 0), unitCost: move.batch?.costPrice ?? listing.price })),
  );
  const writeOffLoss = writeOffs.reduce((sum, row) => sum + row.units * row.unitCost, 0);
  const costMissing = salesRows.filter((row) => row.cost === null).length;
  const refunds = data.orders.flatMap((order) => order.returns);
  const returnedGoods = refunds.reduce((sum, row) => sum + row.goodsAmount, 0);
  const onlineGoods = data.orders.reduce((sum, order) => sum + order.itemsTotal, 0) - returnedGoods;
  const commission = data.orders.reduce((sum, order) => sum + order.commissionAmount, 0) - refunds.reduce((sum, row) => sum + row.commissionBack, 0) + commissionOn(data.drops.reduce((sum, drop) => sum + drop.goodsAmount, 0), data.vendor.commissionBps);
  const deliveryFees = data.orders.reduce((sum, order) => sum + order.deliveryFee, 0) + data.drops.reduce((sum, drop) => sum + drop.deliveryFee, 0);

  const summary = sheet(workbook, "Summary", [{ header: "Metric", key: "metric", width: 36 }, { header: "Value", key: "value", width: 20 }]);
  const summaryRows: [string, number | string, boolean?][] = [
    ["Shop", data.vendor.shopName],
    ["Period", range.label],
    ["Online orders delivered", data.orders.length],
    ["Counter bills", data.counterSales.length],
    ["Subscription drops delivered", data.drops.length],
    ["Sales (goods)", rupees(revenue), true],
    ["Online goods", rupees(onlineGoods), true],
    ["Online goods returned (already taken off)", rupees(returnedGoods), true],
    ["Delivery fees earned", rupees(deliveryFees), true],
    ["Platform commission", rupees(commission), true],
    ["Gross profit (where cost is known)", rupees(profit), true],
    ["Sale lines without a cost price", costMissing],
    ["Stock written off, at cost", rupees(writeOffLoss), true],
    ["Units written off", writeOffs.reduce((sum, row) => sum + row.units, 0)],
    ["Average online order", rupees(data.orders.length ? Math.round(data.orders.reduce((sum, order) => sum + order.payable, 0) / data.orders.length) : 0), true],
    ...data.statusCounts.map((group): [string, number] => [`Orders placed: ${group.status.toLowerCase()}`, group._count]),
  ];
  for (const [metric, value, money] of summaryRows) {
    const row = summary.addRow({ metric, value });
    if (money) row.getCell(2).numFmt = MONEY;
  }

  const sales = sheet(workbook, "Sales", [
    { header: "Date", key: "date", width: 20 },
    { header: "Channel", key: "channel", width: 14 },
    { header: "Reference", key: "ref", width: 22 },
    { header: "Product", key: "product", width: 40 },
    { header: "Qty", key: "qty", width: 8 },
    { header: "Price", key: "price", money: true },
    { header: "Cost", key: "cost", money: true },
    { header: "Line total", key: "total", money: true },
    { header: "Profit", key: "profit", money: true },
  ]);
  for (const row of salesRows) sales.addRow({ ...row, price: rupees(row.price), cost: row.cost === null ? "cost missing" : rupees(row.cost), total: rupees(row.total), profit: profitOf(row) === null ? "" : rupees(profitOf(row)) });

  const best = new Map<string, { product: string; qty: number; revenue: number; profit: number }>();
  for (const row of salesRows) {
    const entry = best.get(row.product) ?? { product: row.product, qty: 0, revenue: 0, profit: 0 };
    entry.qty += row.qty;
    entry.revenue += row.total;
    entry.profit += profitOf(row) ?? 0;
    best.set(row.product, entry);
  }
  const bestSheet = sheet(workbook, "Best sellers", [{ header: "Product", key: "product", width: 40 }, { header: "Units", key: "qty", width: 10 }, { header: "Revenue", key: "revenue", money: true }, { header: "Profit", key: "profit", money: true }]);
  for (const row of [...best.values()].sort((a, b) => b.revenue - a.revenue)) bestSheet.addRow({ ...row, revenue: rupees(row.revenue), profit: rupees(row.profit) });

  const inventory = sheet(workbook, "Inventory", [
    { header: "Branch", key: "branch", width: 18 },
    { header: "SKU", key: "sku", width: 16 },
    { header: "Product", key: "product", width: 40 },
    { header: "Price", key: "price", money: true },
    { header: "Cost", key: "cost", money: true },
    { header: "Stock", key: "stock", width: 10 },
    { header: "Low at", key: "low", width: 10 },
    { header: "Status", key: "status", width: 10 },
    { header: "Stock value", key: "value", money: true },
    { header: "In (period)", key: "in", width: 12 },
    { header: "Out (period)", key: "out", width: 12 },
  ]);
  for (const listing of data.listings) {
    // Units that physically came in or left: a batch's change where recorded (HOLD, RELEASE, EXPIRE
    // and RECALL move none), the sellable change on movements from before batches.
    const moved = listing.stockMovements.reduce((acc, move) => {
      const units = move.batchDelta ?? move.quantity;
      return units > 0 ? { ...acc, in: acc.in + units } : { ...acc, out: acc.out - units };
    }, { in: 0, out: 0 });
    inventory.addRow({
      branch: listing.branch.name,
      sku: listing.variant.sku,
      product: `${listing.variant.product.name} ${listing.variant.label !== "Default" ? listing.variant.label : ""}`.trim(),
      price: rupees(listing.price),
      cost: listing.costPrice === null ? "cost missing" : rupees(listing.costPrice),
      stock: listing.stock,
      low: listing.lowStockThreshold,
      status: listing.stock === 0 ? "out" : listing.stock <= listing.lowStockThreshold ? "low" : "ok",
      value: rupees(data.stockValue.get(listing.id) ?? 0),
      ...moved,
    });
  }

  const subs = sheet(workbook, "Subscriptions", [
    { header: "Number", key: "number", width: 22 },
    { header: "Customer", key: "customer", width: 22 },
    { header: "Plan", key: "plan", width: 28 },
    { header: "Period", key: "period", width: 10 },
    { header: "From", key: "from", width: 12 },
    { header: "To", key: "to", width: 12 },
    { header: "Status", key: "status", width: 12 },
    { header: "Charged", key: "charged", money: true },
    { header: "Paid", key: "paid", money: true },
    { header: "Balance", key: "balance", money: true },
  ]);
  for (const subscription of data.subscriptions) {
    const ledger = await loadLedger(prisma, subscription.id);
    subs.addRow({
      number: subscription.number,
      customer: subscription.user.name,
      plan: subscription.plan.name,
      period: subscription.period.toLowerCase(),
      from: fromDbDate(subscription.startDate),
      to: fromDbDate(subscription.endDate),
      status: subscription.status.toLowerCase(),
      charged: rupees(ledger.charged),
      paid: rupees(ledger.paid),
      balance: rupees(ledger.balance),
    });
  }

  const payouts = sheet(workbook, "Settlements", [
    { header: "Number", key: "number", width: 22 },
    { header: "Created", key: "created", width: 20 },
    { header: "Status", key: "status", width: 10 },
    { header: "Gross", key: "gross", money: true },
    { header: "Commission", key: "commission", money: true },
    { header: "Net (+ platform pays you)", key: "net", money: true, width: 26 },
    { header: "Reference", key: "reference", width: 20 },
  ]);
  for (const payout of data.payouts) payouts.addRow({ number: payout.number, created: payout.createdAt, status: payout.status.toLowerCase(), gross: rupees(payout.grossAmount), commission: rupees(payout.commissionAmount), net: rupees(payout.netAmount), reference: payout.reference ?? "" });

  return { filename: `${data.vendor.shopName.replace(/[^a-z0-9]+/gi, "-")}-${range.label}.xlsx`, buffer: Buffer.from(await workbook.xlsx.writeBuffer()) };
}

/** Admin: every vendor side by side for the range. */
export async function platformWorkbook(range: ReportRange) {
  const vendors = await prisma.vendor.findMany({ orderBy: { shopName: "asc" }, select: { id: true, shopName: true, status: true, commissionBps: true } });
  const workbook = new ExcelJS.Workbook();
  const ws = sheet(workbook, "Vendors", [
    { header: "Shop", key: "shop", width: 28 },
    { header: "Status", key: "status", width: 12 },
    { header: "Commission %", key: "rate", width: 14 },
    { header: "Orders delivered", key: "orders", width: 16 },
    { header: "Online sales", key: "sales", money: true },
    { header: "Commission earned", key: "commission", money: true },
    { header: "Counter sales", key: "counter", money: true },
    { header: "Subscription drops", key: "drops", width: 18 },
    { header: "Active subscribers", key: "subscribers", width: 18 },
    { header: "Open tickets", key: "tickets", width: 14 },
    { header: "Low-stock items", key: "low", width: 16 },
    { header: "Cancelled orders", key: "cancelled", width: 16 },
  ]);
  let platformCommission = 0;
  for (const vendor of vendors) {
    const window = { gte: range.from, lte: range.to };
    const sold = { vendorId: vendor.id, status: { in: SOLD_STATUSES }, deliveredAt: window };
    const [delivered, counter, drops, subscribers, tickets, low, cancelled, returned] = await Promise.all([
      prisma.order.aggregate({ where: sold, _count: true, _sum: { itemsTotal: true, commissionAmount: true } }),
      prisma.counterSale.aggregate({ where: { vendorId: vendor.id, createdAt: window }, _sum: { total: true } }),
      prisma.subscriptionDelivery.count({ where: { status: "DELIVERED", deliveredAt: window, subscription: { vendorId: vendor.id } } }),
      prisma.subscription.count({ where: { vendorId: vendor.id, status: "ACTIVE" } }),
      prisma.ticket.count({ where: { vendorId: vendor.id, status: { in: ["OPEN", "IN_PROGRESS"] } } }),
      prisma.branchVariantStock.count({ where: { branch: { vendorId: vendor.id }, isAvailable: true, stock: { lte: prisma.branchVariantStock.fields.lowStockThreshold } } }),
      prisma.order.count({ where: { vendorId: vendor.id, status: "CANCELLED", cancelledAt: window } }),
      returnedFrom(sold),
    ]);
    const commission = (delivered._sum.commissionAmount ?? 0) - returned.commission;
    platformCommission += commission;
    ws.addRow({
      shop: vendor.shopName,
      status: vendor.status.toLowerCase(),
      rate: vendor.commissionBps / 100,
      orders: delivered._count,
      sales: rupees((delivered._sum.itemsTotal ?? 0) - returned.goods),
      commission: rupees(commission),
      counter: rupees(counter._sum.total),
      drops,
      subscribers,
      tickets,
      low,
      cancelled,
    });
  }
  const totals = sheet(workbook, "Platform", [{ header: "Metric", key: "metric", width: 32 }, { header: "Value", key: "value", width: 20 }]);
  totals.addRow({ metric: "Period", value: range.label });
  totals.addRow({ metric: "Vendors", value: vendors.length });
  totals.addRow({ metric: "Commission earned (online)", value: rupees(platformCommission) }).getCell(2).numFmt = MONEY;
  return { filename: `grolo-platform-${range.label}.xlsx`, buffer: Buffer.from(await workbook.xlsx.writeBuffer()) };
}

export const gstReportQuery = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/, "Use YYYY-MM") });

/** IST bounds of a calendar month. */
function monthRange(month: string) {
  const [year, mon] = month.split("-").map(Number) as [number, number];
  const next = mon === 12 ? `${year + 1}-01` : `${year}-${String(mon + 1).padStart(2, "0")}`;
  return { from: new Date(Date.parse(`${month}-01T00:00:00Z`) - 330 * 60_000), to: new Date(Date.parse(`${next}-01T00:00:00Z`) - 330 * 60_000 - 1) };
}

/**
 * A month's GST working for the shop's accountant: HSN-wise summary of counter sales less credit
 * notes, the bill and credit-note registers, and online sales split at each product's GST rate.
 */
export async function gstWorkbook(vendorId: string, month: string) {
  const vendor = await prisma.vendor.findUnique({ where: { id: vendorId }, select: { shopName: true, gstin: true, gstScheme: true } });
  if (!vendor) throw AppError.notFound("Vendor");
  const range = monthRange(month);
  const [bills, credits, orders, onlineReturns] = await Promise.all([
    prisma.counterSale.findMany({ where: { vendorId, createdAt: { gte: range.from, lte: range.to } }, orderBy: { createdAt: "asc" }, include: { items: true } }),
    prisma.counterReturn.findMany({ where: { vendorId, createdAt: { gte: range.from, lte: range.to } }, orderBy: { createdAt: "asc" }, include: { items: true } }),
    prisma.order.findMany({
      // A returned order stays in the month it was sold; its return is taken off in the month it came back.
      where: { vendorId, deliveredAt: { gte: range.from, lte: range.to }, OR: [{ status: { in: SOLD_STATUSES } }, { status: "RETURNED", returns: { some: { status: "REFUNDED" } } }] },
      orderBy: { deliveredAt: "asc" },
      select: { orderNumber: true, invoiceNumber: true, deliveredAt: true, gstScheme: true, interState: true, items: { select: { lineTotal: true, quantity: true, hsnCode: true, gstRateBps: true, taxable: true, tax: true, product: { select: { hsnCode: true, gstRateBps: true } } } } },
    }),
    prisma.orderReturn.findMany({
      where: { vendorId, status: "REFUNDED", closedAt: { gte: range.from, lte: range.to } },
      orderBy: { closedAt: "asc" },
      include: { items: true, order: { select: { orderNumber: true, invoiceNumber: true, interState: true } } },
    }),
  ]);
  const saleItems = new Map(bills.flatMap((bill) => bill.items).map((item) => [item.id, item]));
  // Credit notes may return items from bills of an earlier month.
  const missing = credits.flatMap((credit) => credit.items.map((item) => item.saleItemId)).filter((id) => !saleItems.has(id));
  for (const item of await prisma.counterSaleItem.findMany({ where: { id: { in: missing } } })) saleItems.set(item.id, item);

  type Row = { hsn: string; rate: number; quantity: number; taxable: number; cgst: number; sgst: number; total: number };
  const hsn = new Map<string, Row>();
  const add = (hsnCode: string | null, rate: number, quantity: number, taxable: number, tax: number, total: number, sign: 1 | -1) => {
    const key = `${hsnCode ?? "-"}|${rate}`;
    const row = hsn.get(key) ?? { hsn: hsnCode ?? "-", rate, quantity: 0, taxable: 0, cgst: 0, sgst: 0, total: 0 };
    const cgst = Math.floor(tax / 2);
    row.quantity += sign * quantity;
    row.taxable += sign * taxable;
    row.cgst += sign * cgst;
    row.sgst += sign * (tax - cgst);
    row.total += sign * total;
    hsn.set(key, row);
  };
  for (const bill of bills) for (const item of bill.items) add(item.hsnCode, item.gstRateBps, item.quantity, item.taxable, item.tax, item.lineTotal, 1);
  for (const credit of credits) for (const item of credit.items) {
    const sold = saleItems.get(item.saleItemId);
    add(sold?.hsnCode ?? null, sold?.gstRateBps ?? 0, item.quantity, item.taxable, item.tax, item.amount, -1);
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "GroLo";
  const summary = sheet(workbook, "HSN summary", [
    { header: "HSN", key: "hsn", width: 12 },
    { header: "GST %", key: "rate", width: 8 },
    { header: "Quantity", key: "quantity", width: 12 },
    { header: "Taxable value", key: "taxable", money: true },
    { header: "CGST", key: "cgst", money: true },
    { header: "SGST", key: "sgst", money: true },
    { header: "Total", key: "total", money: true },
  ]);
  summary.insertRow(1, [`${vendor.shopName}${vendor.gstin ? ` · GSTIN ${vendor.gstin}` : ""} · ${month} · counter sales less credit notes${vendor.gstScheme === "REGULAR" ? "" : " · not a regular GST shop: tax columns are 0"}`]);
  for (const row of [...hsn.values()].sort((a, b) => a.hsn.localeCompare(b.hsn) || a.rate - b.rate)) {
    summary.addRow({ ...row, rate: row.rate / 100, taxable: rupees(row.taxable), cgst: rupees(row.cgst), sgst: rupees(row.sgst), total: rupees(row.total) });
  }

  const register = sheet(workbook, "Counter bills", [
    { header: "Bill", key: "number", width: 26 },
    { header: "Date", key: "date", width: 12 },
    { header: "Customer", key: "customer", width: 22 },
    { header: "Taxable value", key: "taxable", money: true },
    { header: "CGST", key: "cgst", money: true },
    { header: "SGST", key: "sgst", money: true },
    { header: "Round off", key: "roundOff", money: true },
    { header: "Total", key: "total", money: true },
    { header: "Offline", key: "offline", width: 8 },
  ]);
  for (const bill of bills) {
    register.addRow({ number: bill.number, date: istDay(bill.createdAt), customer: [bill.customerName, bill.customerPhone].filter(Boolean).join(" · "), taxable: rupees(bill.taxable), cgst: rupees(bill.cgst), sgst: rupees(bill.sgst), roundOff: rupees(bill.roundOff), total: rupees(bill.total), offline: bill.offline ? "yes" : "" });
  }

  const notes = sheet(workbook, "Credit notes", [
    { header: "Credit note", key: "number", width: 26 },
    { header: "Date", key: "date", width: 12 },
    { header: "Reason", key: "reason", width: 30 },
    { header: "Refund", key: "mode", width: 10 },
    { header: "Taxable value", key: "taxable", money: true },
    { header: "CGST", key: "cgst", money: true },
    { header: "SGST", key: "sgst", money: true },
    { header: "Total", key: "total", money: true },
  ]);
  for (const credit of credits) notes.addRow({ number: credit.number, date: istDay(credit.createdAt), reason: credit.reason, mode: credit.refundMode.toLowerCase(), taxable: rupees(credit.taxable), cgst: rupees(credit.cgst), sgst: rupees(credit.sgst), total: rupees(credit.refundTotal) });

  const online = sheet(workbook, "Online orders", [
    { header: "Invoice", key: "invoice", width: 22 },
    { header: "Order", key: "order", width: 18 },
    { header: "Delivered", key: "date", width: 12 },
    { header: "Taxable value", key: "taxable", money: true },
    { header: "CGST", key: "cgst", money: true },
    { header: "SGST", key: "sgst", money: true },
    { header: "IGST", key: "igst", money: true },
    { header: "Goods total", key: "total", money: true },
    { header: "Check", key: "check", width: 34 },
  ]);
  online.insertRow(1, ["Online orders use the GST saved when each order was placed. Rows with a note in Check had none saved, so they use the product's rate today."]);
  for (const order of orders) {
    const regular = (order.gstScheme ?? vendor.gstScheme) === "REGULAR";
    const parts = order.items.map((item) => (item.taxable !== null && item.tax !== null ? { taxable: item.taxable, tax: item.tax } : regular ? gstSplit(item.lineTotal, item.product.gstRateBps) : { taxable: item.lineTotal, tax: 0 }));
    const tax = parts.reduce((sum, part) => sum + part.tax, 0);
    const cgst = order.interState ? 0 : parts.reduce((sum, part) => sum + Math.floor(part.tax / 2), 0);
    online.addRow({
      invoice: order.invoiceNumber ?? "",
      order: order.orderNumber,
      date: order.deliveredAt ? istDay(order.deliveredAt) : "",
      taxable: rupees(parts.reduce((sum, part) => sum + part.taxable, 0)),
      cgst: rupees(cgst),
      sgst: rupees(order.interState ? 0 : tax - cgst),
      igst: rupees(order.interState ? tax : 0),
      total: rupees(order.items.reduce((sum, item) => sum + item.lineTotal, 0)),
      check: regular && order.items.some((item) => item.taxable === null) ? "GST rate was not set at order time" : "",
    });
  }
  const back = sheet(workbook, "Online returns", [
    { header: "Invoice", key: "invoice", width: 22 },
    { header: "Order", key: "order", width: 18 },
    { header: "Returned", key: "date", width: 12 },
    { header: "Taxable value", key: "taxable", money: true },
    { header: "CGST", key: "cgst", money: true },
    { header: "SGST", key: "sgst", money: true },
    { header: "IGST", key: "igst", money: true },
    { header: "Goods total", key: "total", money: true },
  ]);
  back.insertRow(1, ["Goods of online orders refunded at the counter this month. Take these off the Online orders sheet. Returns of orders without saved GST show no tax."]);
  for (const row of onlineReturns) {
    const tax = row.items.reduce((sum, item) => sum + item.tax, 0);
    const cgst = row.order.interState ? 0 : Math.floor(tax / 2);
    back.addRow({
      invoice: row.order.invoiceNumber ?? "",
      order: row.order.orderNumber,
      date: row.closedAt ? istDay(row.closedAt) : "",
      taxable: rupees(row.items.reduce((sum, item) => sum + item.taxable, 0)),
      cgst: rupees(cgst),
      sgst: rupees(row.order.interState ? 0 : tax - cgst),
      igst: rupees(row.order.interState ? tax : 0),
      total: rupees(row.goodsAmount),
    });
  }
  return { filename: `${vendor.shopName.replace(/[^a-z0-9]+/gi, "-")}-GST-${month}.xlsx`, buffer: Buffer.from(await workbook.xlsx.writeBuffer()) };
}
