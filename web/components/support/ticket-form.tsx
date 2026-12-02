"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Field, FormMessage, SubmitButton } from "@/components/ui/form";
import { useOrders } from "@/hooks/use-orders";
import { useSubscriptions } from "@/hooks/use-subscriptions";
import { useCreateTicket } from "@/hooks/use-support";
import { errorMessage, fieldErrors } from "@/lib/api-error";
import { canSubmitTicket, TICKET_CATEGORIES, ticketDraftFromParams } from "@/lib/ticket-status";
import type { TicketCategory } from "@/lib/types";

function Choice({ name, checked, onChange, label, description }: { name: string; checked: boolean; onChange: () => void; label: string; description?: string }) {
  return (
    <label className="flex min-h-14 items-center gap-3 rounded-xl border border-line px-3 py-2 has-[:checked]:border-awning-deep has-[:checked]:bg-cream has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-awning-deep">
      <input type="radio" name={name} checked={checked} onChange={onChange} className="size-6 shrink-0 accent-awning-deep" />
      <span className="min-w-0">
        <span className="block font-semibold">{label}</span>
        {description && <span className="block truncate text-sm text-ink-soft">{description}</span>}
      </span>
    </label>
  );
}

function Group({ id, legend, error, children }: { id: string; legend: string; error?: string; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0 space-y-2 rounded-xl border border-line bg-surface p-4 sm:p-5" aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="float-left mb-1 w-full font-display text-lg font-bold">{legend}</legend>
      {error && (
        <p id={`${id}-error`} className="clear-both text-sm font-medium text-danger">
          {error}
        </p>
      )}
      <div className="clear-both space-y-2">{children}</div>
    </fieldset>
  );
}

/** The app's "Raise a ticket": what it is about, which order or subscription, then the details. */
export function TicketForm() {
  const router = useRouter();
  const draft = ticketDraftFromParams(useSearchParams());
  const [category, setCategory] = useState<TicketCategory>(draft.category);
  const [orderId, setOrderId] = useState(draft.orderId);
  const [subscriptionId, setSubscriptionId] = useState(draft.subscriptionId);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const create = useCreateTicket();
  const orders = useOrders(undefined);
  const subscriptions = useSubscriptions(category === "SUBSCRIPTION_ISSUE");
  const errors = fieldErrors(create.error);
  const formError = create.error && !Object.keys(errors).length ? errorMessage(create.error) : undefined;
  const recentOrders = orders.data?.pages.flatMap((page) => page.data).slice(0, 8) ?? [];
  // Came from an older order than the eight shown: keep it choosable rather than silently dropping it.
  const cameFromOlder = draft.orderId && orders.data && !recentOrders.some((order) => order.id === draft.orderId);

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!canSubmitTicket(subject, message) || create.isPending) return;
        create.mutate(
          {
            category,
            subject: subject.trim(),
            message: message.trim(),
            orderId: category === "ORDER_ISSUE" ? orderId : undefined,
            subscriptionId: category === "SUBSCRIPTION_ISSUE" ? subscriptionId : undefined,
          },
          { onSuccess: (ticket) => router.replace(`/tickets/${ticket.id}`) },
        );
      }}
      className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start"
    >
      <Group id="ticket-category" legend="What is it about?">
        {TICKET_CATEGORIES.map((option) => (
          <Choice key={option.value} name="category" checked={category === option.value} onChange={() => setCategory(option.value)} label={option.label} description={option.description} />
        ))}
      </Group>

      <div className="space-y-4">
        {category === "ORDER_ISSUE" && (
          <Group id="ticket-order" legend="Which order?" error={errors.orderId}>
            {orders.isPending && <p className="text-ink-soft">Loading your orders…</p>}
            {orders.isError && <p className="text-danger">{errorMessage(orders.error)}</p>}
            {orders.data && recentOrders.length === 0 && !cameFromOlder && <p className="text-ink-soft">No orders yet.</p>}
            {cameFromOlder && <Choice name="order" checked={orderId === draft.orderId} onChange={() => setOrderId(draft.orderId)} label="The order you came from" />}
            {recentOrders.map((order) => (
              <Choice key={order.id} name="order" checked={orderId === order.id} onChange={() => setOrderId(order.id)} label={`#${order.orderNumber}`} description={order.items.map((item) => item.productName).join(", ")} />
            ))}
          </Group>
        )}

        {category === "SUBSCRIPTION_ISSUE" && (
          <Group id="ticket-subscription" legend="Which subscription?" error={errors.subscriptionId}>
            {subscriptions.isPending && <p className="text-ink-soft">Loading your subscriptions…</p>}
            {subscriptions.isError && <p className="text-danger">{errorMessage(subscriptions.error)}</p>}
            {subscriptions.data?.length === 0 && <p className="text-ink-soft">No subscriptions yet.</p>}
            {subscriptions.data?.map((sub) => (
              <Choice key={sub.id} name="subscription" checked={subscriptionId === sub.id} onChange={() => setSubscriptionId(sub.id)} label={sub.plan.name} description={`${sub.number} · ${sub.vendor.shopName}`} />
            ))}
          </Group>
        )}

        <section aria-labelledby="ticket-details-title" className="space-y-3 rounded-xl border border-line bg-surface p-4 sm:p-5">
          <h2 id="ticket-details-title" className="font-display text-lg font-bold">
            Tell us more
          </h2>
          <Field label="Subject" name="subject" value={subject} onChange={(event) => setSubject(event.target.value)} error={errors.subject} maxLength={120} placeholder="One curd packet was leaking" />
          <div>
            <label htmlFor="ticket-message" className="block font-semibold text-ink">
              Details
            </label>
            <textarea
              id="ticket-message"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              rows={6}
              maxLength={4000}
              placeholder="What happened, and what would fix it?"
              aria-invalid={errors.message ? true : undefined}
              aria-describedby={errors.message ? "ticket-message-error" : undefined}
              className="mt-1 w-full rounded-xl border border-line bg-page px-3 py-2 placeholder:text-muted focus:border-awning aria-invalid:border-danger"
            />
            {errors.message && (
              <p id="ticket-message-error" className="mt-1 text-sm font-medium text-danger">
                {errors.message}
              </p>
            )}
          </div>
          <FormMessage ok={false} message={formError} />
          {canSubmitTicket(subject, message) ? (
            <SubmitButton pending={create.isPending} pendingLabel="Sending…">
              Send
            </SubmitButton>
          ) : (
            <>
              <button type="submit" disabled aria-describedby="ticket-send-hint" className="min-h-12 w-full rounded-xl bg-awning-deep px-4 font-display text-lg font-bold text-awning-ink opacity-60">
                Send
              </button>
              <p id="ticket-send-hint" className="text-sm text-muted">
                Add a subject and a few words about what happened.
              </p>
            </>
          )}
        </section>
      </div>
    </form>
  );
}
