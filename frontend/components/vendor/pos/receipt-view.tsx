import { formatDateTime, formatINR, formatQuantity } from "@/lib/format";
import type { CounterBill } from "@/lib/marketplace-types";

const title = { REGULAR: "TAX INVOICE", COMPOSITION: "BILL OF SUPPLY", UNREGISTERED: "BILL" } as const;

/** One bill laid out for an 80 mm roll; prints the same on A4 with wide margins. */
export function ReceiptView({ bill }: { bill: CounterBill }) {
  const showGst = bill.gstScheme === "REGULAR";
  const taxRows = showGst
    ? [...bill.items.reduce((rates, item) => rates.set(item.gstRateBps, { taxable: (rates.get(item.gstRateBps)?.taxable ?? 0) + item.taxable, tax: (rates.get(item.gstRateBps)?.tax ?? 0) + item.tax }), new Map<number, { taxable: number; tax: number }>())]
    : [];
  const discount = bill.lineDiscount + bill.billDiscount;
  return (
    <article className="receipt mx-auto w-[72mm] font-mono text-[11px] leading-snug">
      <style>{`@page { size: 80mm auto; margin: 4mm; } @media print { .no-print { display: none !important; } body { background: #fff; } }`}</style>
      <header className="text-center">
        <p className="text-sm font-bold">{bill.vendor.shopName}</p>
        {bill.branch ? <p>{[bill.branch.address, bill.branch.city, bill.branch.pincode].filter(Boolean).join(", ")}</p> : <p>{bill.vendor.address}</p>}
        <p>Ph {bill.vendor.phone}</p>
        {bill.vendor.gstin ? <p>GSTIN {bill.vendor.gstin}</p> : null}
        <p className="mt-1 font-bold">{title[bill.gstScheme]}</p>
      </header>
      <p className="mt-1 border-y border-dashed border-ink-500 py-1">
        {bill.number}
        <br />
        {formatDateTime(bill.createdAt)}
        {bill.customerName || bill.customerPhone ? (
          <>
            <br />
            {[bill.customerName, bill.customerPhone].filter(Boolean).join(" · ")}
          </>
        ) : null}
      </p>
      <table className="w-full">
        <tbody>
          {bill.items.map((item) => (
            <tr key={item.id} className="align-top">
              <td className="py-0.5">
                {item.productName}
                {item.variantLabel && item.variantLabel !== "Default" ? ` ${item.variantLabel}` : ""}
                <br />
                <span className="text-ink-700">
                  {item.kind === "EXTRA"
                    ? `${item.quantity} × ${item.price === 0 ? "FREE" : formatINR(item.price)}`
                    : (item.tiers.length ? item.tiers : [{ quantity: item.quantity, price: item.price }]).map((tier) => `${formatQuantity(tier.quantity, item.unit)} × ${formatINR(tier.price)}${item.unit === "WEIGHT" ? "/kg" : ""}`).join(" + ")}
                  {showGst && item.hsnCode ? ` · HSN ${item.hsnCode}` : ""}
                  {item.discount ? ` · less ${formatINR(item.discount)}` : ""}
                </span>
              </td>
              <td className="py-0.5 text-right whitespace-nowrap">{item.lineTotal === 0 ? "FREE" : formatINR(item.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="mt-1 border-t border-dashed border-ink-500 pt-1">
        <Line label="Items" value={formatINR(bill.itemsGross)} />
        {discount ? <Line label="Discount" value={`-${formatINR(discount)}`} /> : null}
        {bill.extrasTotal ? <Line label="Extras" value={formatINR(bill.extrasTotal)} /> : null}
        {bill.roundOff ? <Line label="Round off" value={`${bill.roundOff > 0 ? "" : "-"}${formatINR(Math.abs(bill.roundOff))}`} /> : null}
        <Line label="TOTAL" value={formatINR(bill.total)} strong />
        {bill.payments.map((part) => (
          <Line key={part.id} label={part.mode === "UPI" ? "UPI" : part.mode === "CASH" ? "Cash" : part.mode === "COINS" ? "Coins" : "Other"} value={formatINR(part.amount)} />
        ))}
        {bill.cashTendered != null ? <Line label="Cash given" value={formatINR(bill.cashTendered)} /> : null}
        {bill.changeDue ? <Line label="Change" value={formatINR(bill.changeDue)} /> : null}
      </dl>
      {showGst ? (
        <table className="mt-1 w-full border-t border-dashed border-ink-500 pt-1">
          <thead>
            <tr>
              <th className="text-left font-normal">GST</th>
              <th className="text-right font-normal">Taxable</th>
              <th className="text-right font-normal">CGST</th>
              <th className="text-right font-normal">SGST</th>
            </tr>
          </thead>
          <tbody>
            {taxRows.map(([rate, row]) => (
              <tr key={rate}>
                <td>{rate / 100}%</td>
                <td className="text-right">{formatINR(row.taxable)}</td>
                <td className="text-right">{formatINR(Math.floor(row.tax / 2))}</td>
                <td className="text-right">{formatINR(row.tax - Math.floor(row.tax / 2))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {bill.itemsMrp > bill.itemsGross - discount ? <p className="mt-1 text-center font-bold">You saved {formatINR(bill.itemsMrp - (bill.itemsGross - discount))} on MRP</p> : null}
      {bill.coinsEarned ? <p className="mt-1 text-center">+{bill.coinsEarned} Haat coins {bill.customerPhone ? `for ${bill.customerPhone}` : ""}</p> : null}
      <p className="mt-2 text-center">Thank you! Visit again.</p>
    </article>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between ${strong ? "text-sm font-bold" : ""}`}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
