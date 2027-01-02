"use client";

import { FileText, MessageCircle, Phone } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { UpiPay } from "@/components/payments/upi-pay";
import { MessageShopButton, ReportProblemLink } from "@/components/support/support-actions";
import { ErrorBoard } from "@/components/ui/error-board";
import { Modal } from "@/components/ui/modal";
import { DirectionsLink } from "@/components/store/directions-link";
import { useAddresses, useOpenDocument } from "@/hooks/use-account";
import { useCancelOrder, useClaimUpiPayment, useDeliverInstead, useOrder } from "@/hooks/use-orders";
import { errorMessage } from "@/lib/api-error";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";
import { cancelReasons, amountDue, billRows, whatsappLink } from "@/lib/orders";
import { PAYMENT_LABEL } from "@/lib/payment-methods";
import { variantLabel } from "@/lib/variant";
import type { OrderDetail as Order } from "@/lib/types";
import { ruleText } from "@/lib/returns";
import { ReasonDialog } from "./reason-dialog";
import { ReturnCards } from "./return-cards";
import { ReturnDialog } from "./return-dialog";
import { StatusBadge, StatusTimeline } from "./status";

function Card({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section aria-label={title} className="rounded-xl border border-line bg-surface p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-bold text-ink">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

const secondary = "inline-flex min-h-11 items-center gap-2 rounded-xl border border-line px-3 font-semibold text-awning hover:bg-cream disabled:opacity-60";

function PickupCard({ order }: { order: Order }) {
  const pickup = order.pickup;
  const claim = useClaimUpiPayment();
  const deliver = useDeliverInstead();
  const [choosing, setChoosing] = useState(false);
  const addresses = useAddresses();
  if (!pickup) return null;
  const shopName = order.vendor?.shopName ?? "the shop";

  return (
    <Card title="Pickup at the shop">
      {pickup.code && (
        <div className="mb-3 rounded-xl border border-line bg-page px-4 py-3 text-center text-ink">
          <p className="text-sm">Show this code at the counter</p>
          <p className="font-display text-3xl font-bold text-awning tracking-[0.3em]" aria-label={`Pickup code ${pickup.code.split("").join(" ")}`}>
            {pickup.code}
          </p>
        </div>
      )}
      {pickup.shopAddress && (
        <p className="text-ink-soft">
          {shopName}, {pickup.shopAddress}
        </p>
      )}
      <div className="my-2 empty:hidden">
        <DirectionsLink point={pickup.shopPoint} to={shopName} />
      </div>
      <p className={`mt-1 font-semibold ${pickup.paid ? "text-leaf" : "text-ink-soft"}`}>
        {pickup.paid ? "Paid" : pickup.paymentClaimed ? "You said you paid by UPI. The shop will confirm." : `Pay ${formatINR(amountDue(order))} at the shop${pickup.shopUpi ? ", or by UPI now" : ""}.`}
      </p>
      {order.actions.canClaimUpi && pickup.shopUpi && !pickup.paymentClaimed && (
        <div className="mt-4">
          <UpiPay upiId={pickup.shopUpi} payee={shopName} amount={amountDue(order)} note={order.orderNumber} paying={claim.isPending} onPaid={() => claim.mutate({ id: order.id }, { onError: (error) => toast.error("Couldn't update", { description: errorMessage(error) }) })} />
        </div>
      )}
      {order.actions.canDeliverInstead && (
        <button type="button" onClick={() => setChoosing(true)} className={`${secondary} mt-4`}>
          Can&apos;t come? Deliver instead
        </button>
      )}
      <Modal open={choosing} onClose={() => setChoosing(false)} title="Deliver instead?" description={`A delivery partner brings it to you. ${pickup.paid ? "It is paid, so delivery is free." : "You pay on delivery, with the shop's delivery fee."}`}>
        {(addresses.data ?? []).length === 0 ? (
          <p className="text-ink-soft">
            Add a delivery address first.{" "}
            <Link href={`/account/addresses/new?next=${encodeURIComponent(`/orders/${order.id}`)}`} className="font-semibold text-awning underline">
              Add address
            </Link>
          </p>
        ) : (
          <ul className="space-y-2">
            {(addresses.data ?? []).map((address) => (
              <li key={address.id}>
                <button
                  type="button"
                  disabled={deliver.isPending}
                  onClick={() =>
                    deliver.mutate(
                      { id: order.id, addressId: address.id },
                      { onSuccess: () => setChoosing(false), onError: (error) => toast.error("Couldn't change to delivery", { description: errorMessage(error) }) },
                    )
                  }
                  className="flex min-h-12 w-full items-center rounded-xl border border-line px-3 text-left hover:border-awning"
                >
                  {address.line1}, {address.city} {address.pincode}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </Card>
  );
}

function UpiFirstCard({ order }: { order: Order }) {
  const upi = order.upiToShop;
  const claim = useClaimUpiPayment();
  if (!upi) return null;
  const shopName = order.vendor?.shopName ?? "the shop";
  return (
    <Card title="Pay the shop by UPI">
      <p className={`font-semibold ${upi.paid ? "text-leaf" : "text-ink-soft"}`}>
        {upi.paid
          ? "Paid. The shop is sending your order."
          : upi.paymentClaimed
            ? "You said you paid. The shop sends your order once it sees the money."
            : `Pay ${formatINR(amountDue(order))} to ${shopName}. Your order leaves once the shop sees the money.`}
      </p>
      {order.actions.canClaimUpi && upi.shopUpi && !upi.paymentClaimed && (
        <div className="mt-4">
          <UpiPay upiId={upi.shopUpi} payee={shopName} amount={amountDue(order)} note={order.orderNumber} paying={claim.isPending} onPaid={() => claim.mutate({ id: order.id }, { onError: (error) => toast.error("Couldn't update", { description: errorMessage(error) }) })} />
        </div>
      )}
    </Card>
  );
}

function ShopCard({ order }: { order: Order }) {
  const invoice = useOpenDocument();
  const vendor = order.vendor;
  return (
    <Card title="Sold by">
      {vendor ? (
        <Link href={`/shop/${vendor.slug}`} className="hover:underline">
          <span className="block font-semibold">{vendor.shopName}</span>
          {order.branch && (
            <span className="block text-sm text-ink-soft">
              {order.branch.name}
              {order.distanceKm ? ` · ${order.distanceKm} km away` : ""}
            </span>
          )}
        </Link>
      ) : (
        <p className="font-semibold">GroLo</p>
      )}
      {/* The app's three things to do about an order: talk to the shop, get the invoice, report a problem. */}
      <div className="mt-3 flex flex-wrap gap-2">
        {vendor && <MessageShopButton vendorId={vendor.id} orderId={order.id} className={secondary} />}
        {order.invoiceNumber && (
          <button
            type="button"
            disabled={invoice.isPending}
            aria-busy={invoice.isPending}
            onClick={() =>
              invoice.mutate(
                { kind: "invoice", id: order.id },
                { onSuccess: (url) => window.location.assign(url), onError: (error) => toast.error("Couldn't open the invoice", { description: errorMessage(error) }) },
              )
            }
            className={secondary}
          >
            <FileText aria-hidden className="size-4" /> {invoice.isPending ? "Preparing…" : "Download invoice"}
          </button>
        )}
        <ReportProblemLink href={`/tickets/new?${new URLSearchParams({ orderId: order.id, category: "ORDER_ISSUE" }).toString()}`} className={secondary} />
      </div>
    </Card>
  );
}

/** The app's order screen, polling while open so the timeline moves. */
export function OrderDetail({ id }: { id: string }) {
  const order = useOrder(id);
  const cancel = useCancelOrder();
  const [dialog, setDialog] = useState<"cancel" | "return" | null>(null);

  if (order.isPending) return <div role="status" aria-busy="true" aria-label="Loading order" className="h-96 animate-pulse rounded-xl bg-cream" />;
  if (order.isError) return <ErrorBoard title="We couldn't find that order" message={errorMessage(order.error)} action={{ href: "/orders", label: "Your orders" }} />;

  const o = order.data;
  const wa = whatsappLink(o.rider?.whatsapp);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-xl font-bold text-ink sm:text-2xl">Order #{o.orderNumber}</h1>
        <StatusBadge status={o.status} />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="space-y-4">
          <Card title="Status">
            <StatusTimeline timeline={o.timeline} />
            {o.cancelReason && <p className="text-ink-soft">Reason: {o.cancelReason}</p>}
            {o.returnReason && <p className="text-ink-soft">Return reason: {o.returnReason}</p>}
          </Card>
          <ReturnCards order={o} />
          {o.fulfilment === "PICKUP" && <PickupCard order={o} />}
          {o.upiToShop && <UpiFirstCard order={o} />}
          {o.rider && (
            <Card title="Your delivery partner">
              <p className="font-semibold">{o.rider.name}</p>
              <p className="text-sm text-ink-soft">
                {o.rider.vehicleType}
                {o.rider.vehicleNumber ? ` · ${o.rider.vehicleNumber}` : ""}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <a href={`tel:${o.rider.phone}`} className={secondary}>
                  <Phone aria-hidden className="size-4" /> Call {o.rider.name.split(" ")[0]}
                </a>
                {wa && (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className={secondary}>
                    <MessageCircle aria-hidden className="size-4" /> WhatsApp
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                )}
              </div>
            </Card>
          )}
          <Card title={`Items (${o.items.reduce((units, item) => units + item.quantity, 0)})`}>
            <ul className="divide-y divide-line">
              {o.items.map((item) => (
                <li key={item.id} className="py-3">
                  <div className="flex items-center gap-3">
                    <Link href={`/product/${item.productSlug}`} className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-page">
                      {item.imageUrl && <Image src={item.imageUrl} alt="" fill sizes="64px" className="object-contain p-1" />}
                      <span className="sr-only">{item.productName}</span>
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link href={`/product/${item.productSlug}`} className="line-clamp-2 font-semibold text-ink hover:underline">
                        {item.productName}
                      </Link>
                      <p className="text-sm text-muted">
                        {variantLabel(item.variantLabel) ? `${variantLabel(item.variantLabel)} · ` : ""}Qty {item.quantity}
                      </p>
                    </div>
                    <p className="font-semibold">{formatINR(item.lineTotal)}</p>
                  </div>
                  {item.returns?.canReturn && item.returns.until && (
                    <p className="mt-1 text-sm text-ink-soft">
                      {ruleText(item.returns)}. Ask by {formatDateTime(item.returns.until)}.
                    </p>
                  )}
                  {item.canReview && (
                    <Link
                      href={`/review?${new URLSearchParams({ productId: item.productId, name: item.productName, imageUrl: item.imageUrl ?? "", orderId: o.id }).toString()}`}
                      className={`${secondary} mt-2`}
                    >
                      Rate &amp; review<span className="sr-only"> {item.productName}</span>
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </div>
        <div className="space-y-4 lg:sticky lg:top-36">
          <ShopCard order={o} />
          {o.fulfilment === "DELIVERY" && (
            <Card title="Delivery address">
              <p className="font-semibold">{o.shippingAddress.name}</p>
              <p className="text-ink-soft">
                {[o.shippingAddress.line1, o.shippingAddress.line2, o.shippingAddress.landmark].filter(Boolean).join(", ")}
                <br />
                {o.shippingAddress.city}, {o.shippingAddress.state} {o.shippingAddress.pincode}
              </p>
              <p className="text-sm text-muted">{o.shippingAddress.phone}</p>
            </Card>
          )}
          <Card title="Payment">
            <p className="text-ink-soft">
              {PAYMENT_LABEL[o.paymentMethod]} · {o.paymentStatus.toLowerCase()}
            </p>
            <dl className="mt-3 space-y-2">
              {billRows(o).map((row) => (
                <div key={row.label} className="flex justify-between gap-3">
                  <dt className="text-ink-soft">{row.label}</dt>
                  <dd className={row.saving ? "font-semibold text-leaf" : ""}>{row.value}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-3 border-t border-line pt-2">
                <dt className="font-display text-lg font-bold text-ink">Total</dt>
                <dd className="font-display text-lg font-bold text-ink">{formatINR(o.payable)}</dd>
              </div>
              {o.membershipUsed ? (
                <>
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-soft">Paid from membership</dt>
                    <dd className="font-semibold text-leaf">− {formatINR(o.membershipUsed)}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="font-semibold">Left to pay</dt>
                    <dd className="font-semibold">{formatINR(o.payable - o.membershipUsed)}</dd>
                  </div>
                </>
              ) : null}
            </dl>
            {o.coinsEarned ? (
              <p className="mt-2 text-sm font-semibold text-leaf">You earned {o.coinsEarned} coins on this order</p>
            ) : o.coinsToEarn ? (
              <p className="mt-2 text-sm text-ink-soft">{o.coinsToEarn} coins will be credited on delivery</p>
            ) : null}
            <p className="mt-2 text-sm text-muted">Placed on {formatDate(o.createdAt)}</p>
          </Card>
          {(o.actions.canCancel || o.actions.canReturn) && (
            <div className="flex flex-col gap-2">
              {o.actions.canCancel && (
                <button type="button" onClick={() => setDialog("cancel")} className="min-h-12 rounded-xl border border-danger px-4 font-semibold text-danger hover:bg-cream">
                  Cancel order
                </button>
              )}
              {o.actions.canReturn && (
                <button type="button" onClick={() => setDialog("return")} className="min-h-12 rounded-xl border border-line px-4 font-semibold text-awning hover:bg-cream">
                  Return items
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      <ReasonDialog
        key={dialog ?? "closed"}
        open={dialog === "cancel"}
        title="Why are you cancelling?"
        reasons={cancelReasons(o.fulfilment)}
        confirmLabel="Cancel order"
        busy={cancel.isPending}
        error={cancel.error ? errorMessage(cancel.error) : null}
        onClose={() => {
          cancel.reset();
          setDialog(null);
        }}
        onConfirm={(reason) =>
          cancel.mutate(
            { id: o.id, reason },
            {
              onSuccess: () => {
                setDialog(null);
                toast.success("Order cancelled");
              },
            },
          )
        }
      />
      {dialog === "return" && <ReturnDialog order={o} open onClose={() => setDialog(null)} />}
    </div>
  );
}
