"use client";

import { FileText, LifeBuoy, MessageCircle, Phone, RotateCcw } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Field } from "@/components/ui/form";
import { ErrorBoard } from "@/components/ui/error-board";
import { Modal } from "@/components/ui/modal";
import { useOpenDocument } from "@/hooks/use-account";
import { useOpenChat } from "@/hooks/use-support";
import { useCancelSubscription, usePauseSubscription, useRenewSubscription, useResumePause, useSkipDelivery, useSubscription } from "@/hooks/use-subscriptions";
import { errorMessage } from "@/lib/api-error";
import { formatDateTime, formatINR } from "@/lib/format";
import { instalmentLabel, PERIOD_LABEL, pauseEndOptions, SUBSCRIPTION_STATUS_LABEL } from "@/lib/subscriptions";
import type { SubscriptionDetail as Detail } from "@/lib/types";
import { formatDay } from "@/lib/weekdays";
import { buttonDanger, buttonPrimary, buttonSecondary, Chip, Panel } from "./controls";
import { DeliveryCalendar } from "./delivery-calendar";

const fail = (title: string) => (error: unknown) => toast.error(title, { description: errorMessage(error) });

function PauseDialog({ sub, open, onClose }: { sub: Detail; open: boolean; onClose: () => void }) {
  const pause = usePauseSubscription(sub.id);
  const [from, setFrom] = useState<string>();
  const [to, setTo] = useState<string>();
  const changeable = sub.deliveries.filter((drop) => drop.canChange && drop.status === "SCHEDULED").map((drop) => drop.date.slice(0, 10));
  const ends = pauseEndOptions(changeable, from);
  const ready = !!from && !!to && to >= from;

  return (
    <Modal open={open} onClose={onClose} title="Pause deliveries" description="The days in between are skipped. You can undo a pause until its first day closes." wide>
      <fieldset>
        <legend className="mb-2 font-semibold">From</legend>
        <div className="flex flex-wrap gap-2">
          {changeable.map((date) => (
            <Chip
              key={date}
              type="radio"
              name="pause-from"
              checked={from === date}
              onChange={() => {
                setFrom(date);
                if (to && to < date) setTo(undefined);
              }}
            >
              {formatDay(date)}
            </Chip>
          ))}
        </div>
      </fieldset>
      <fieldset className="mt-4">
        <legend className="mb-2 font-semibold">Until (inclusive)</legend>
        <div className="flex flex-wrap gap-2">
          {ends.map((date) => (
            <Chip key={date} type="radio" name="pause-to" checked={to === date} onChange={() => setTo(date)}>
              {formatDay(date)}
            </Chip>
          ))}
        </div>
      </fieldset>
      <button
        type="button"
        disabled={!ready || pause.isPending}
        aria-busy={pause.isPending}
        onClick={() =>
          from &&
          to &&
          pause.mutate(
            { fromDate: from, toDate: to },
            {
              onSuccess: () => {
                toast.success("Deliveries paused");
                onClose();
              },
              onError: fail("Couldn't pause"),
            },
          )
        }
        className={`${buttonPrimary} mt-5 w-full`}
      >
        {pause.isPending ? "Pausing…" : "Pause"}
      </button>
    </Modal>
  );
}

function CancelDialog({ sub, open, onClose }: { sub: Detail; open: boolean; onClose: () => void }) {
  const cancel = useCancelSubscription(sub.id);
  const [reason, setReason] = useState("");
  const ready = reason.trim().length >= 3;

  return (
    <Modal open={open} onClose={onClose} title="Cancel subscription?" description="Future deliveries are cancelled. You still pay for drops already delivered.">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!ready) return;
          cancel.mutate(reason.trim(), {
            onSuccess: () => {
              toast.success("Subscription cancelled");
              onClose();
            },
          });
        }}
        className="space-y-4"
      >
        <Field label="Reason" name="cancel-reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Moving out, travelling…" hint="At least 3 characters" maxLength={300} />
        {cancel.error && (
          <p role="alert" className="text-sm font-medium text-danger">
            {errorMessage(cancel.error)}
          </p>
        )}
        <button type="submit" disabled={!ready || cancel.isPending} aria-busy={cancel.isPending} className={`${buttonDanger} min-h-12 w-full`}>
          {cancel.isPending ? "Cancelling…" : "Cancel subscription"}
        </button>
      </form>
    </Modal>
  );
}

function Figure({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={strong ? "font-display text-xl font-bold" : "font-display text-base font-bold"}>{value}</dd>
    </div>
  );
}

/** The app's subscription screen: calendar to skip days, pauses, account and receipts, cancel or renew. */
export function SubscriptionDetail({ id }: { id: string }) {
  const router = useRouter();
  const sub = useSubscription(id);
  const skip = useSkipDelivery(id);
  const resume = useResumePause(id);
  const renew = useRenewSubscription(id);
  const openDocument = useOpenDocument();
  const openChat = useOpenChat();
  const [dialog, setDialog] = useState<"pause" | "cancel" | null>(null);

  if (sub.isPending) return <div role="status" aria-busy="true" aria-label="Loading subscription" className="h-96 animate-pulse rounded-xl bg-cream" />;
  if (sub.isError) return <ErrorBoard title="We couldn't find that subscription" message={errorMessage(sub.error)} action={{ href: "/subscriptions", label: "My subscriptions" }} />;

  const s = sub.data;
  const active = s.status === "ACTIVE";
  const changeable = s.deliveries.filter((drop) => drop.canChange && drop.status === "SCHEDULED");
  const busyDate = skip.isPending ? skip.variables?.date : undefined;
  const document = (kind: "statement" | "receipt", docId: string) =>
    openDocument.mutate({ kind, id: docId }, { onSuccess: (url) => window.location.assign(url), onError: fail("Couldn't open the PDF") });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-xl font-bold text-ink">Subscription #{s.number}</h1>
        <span className={`inline-block rounded-full px-3 py-0.5 text-sm font-semibold ${active ? "bg-cream text-leaf" : s.status === "CANCELLED" ? "bg-cream text-danger" : "bg-cream text-awning-deep"}`}>{SUBSCRIPTION_STATUS_LABEL[s.status]}</span>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="space-y-4">
          <section aria-label="Plan" className="flex gap-4 rounded-xl border border-line bg-surface p-4 sm:p-5">
            <span className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-cream">
              {s.product.imageUrl && <Image src={s.product.imageUrl} alt="" fill sizes="80px" className="object-contain p-1" />}
            </span>
            <div className="min-w-0 space-y-1">
              <h2 className="font-display text-xl font-bold">{s.plan.name}</h2>
              <p className="text-ink-soft">
                {s.quantity} × {s.product.name} {s.product.variantLabel} · {s.weekdays.join(", ")}
                {s.slot ? ` · ${s.slot}` : ""}
              </p>
              <p className="text-sm text-muted">
                <Link href={`/shop/${s.vendor.slug}`} className="font-semibold text-ink-soft hover:underline">
                  {s.vendor.shopName}
                </Link>{" "}
                · {PERIOD_LABEL[s.period]}, {formatDay(s.startDate)} to {formatDay(s.endDate)}
              </p>
              {s.cancelReason && <p className="text-danger">Cancelled: {s.cancelReason}</p>}
            </div>
          </section>

          <Panel title="Deliveries">
            {active && <p className="mb-3 text-sm text-muted">Choose an upcoming day to skip it or bring it back. Changes close at 8 pm the evening before.</p>}
            <DeliveryCalendar
              deliveries={s.deliveries}
              busyDate={busyDate}
              onToggle={(drop) => {
                const skipping = drop.status === "SCHEDULED";
                skip.mutate(
                  { date: drop.date.slice(0, 10), skip: skipping },
                  { onSuccess: () => toast.success(skipping ? `${formatDay(drop.date.slice(0, 10))} skipped` : `${formatDay(drop.date.slice(0, 10))} is back on`), onError: fail(skipping ? "Couldn't skip" : "Couldn't restore") },
                );
              }}
            />
            {s.pauses.length > 0 && (
              <ul className="mt-4 divide-y divide-line">
                {s.pauses.map((row) => (
                  <li key={row.id} className="flex min-h-12 items-center justify-between gap-3">
                    <span>
                      Paused {formatDay(row.fromDate)} to {formatDay(row.toDate)}
                    </span>
                    {active && (
                      <button
                        type="button"
                        disabled={resume.isPending}
                        onClick={() => resume.mutate(row.id, { onSuccess: () => toast.success("Pause undone"), onError: fail("Couldn't undo the pause") })}
                        className={buttonSecondary}
                      >
                        <RotateCcw aria-hidden className="size-4" /> Undo<span className="sr-only"> pause from {formatDay(row.fromDate)}</span>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {active && changeable.length > 1 && (
              <button type="button" onClick={() => setDialog("pause")} className={`${buttonSecondary} mt-4`}>
                Pause for a few days
              </button>
            )}
          </Panel>

          {s.payments.length > 0 && (
            <Panel title="Payments">
              <ul className="divide-y divide-line">
                {s.payments.map((payment) => (
                  <li key={payment.id}>
                    <button type="button" onClick={() => document("receipt", payment.id)} disabled={openDocument.isPending} className="flex min-h-14 w-full items-center gap-3 py-2 text-left hover:bg-cream disabled:opacity-60">
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{formatINR(payment.amount)}</span>
                        <span className="block text-sm text-muted">
                          {payment.receiptNumber} · {payment.method} · {formatDateTime(payment.paidAt)}
                        </span>
                      </span>
                      <FileText aria-hidden className="size-5 text-awning-deep" />
                      <span className="sr-only">Download receipt {payment.receiptNumber}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>

        <div className="space-y-4 lg:sticky lg:top-36">
          <Panel
            title="Account"
            right={
              <button type="button" onClick={() => document("statement", s.id)} disabled={openDocument.isPending} aria-busy={openDocument.isPending} className={buttonSecondary}>
                <FileText aria-hidden className="size-4" /> Statement
              </button>
            }
          >
            <dl className="grid grid-cols-3 gap-3">
              <Figure label="Charged" value={formatINR(s.ledger.charged)} />
              <Figure label="Paid" value={formatINR(s.ledger.paid)} />
              <Figure label="Balance" value={formatINR(s.ledger.balance)} strong />
            </dl>
            {s.ledger.dueNow > 0 && <p className="mt-3 font-semibold text-danger">{formatINR(s.ledger.dueNow)} due now. Pay the shop or the rider in cash or UPI.</p>}
            <p className="mt-3 text-sm text-muted">
              Whole period: {formatINR(s.ledger.expectedTotal)} ({formatINR(s.pricePerDelivery)} per drop, delivery {s.deliveryFee ? formatINR(s.deliveryFee) : "free"})
            </p>
            {s.ledger.instalments.length > 0 && (
              <ul className="mt-2 space-y-1 text-sm text-ink-soft">
                {s.ledger.instalments.map((instalment) => (
                  <li key={instalment.sequence}>
                    Instalment {instalment.sequence}: {formatINR(instalment.amount)} due {formatDay(instalment.dueDate)} · {instalmentLabel(instalment.status)}
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Delivery address">
            <p className="font-semibold">{s.shippingAddress.name}</p>
            <p className="text-ink-soft">
              {[s.shippingAddress.line1, s.shippingAddress.line2, s.shippingAddress.landmark].filter(Boolean).join(", ")}
              <br />
              {s.shippingAddress.city}, {s.shippingAddress.state} {s.shippingAddress.pincode}
            </p>
            {s.rider && (
              <p className="mt-3 text-sm text-ink-soft">
                Delivered by {s.rider.name}.{" "}
                <a href={`tel:${s.rider.phone}`} className="inline-flex min-h-11 items-center gap-1 font-semibold text-awning-deep hover:underline">
                  <Phone aria-hidden className="size-4" /> Call {s.rider.name.split(" ")[0]}
                </a>
              </p>
            )}
          </Panel>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={openChat.isPending}
              onClick={() => openChat.mutate(s.vendor.id, { onSuccess: (conversation) => router.push(`/chat/${conversation.id}`), onError: fail("Couldn't open chat") })}
              className={buttonSecondary}
            >
              <MessageCircle aria-hidden className="size-4" /> Message shop
            </button>
            <Link href={`/tickets/new?${new URLSearchParams({ subscriptionId: s.id, category: "SUBSCRIPTION_ISSUE" }).toString()}`} className={buttonSecondary}>
              <LifeBuoy aria-hidden className="size-4" /> Report a problem
            </Link>
            {s.actions.canRenew && (
              <button
                type="button"
                disabled={renew.isPending}
                aria-busy={renew.isPending}
                onClick={() =>
                  renew.mutate(undefined, {
                    onSuccess: (created) => {
                      toast.success("Renewed for another period");
                      router.replace(`/subscriptions/${created.id}`);
                    },
                    onError: fail("Couldn't renew"),
                  })
                }
                className={buttonPrimary}
              >
                {renew.isPending ? "Renewing…" : "Renew for another period"}
              </button>
            )}
            {s.actions.canCancel && (
              <button type="button" onClick={() => setDialog("cancel")} className={buttonDanger}>
                Cancel subscription
              </button>
            )}
          </div>
        </div>
      </div>

      <PauseDialog key={dialog === "pause" ? "pause-open" : "pause"} sub={s} open={dialog === "pause"} onClose={() => setDialog(null)} />
      <CancelDialog key={dialog === "cancel" ? "cancel-open" : "cancel"} sub={s} open={dialog === "cancel"} onClose={() => setDialog(null)} />
    </div>
  );
}
