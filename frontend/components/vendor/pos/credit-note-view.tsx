import { formatDateTime, formatINR, formatQuantity } from "@/lib/format";
import type { CreditNote } from "@/lib/marketplace-types";

/** A credit note on an 80 mm roll: what came back on which bill, and how the money went back. */
export function CreditNoteView({ credit }: { credit: CreditNote }) {
  const showGst = credit.vendor?.gstScheme === "REGULAR";
  return (
    <article className="mx-auto w-[72mm] font-mono text-[11px] leading-snug">
      <style>{`@page { size: 80mm auto; margin: 4mm; } @media print { .no-print { display: none !important; } }`}</style>
      <header className="text-center">
        <p className="text-sm font-bold">{credit.vendor?.shopName}</p>
        <p>{credit.vendor?.address}</p>
        {credit.vendor?.gstin ? <p>GSTIN {credit.vendor.gstin}</p> : null}
        <p className="mt-1 font-bold">CREDIT NOTE</p>
      </header>
      <p className="mt-1 border-y border-dashed border-ink-500 py-1">
        {credit.number}
        <br />
        {formatDateTime(credit.createdAt)}
        <br />
        Against bill {credit.sale?.number}
        {credit.sale?.customerName || credit.sale?.customerPhone ? (
          <>
            <br />
            {[credit.sale.customerName, credit.sale.customerPhone].filter(Boolean).join(" · ")}
          </>
        ) : null}
      </p>
      <table className="w-full">
        <tbody>
          {credit.items.map((item) => (
            <tr key={item.id}>
              <td className="py-0.5">
                {item.productName} {item.variantLabel && item.variantLabel !== "Default" ? item.variantLabel : ""}
                <br />
                <span className="text-ink-700">{formatQuantity(item.quantity, item.unit)} returned</span>
              </td>
              <td className="py-0.5 text-right">{formatINR(item.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="mt-1 border-t border-dashed border-ink-500 pt-1">
        {showGst ? (
          <>
            <Line label="Taxable value" value={formatINR(credit.taxable)} />
            <Line label="CGST" value={formatINR(credit.cgst)} />
            <Line label="SGST" value={formatINR(credit.sgst)} />
          </>
        ) : null}
        <Line label="REFUND" value={formatINR(credit.refundTotal)} strong />
        <Line label="By" value={credit.refundMode === "EXCHANGE" ? "Credit for a new bill" : credit.refundMode.toLowerCase()} />
        {credit.coinsReversed ? <Line label="Coins taken back" value={String(credit.coinsReversed)} /> : null}
      </dl>
      <p className="mt-1">Reason: {credit.reason}</p>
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
