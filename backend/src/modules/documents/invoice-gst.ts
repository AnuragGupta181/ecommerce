import type { GstScheme } from "../../generated/prisma/client.js";

type Line = { hsnCode: string | null; gstRateBps: number | null; taxable: number | null; tax: number | null };
export type InvoiceOrder = { gstScheme: GstScheme | null; vendorGstin: string | null; interState: boolean; items: Line[] };

/**
 * What an online order's document is called and the tax it shows. A tax invoice needs the shop's
 * GSTIN and a saved rate on every line; otherwise it stays a plain invoice rather than claim 0%.
 */
export function invoiceGst(order: InvoiceOrder): { title: string; taxRows: [string, number][]; showGst: boolean; note: string | null } {
  if (order.gstScheme === "COMPOSITION") return { title: "Bill of supply", taxRows: [], showGst: false, note: "Composition taxable person, not eligible to collect tax on supplies." };
  if (order.gstScheme === "UNREGISTERED") return { title: "Bill", taxRows: [], showGst: false, note: null };
  const complete = order.gstScheme === "REGULAR" && order.vendorGstin !== null && order.items.every((item) => item.taxable !== null && item.tax !== null);
  if (!complete) return { title: "Invoice", taxRows: [], showGst: false, note: null };
  const taxable = order.items.reduce((sum, item) => sum + item.taxable!, 0);
  const tax = order.items.reduce((sum, item) => sum + item.tax!, 0);
  // Halved per line, as the GST report does, so the two always agree to the paisa.
  const cgst = order.items.reduce((sum, item) => sum + Math.floor(item.tax! / 2), 0);
  const taxRows: [string, number][] = order.interState ? [["IGST", tax]] : [["CGST", cgst], ["SGST", tax - cgst]];
  return { title: "Tax invoice", taxRows: [["Taxable value (goods)", taxable], ...taxRows], showGst: true, note: null };
}
