import { COLUMNS, rs, type PaperWidth, type ReceiptLine } from "./escpos";
import type { CounterBill } from "./marketplace-types";

const title = { REGULAR: "TAX INVOICE", COMPOSITION: "BILL OF SUPPLY", UNREGISTERED: "BILL" } as const;
const qty = (quantity: number, unit: "PIECE" | "WEIGHT") => (unit === "WEIGHT" ? `${(quantity / 1000).toFixed(3)} kg` : String(quantity));
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** The same bill as the 80 mm page (ReceiptView), as printer lines. */
export function billLines(bill: CounterBill, width: PaperWidth): ReceiptLine[] {
  const rule = "-".repeat(COLUMNS[width]);
  const lines: ReceiptLine[] = [
    { left: bill.vendor.shopName, center: true, bold: true, big: true },
    { left: bill.branch ? [bill.branch.address, bill.branch.city, bill.branch.pincode].filter(Boolean).join(", ") : bill.vendor.address, center: true },
    { left: `Ph ${bill.vendor.phone}`, center: true },
    ...(bill.vendor.gstin ? [{ left: `GSTIN ${bill.vendor.gstin}`, center: true }] : []),
    { left: title[bill.gstScheme], center: true, bold: true },
    { left: rule },
    { left: bill.number },
    { left: when(bill.createdAt) },
    ...(bill.customerName || bill.customerPhone ? [{ left: [bill.customerName, bill.customerPhone].filter(Boolean).join(" ") }] : []),
    { left: rule },
  ];
  for (const item of bill.items) {
    const name = `${item.productName}${item.variantLabel && item.variantLabel !== "Default" ? ` ${item.variantLabel}` : ""}`;
    lines.push({ left: name, right: item.lineTotal === 0 ? "FREE" : rs(item.lineTotal) });
    const tiers = item.kind === "EXTRA" ? [] : item.tiers.length ? item.tiers : [{ quantity: item.quantity, price: item.price }];
    for (const tier of tiers) lines.push({ left: `  ${qty(tier.quantity, item.unit)} x ${rs(tier.price)}${item.unit === "WEIGHT" ? "/kg" : ""}` });
    if (item.discount) lines.push({ left: `  less ${rs(item.discount)}` });
  }
  const discount = bill.lineDiscount + bill.billDiscount;
  lines.push({ left: rule }, { left: "Items", right: rs(bill.itemsGross) });
  if (discount) lines.push({ left: "Discount", right: `-${rs(discount)}` });
  if (bill.extrasTotal) lines.push({ left: "Extras", right: rs(bill.extrasTotal) });
  if (bill.gstScheme === "REGULAR") lines.push({ left: "CGST", right: rs(bill.cgst) }, { left: "SGST", right: rs(bill.sgst) });
  if (bill.roundOff) lines.push({ left: "Round off", right: `${bill.roundOff > 0 ? "" : "-"}${rs(Math.abs(bill.roundOff))}` });
  lines.push({ left: "TOTAL", right: rs(bill.total), bold: true, big: true });
  for (const part of bill.payments) lines.push({ left: part.mode === "UPI" ? "UPI" : part.mode === "CASH" ? "Cash" : part.mode === "COINS" ? "Coins" : "Other", right: rs(part.amount) });
  if (bill.changeDue) lines.push({ left: "Change", right: rs(bill.changeDue) });
  if (bill.coinsEarned) lines.push({ left: `+${bill.coinsEarned} Haat coins`, center: true });
  lines.push({ left: "Thank you! Visit again.", center: true });
  return lines;
}
