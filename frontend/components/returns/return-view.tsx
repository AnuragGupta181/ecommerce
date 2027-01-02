import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { formatDateTime, formatINR } from "@/lib/format";
import { REFUND_MODE_LABEL, RETURN_REASON_LABEL, RETURN_WISH_LABEL, returnStatusView, type ReturnDetail } from "@/lib/returns";
import { ReturnDecision, type ReturnActionSet } from "./return-decision";

/** One return, as the shop's counter and the admin see it. */
export function ReturnView({ row, portal, actions }: { row: ReturnDetail; portal: "admin" | "vendor"; actions: ReturnActionSet }) {
  const status = returnStatusView[row.status];
  const details: [string, string][] = [
    ["Reason", RETURN_REASON_LABEL[row.reason]],
    ["The customer wants", RETURN_WISH_LABEL[row.wish]],
    ["Asked", `${formatDateTime(row.createdAt)}${row.atCounter ? " at the counter" : ""}`],
    ...(row.status === "OPEN" ? [["Must come by", formatDateTime(row.expiresAt)] as [string, string]] : []),
    ...(row.closedAt ? [["Closed", `${formatDateTime(row.closedAt)}${row.closedByRole === "ADMIN" ? " by GroLo" : ""}`] as [string, string]] : []),
    ...(row.rejectReason ? [["Refused because", row.rejectReason] as [string, string]] : []),
    ...(row.status === "REFUNDED" ? [["Money given back", `${formatINR(row.refundAmount)}${row.refundMode ? ` · ${REFUND_MODE_LABEL[row.refundMode]}` : ""}${row.refundReference ? ` · ref ${row.refundReference}` : ""}`] as [string, string]] : []),
    ...(row.membershipBack > 0 ? [["Back to the membership", formatINR(row.membershipBack)] as [string, string]] : []),
    ...(row.coinsBack > 0 ? [["Coins back", String(row.coinsBack)] as [string, string]] : []),
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-[22px] font-bold">Return {row.code}</h1>
        <Badge tone={status.tone}>{status.label}</Badge>
        <Link href={portal === "admin" ? `/orders/${row.order.id}` : `/vendor/orders/${row.order.id}`} className="font-semibold text-brand-700 hover:underline">
          Order {row.order.orderNumber}
        </Link>
        {portal === "admin" && row.vendor ? <span className="text-ink-500">{row.vendor.shopName}</span> : null}
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="flex flex-col gap-6 xl:col-span-2">
          <ReturnDecision key={row.status} row={row} actions={actions} />
        </div>
        <div className="flex flex-col gap-6">
          <Card title="Details">
            <dl className="flex flex-col gap-3 p-5">
              {details.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-ink-500">{label}</dt>
                  <dd className="font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>
          <Card title="Customer">
            <div className="flex flex-col gap-1 p-5">
              <p className="font-semibold">{row.order.customer.name}</p>
              <p className="text-ink-700">{row.order.customer.phone}</p>
              {row.note ? <p className="mt-2 rounded-control bg-brand-50 p-3 text-ink-700">“{row.note}”</p> : null}
              {row.photoUrl ? (
                <a href={row.photoUrl} target="_blank" rel="noreferrer" className="mt-2 block" aria-label="Open the customer's photo">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={row.photoUrl} alt="The item, photographed by the customer" className="max-h-64 rounded-control border border-line object-contain" />
                </a>
              ) : null}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
