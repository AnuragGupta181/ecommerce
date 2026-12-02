"use client";

import { Loader2, MapPin } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useShopperAddresses, useSubscribe, useSubscriptionQuote } from "@/hooks/use-subscriptions";
import { errorMessage } from "@/lib/api-error";
import { formatINR } from "@/lib/format";
import { OFFER_LABEL, shopLabel, shopMeta } from "@/lib/product";
import { PAYMENT_PLANS, planPriceLabel, scheduleDates, showInstalments } from "@/lib/subscriptions";
import type { PaymentPlan, Period, Plan, SubscriptionInput } from "@/lib/types";
import { EVERY_DAY, formatDay, hasWeekday, toggleWeekday, upcomingDates, WEEKDAYS } from "@/lib/weekdays";
import { buttonPrimary, Chip, Choice, Panel, QuantityStepper } from "./controls";

const WEEKDAYS_ONLY = 31;

/** The app's plan screen: choose period, days, start, slot, quantity, skips and payment; the server prices it. */
export function PlanSubscribe({ plan, firstDay }: { plan: Plan; firstDay: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const { signedIn, guard } = useRequireAuth();
  const addresses = useShopperAddresses();
  const subscribe = useSubscribe();

  const [period, setPeriod] = useState<Period | undefined>(plan.prices[0]?.period);
  const [startDate, setStartDate] = useState(firstDay);
  const [weekdays, setWeekdays] = useState(EVERY_DAY);
  const [quantity, setQuantity] = useState(1);
  const [slot, setSlot] = useState(plan.slots[0]);
  // Skipped dates belong to one schedule; changing period, start or days starts a fresh list.
  const [skipped, setSkipped] = useState<{ schedule: string; dates: string[] }>({ schedule: "", dates: [] });
  const [paymentPlan, setPaymentPlan] = useState<PaymentPlan>("END_OF_PERIOD");
  const [addressId, setAddressId] = useState<string>();

  const address = addresses.data?.find((a) => a.id === addressId) ?? addresses.data?.find((a) => a.isDefault) ?? addresses.data?.[0];
  const schedule = `${period}|${startDate}|${weekdays}`;
  const skipDates = useMemo(() => (skipped.schedule === schedule ? skipped.dates : []), [skipped, schedule]);
  const toggleSkip = (date: string) => setSkipped({ schedule, dates: skipDates.includes(date) ? skipDates.filter((d) => d !== date) : [...skipDates, date] });

  const input: SubscriptionInput | null = useMemo(
    () => (period ? { planId: plan.id, period, startDate, weekdays, quantity, slot, skipDates, paymentPlan, addressId: address?.id } : null),
    [plan.id, period, startDate, weekdays, quantity, slot, skipDates, paymentPlan, address?.id],
  );
  const quote = useSubscriptionQuote(signedIn ? input : null);
  const q = quote.data;
  // keepPreviousData shows the last total while a new quote loads; subscribing then would send the
  // new inputs under the old price, so only a quote for the current inputs may be submitted.
  const quoteReady = Boolean(q) && !quote.isPlaceholderData && !quote.isError;

  const canSubscribe = plan.isActive && !plan.isFull && plan.shop.deliverable && weekdays > 0 && !!period;
  const label = shopLabel(plan.shop);
  const addAddressHref = `/account/addresses/new?next=${encodeURIComponent(pathname)}`;

  const submit = () =>
    guard(() => {
      if (!input) return;
      if (!address) {
        toast.error("Add an address", { description: "We need to know where to deliver." });
        router.push(addAddressHref);
        return;
      }
      subscribe.mutate(
        { ...input, addressId: address.id },
        {
          onSuccess: (created) => {
            toast.success("Subscribed");
            router.replace(`/subscriptions/${created.id}`);
          },
          onError: (error) => toast.error("Couldn't subscribe", { description: errorMessage(error) }),
        },
      );
    });

  const buttonLabel = !plan.shop.deliverable ? "Shop doesn't deliver here" : plan.isFull ? "Plan is full" : !plan.isActive ? "Not taking subscribers" : q ? `Subscribe · ${formatINR(q.breakdown.total)}` : "Subscribe";

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start">
      <div className="space-y-4">
        <section aria-label="Plan details" className="flex gap-4 rounded-xl border border-line bg-surface p-4 sm:p-5">
          <span className="relative size-24 shrink-0 overflow-hidden rounded-xl bg-cream sm:size-32">
            {plan.product.imageUrl && <Image src={plan.product.imageUrl} alt="" fill sizes="128px" className="object-contain p-2" loading="eager" />}
          </span>
          <div className="min-w-0 space-y-1">
            <h1 className="font-display text-xl leading-tight font-bold text-ink sm:text-2xl">{plan.name}</h1>
            <p className="text-ink-soft">
              {plan.quantityPerDelivery} × {plan.product.name} {plan.product.variantLabel} per delivery
            </p>
            <p className="text-sm text-muted">
              <Link href={`/shop/${plan.shop.vendorSlug}`} className="font-semibold text-ink-soft hover:underline">
                {plan.shop.vendorName}
              </Link>{" "}
              · {shopMeta(plan.shop)}
            </p>
            <span className={`inline-block rounded-full bg-cream px-2 py-0.5 text-sm font-semibold ${label === "AVAILABLE" ? "text-leaf" : "text-danger"}`}>{OFFER_LABEL[label]}</span>
            {plan.description && <p className="pt-1 text-ink-soft">{plan.description}</p>}
          </div>
        </section>

        <Panel title="Plan">
          <fieldset>
            <legend className="sr-only">Billing period</legend>
            <div className="flex flex-wrap gap-2">
              {plan.prices.map((price) => (
                <Chip key={price.period} type="radio" name="period" checked={price.period === period} onChange={() => setPeriod(price.period)}>
                  {planPriceLabel(price)}
                </Chip>
              ))}
            </div>
          </fieldset>
          <p className="mt-2 text-sm text-muted">Usually {formatINR(plan.product.regularPrice)} each in the shop.</p>
        </Panel>

        <Panel title="Delivery days">
          <fieldset>
            <legend className="sr-only">Delivery days</legend>
            <div className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={weekdays === EVERY_DAY} onClick={() => setWeekdays(EVERY_DAY)} className="inline-flex min-h-11 items-center rounded-full border border-dashed border-awning px-4 font-semibold text-awning-deep hover:bg-cream aria-pressed:border-solid aria-pressed:bg-cream">
                Every day
              </button>
              <button type="button" aria-pressed={weekdays === WEEKDAYS_ONLY} onClick={() => setWeekdays(WEEKDAYS_ONLY)} className="inline-flex min-h-11 items-center rounded-full border border-dashed border-awning px-4 font-semibold text-awning-deep hover:bg-cream aria-pressed:border-solid aria-pressed:bg-cream">
                Weekdays
              </button>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {WEEKDAYS.map((day) => (
                <Chip key={day.name} type="checkbox" name="weekday" checked={hasWeekday(weekdays, day.bit)} onChange={() => setWeekdays((mask) => toggleWeekday(mask, day.bit))}>
                  {day.name}
                </Chip>
              ))}
            </div>
          </fieldset>
          {weekdays === 0 && (
            <p role="alert" className="mt-2 text-sm font-medium text-danger">
              Pick at least one day
            </p>
          )}
        </Panel>

        <Panel title="Starts on">
          <fieldset>
            <legend className="sr-only">First delivery</legend>
            <div className="flex flex-wrap gap-2">
              {upcomingDates(firstDay, 14).map((date) => (
                <Chip key={date} type="radio" name="start" checked={date === startDate} onChange={() => setStartDate(date)}>
                  {formatDay(date)}
                </Chip>
              ))}
            </div>
          </fieldset>
        </Panel>

        {plan.slots.length > 0 && (
          <Panel title="Time slot">
            <fieldset>
              <legend className="sr-only">Time slot</legend>
              <div className="flex flex-wrap gap-2">
                {plan.slots.map((value) => (
                  <Chip key={value} type="radio" name="slot" checked={slot === value} onChange={() => setSlot(value)}>
                    {value}
                  </Chip>
                ))}
              </div>
            </fieldset>
          </Panel>
        )}

        <Panel title="Quantity" right={<QuantityStepper label="Quantity per delivery" value={quantity} max={20} onChange={setQuantity} />}>
          <p className="text-sm text-muted">
            {quantity * plan.quantityPerDelivery} × {plan.product.variantLabel} each delivery
          </p>
        </Panel>

        {q && (
          <Panel title="Skip dates (optional)">
            <fieldset>
              <legend className="mb-2 text-sm text-muted">Tick a date you don&apos;t need a delivery. You can also skip or pause later.</legend>
              <div className="flex flex-wrap gap-2">
                {scheduleDates(q.schedule).map((date) => (
                  <Chip key={date} type="checkbox" name="skip" checked={skipDates.includes(date)} onChange={() => toggleSkip(date)} label={`Skip ${formatDay(date)}`}>
                    {skipDates.includes(date) ? `${formatDay(date)} · skip` : formatDay(date)}
                  </Chip>
                ))}
              </div>
            </fieldset>
          </Panel>
        )}

        <Panel title="Payment">
          <fieldset className="space-y-2">
            <legend className="sr-only">How you pay</legend>
            {PAYMENT_PLANS.map((option) => (
              <Choice key={option.value} name="payment-plan" checked={paymentPlan === option.value} onChange={() => setPaymentPlan(option.value)} label={option.label} description={option.description} />
            ))}
          </fieldset>
          <p className="mt-2 text-sm text-muted">Pay the shop in cash or UPI; you get a receipt for every payment.</p>
        </Panel>

        {signedIn && (
          <Panel
            title="Deliver to"
            right={
              <Link href={addAddressHref} className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2 font-semibold text-awning-deep hover:underline">
                <MapPin aria-hidden className="size-4" /> Add new
              </Link>
            }
          >
            {addresses.isPending ? (
              <div role="status" aria-busy="true" aria-label="Loading addresses" className="h-14 animate-pulse rounded-xl bg-cream" />
            ) : addresses.data?.length ? (
              <fieldset className="space-y-2">
                <legend className="sr-only">Delivery address</legend>
                {addresses.data.map((a) => (
                  <Choice key={a.id} name="address" checked={a.id === address?.id} onChange={() => setAddressId(a.id)} label={a.name} description={`${a.line1}, ${a.city} ${a.pincode}`} />
                ))}
              </fieldset>
            ) : (
              <p className="text-ink-soft">Add an address to subscribe.</p>
            )}
          </Panel>
        )}
      </div>

      <div className="space-y-3 lg:sticky lg:top-36">
        <Panel title="Price breakdown">
          {!signedIn ? (
            <p className="text-ink-soft">Sign in to see the exact price for your dates.</p>
          ) : weekdays === 0 ? (
            <p className="text-ink-soft">Pick at least one delivery day.</p>
          ) : quote.isError ? (
            <p role="alert" className="text-danger">
              {errorMessage(quote.error)}
            </p>
          ) : !q ? (
            <p aria-busy="true" className="flex items-center gap-2 text-ink-soft">
              <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> Working out your price…
            </p>
          ) : (
            <dl aria-busy={quote.isFetching} className="space-y-1.5">
              <div className="flex justify-between gap-3">
                <dt className="text-ink-soft">Deliveries</dt>
                <dd>
                  {q.breakdown.deliveries}, {formatDay(q.schedule.startDate)} to {formatDay(q.schedule.endDate)}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-soft">Goods ({formatINR(q.breakdown.perDelivery.goods)} each)</dt>
                <dd>{formatINR(q.breakdown.goodsTotal)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-soft">Delivery</dt>
                <dd className={q.breakdown.deliveryTotal ? "" : "font-semibold text-leaf"}>{q.breakdown.deliveryTotal ? formatINR(q.breakdown.deliveryTotal) : "Free"}</dd>
              </div>
              <div className="flex justify-between gap-3 border-t-2 border-dashed border-line pt-2">
                <dt className="font-display text-lg font-bold">Total for the period</dt>
                <dd className="font-display text-lg font-bold">{formatINR(q.breakdown.total)}</dd>
              </div>
              {showInstalments(q.instalments.length, paymentPlan) &&
                q.instalments.map((instalment) => (
                  <div key={instalment.sequence} className="flex justify-between gap-3 text-sm text-muted">
                    <dt>
                      Instalment {instalment.sequence}, due {formatDay(instalment.dueDate)}
                    </dt>
                    <dd>{formatINR(instalment.amount)}</dd>
                  </div>
                ))}
            </dl>
          )}
        </Panel>
        <button type="button" onClick={submit} disabled={!canSubscribe || (signedIn && !quoteReady) || subscribe.isPending} aria-busy={subscribe.isPending} className={`${buttonPrimary} w-full`}>
          {subscribe.isPending ? "Subscribing…" : buttonLabel}
        </button>
        {!signedIn && canSubscribe && <p className="text-center text-sm text-muted">You&apos;ll sign in first, then come straight back here.</p>}
      </div>
    </div>
  );
}
