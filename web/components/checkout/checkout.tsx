"use client";

import { MapPin, Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { TurnstileWidget, useBotCheck } from "@/components/auth/turnstile-widget";
import { PayBar, payButtonClass } from "@/components/cart/pay-bar";
import { PriceDetails } from "@/components/cart/price-details";
import { SavingsOptions } from "@/components/cart/savings-options";
import { ErrorBoard } from "@/components/ui/error-board";
import { useAddresses, useSettings } from "@/hooks/use-account";
import { usePlaceOrder, useQuote, type CheckoutInput } from "@/hooks/use-cart";
import { errorMessage } from "@/lib/api-error";
import { tierBreakdown } from "@/lib/batch-pricing";
import { variantLabel } from "@/lib/variant";
import { isPrepaidOnly, isShopUnavailable, priceChange } from "@/lib/cart-conflict";
import { orderSuccessHref } from "@/lib/checkout";
import { formatINR } from "@/lib/format";
import { checkoutMethods, payLaterNote } from "@/lib/payment-methods";
import { ruleText } from "@/lib/returns";
import type { Address, PaymentMethod, Shop } from "@/lib/types";

type Fulfilment = "DELIVERY" | "PICKUP";
type Problem = { message: string; cartLink?: boolean } | null;

function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section aria-label={title} className="rounded-xl border border-line bg-surface p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-bold text-ink">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Choice({ name, checked, onChange, label, description }: { name: string; checked: boolean; onChange: () => void; label: string; description?: string }) {
  return (
    <label className="flex min-h-14 items-center gap-3 rounded-xl border border-line px-3 py-2 has-[:checked]:border-awning has-[:checked]:bg-cream has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-awning">
      <input type="radio" name={name} checked={checked} onChange={onChange} className="size-6 shrink-0 accent-awning" />
      <span>
        <span className="block font-semibold">{label}</span>
        {description && <span className="block text-sm text-ink-soft">{description}</span>}
      </span>
    </label>
  );
}

/** Why this shop can't take the order right now, in the shopper's words. */
export function shopUnavailableMessage(shop: Shop | null, pickup: boolean): string {
  const name = shop?.vendorName ?? "This shop";
  if (shop && !shop.isOpen) return shop.statusMessage ? `${name} is closed: ${shop.statusMessage}` : `${name} is closed right now.`;
  return pickup ? `${name} can't take this order right now.` : `${name} doesn't deliver to this address. Pick it up, or choose a nearer shop.`;
}

function addressLine(address: Address): string {
  return [address.line1, address.line2, address.landmark, `${address.city}, ${address.state} ${address.pincode}`].filter(Boolean).join(", ");
}

/** The app's checkout: same choices, same server quote, same refusal handling. */
export function Checkout() {
  const params = useSearchParams();
  const router = useRouter();
  const [coupon, setCoupon] = useState(params.get("coupon") || undefined);
  const [useCoins, setUseCoins] = useState(params.get("useCoins") === "1");
  const [useMembership, setUseMembership] = useState(true);
  const [addressId, setAddressId] = useState<string>();
  const [payment, setPayment] = useState<PaymentMethod>();
  const [note, setNote] = useState("");
  const [fulfilment, setFulfilment] = useState<Fulfilment>("DELIVERY");
  const [problem, setProblem] = useState<Problem>(null);
  const pickup = fulfilment === "PICKUP";

  // "Buy now" checks out a single item without touching the basket.
  const variantId = params.get("variantId");
  const items = variantId ? [{ variantId, quantity: Math.max(1, Number(params.get("quantity")) || 1) }] : undefined;
  const branchId = items ? params.get("branchId") || undefined : undefined;
  const here = `/checkout${params.toString() ? `?${params.toString()}` : ""}`;

  const addresses = useAddresses();
  const address = addresses.data?.find((a) => a.id === addressId) ?? addresses.data?.find((a) => a.isDefault) ?? addresses.data?.[0];
  const input: CheckoutInput = { couponCode: coupon, useCoins: useCoins || undefined, useMembership: useMembership || undefined, items, branchId, fulfilment };
  // The quote is priced for the chosen address, so the delivery fee matches what the order will charge.
  const quote = useQuote({ ...input, addressId: pickup ? undefined : address?.id }, !addresses.isPending);
  const settings = useSettings();
  const place = usePlaceOrder();
  const botCheck = useBotCheck();

  if (addresses.isPending || quote.isPending) return <div role="status" aria-busy="true" aria-label="Preparing checkout" className="h-96 animate-pulse rounded-xl bg-cream" />;
  if (quote.isError) return <ErrorBoard title="We couldn't price your order" message={errorMessage(quote.error)} action={{ href: "/cart", label: "Back to basket" }} />;

  const data = quote.data;
  const payLater = data.payLater ?? null;
  const methods = checkoutMethods({ pickup, payLater, codEnabled: settings.data?.codEnabled !== false, upiOnDeliveryEnabled: settings.data?.upiOnDeliveryEnabled !== false, upiToShop: data.upiToShop !== false });
  // A method chosen for the other fulfilment no longer applies.
  const method = payment && methods.some((m) => m.value === payment) ? payment : methods[0]?.value;
  const membership = data.membership && data.membership.available > 0 ? data.membership : null;
  const unavailable = data.items.some((line) => !line.available);
  // The server would refuse the order (SHOP_UNAVAILABLE); say so now and offer the way out.
  const shopBlocked = data.deliverable === false;
  // While a new choice (pickup, address, coupon) is being priced the old quote stays on screen;
  // placing the order then would send the old total and be refused as a price change.
  const repricing = quote.isPlaceholderData;
  const ready = (pickup || !!address) && !!method && !unavailable && !shopBlocked && data.items.length > 0 && !repricing;
  const productSlug = data.items[0]?.product.slug;
  const toPay = data.membership?.used ? data.membership.toPay : data.summary.payable;

  const submit = () => {
    if (!ready || !method) return;
    setProblem(null);
    const shown = data.summary.payable;
    place.mutate(
      {
        ...input,
        couponCode: data.summary.couponError ? undefined : coupon,
        addressId: pickup ? undefined : address?.id,
        paymentMethod: method,
        note: note.trim() || undefined,
        // The server refuses the order if its total is not the one on screen.
        expectedPayable: shown,
        botToken: botCheck.take(),
      },
      {
        onSuccess: (order) => router.replace(orderSuccessHref(order, method)),
        onError: (error) => {
          const changed = priceChange(error);
          if (changed) {
            quote.refetch();
            const now = changed.payable !== null ? ` Your total is now ${formatINR(changed.payable)} (was ${formatINR(shown)}).` : "";
            return setProblem({ message: `Prices changed while you were checking out.${now} Check the price details and place the order again.` });
          }
          if (isPrepaidOnly(error)) {
            quote.refetch();
            return setProblem({ message: errorMessage(error) });
          }
          if (isShopUnavailable(error)) return setProblem({ message: `${errorMessage(error)} Go back to your basket to switch to another shop.`, cartLink: true });
          setProblem({ message: errorMessage(error) });
        },
      },
    );
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <div className="space-y-4">
        <Section title="How do you want it?">
          <div className="grid gap-2 sm:grid-cols-2">
            <Choice name="fulfilment" checked={!pickup} onChange={() => setFulfilment("DELIVERY")} label="Delivery" description="A delivery partner brings it to you" />
            <Choice name="fulfilment" checked={pickup} onChange={() => setFulfilment("PICKUP")} label="Pickup at the shop" description="Collect it yourself. No delivery fee" />
          </div>
        </Section>

        {!pickup && (
          <Section
            title="Deliver to"
            action={
              addresses.data && addresses.data.length > 0 ? (
                <Link href={`/account/addresses/new?next=${encodeURIComponent(here)}`} className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2 font-semibold text-awning hover:underline">
                  <Plus aria-hidden className="size-4" /> Add new
                </Link>
              ) : null
            }
          >
            {addresses.data && addresses.data.length > 0 ? (
              <fieldset className="space-y-2">
                <legend className="sr-only">Delivery address</legend>
                {addresses.data.map((a) => (
                  <Choice
                    key={a.id}
                    name="address"
                    checked={a.id === address?.id}
                    onChange={() => setAddressId(a.id)}
                    label={`${a.name} · ${a.type.charAt(0)}${a.type.slice(1).toLowerCase()}${a.isDefault ? " · Default" : ""}`}
                    description={addressLine(a)}
                  />
                ))}
              </fieldset>
            ) : (
              <Link href={`/account/addresses/new?next=${encodeURIComponent(here)}`} className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-dashed border-awning font-semibold text-awning hover:bg-cream">
                <MapPin aria-hidden className="size-5" /> Add a delivery address
              </Link>
            )}
          </Section>
        )}

        <Section title={`Items (${data.summary.itemCount})`}>
          <ul className="divide-y divide-line">
            {data.items.map((line) => (
              <li key={line.id} className="flex items-center gap-3 py-2">
                <span className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-page">
                  {line.product.imageUrl && <Image src={line.product.imageUrl} alt="" fill sizes="56px" className="object-contain p-1" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{line.product.name}</span>
                  <span className="block text-sm text-muted">
                    {variantLabel(line.variant.label) ? `${variantLabel(line.variant.label)} · ` : ""}Qty {line.quantity}
                  </span>
                  {tierBreakdown(line.tiers) && <span className="block text-sm text-muted">{tierBreakdown(line.tiers)}</span>}
                  {line.returns && <span className="block text-sm text-muted">{ruleText(line.returns)}</span>}
                  {!line.available && <span className="block text-sm font-semibold text-danger">{line.unavailableReason ?? "Unavailable"}</span>}
                </span>
                <span className="font-semibold">{formatINR(line.lineTotal)}</span>
              </li>
            ))}
          </ul>
        </Section>

        {membership && (
          <Section title="Your membership">
            <label className="flex items-center gap-3">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{membership.planName}</span>
                <span className="block text-sm text-ink-soft">
                  {formatINR(membership.depositBalance)} deposit{membership.bonusBalance ? ` + ${formatINR(membership.bonusBalance)} bonus` : ""}. Pays up to {formatINR(membership.available)} here.
                </span>
              </span>
              <input type="checkbox" role="switch" checked={useMembership} onChange={(e) => setUseMembership(e.target.checked)} aria-label="Pay from membership" className="size-6 accent-awning" />
            </label>
          </Section>
        )}

        <Section title="Payment">
          {payLater && <p className="mb-3 rounded-xl bg-page px-3 py-2 text-ink-soft">{payLaterNote(payLater)}</p>}
          {methods.length > 0 ? (
            <fieldset className="space-y-2">
              <legend className="sr-only">Payment method</legend>
              {methods.map((m) => (
                <Choice key={m.value} name="payment" checked={method === m.value} onChange={() => setPayment(m.value)} label={m.label} description={m.description} />
              ))}
            </fieldset>
          ) : (
            <p className="text-danger">The store isn&apos;t accepting orders right now.</p>
          )}
        </Section>

        <section className="rounded-xl border border-line bg-surface p-4">
          <label htmlFor="order-note" className="font-display text-lg font-bold text-ink">
            {pickup ? "Note for the shop" : "Delivery note"} <span className="font-sans text-sm font-normal text-muted">(optional)</span>
          </label>
          <textarea
            id="order-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={200}
            rows={2}
            placeholder="E.g. ring the bell twice"
            className="mt-2 w-full rounded-xl border border-line bg-page px-3 py-2 focus:border-awning"
          />
        </section>
      </div>

      <aside aria-label="Order summary" className="space-y-3 lg:sticky lg:top-36">
        {shopBlocked && (
          <div role="alert" className="rounded-xl border border-danger bg-surface p-4 text-danger">
            <p className="font-semibold">{shopUnavailableMessage(data.shop ?? null, pickup)}</p>
            {items ? (
              productSlug && (
                <Link href={`/product/${productSlug}`} className="mt-2 inline-flex min-h-11 items-center font-semibold underline">
                  Choose another shop
                </Link>
              )
            ) : (
              <Link href="/cart" className="mt-2 inline-flex min-h-11 items-center font-semibold underline">
                Switch shop in your basket
              </Link>
            )}
          </div>
        )}
        <SavingsOptions summary={data.summary} coupon={coupon} useCoins={useCoins} onCoupon={setCoupon} onToggleCoins={setUseCoins} />
        <PriceDetails summary={data.summary} toPay={data.membership?.used ? { label: "To pay after membership", amount: data.membership.toPay } : undefined} />
        {problem && (
          <div role="alert" className="rounded-xl border border-danger bg-surface p-4 text-danger">
            <p className="font-semibold">{problem.message}</p>
            {problem.cartLink && (
              <Link href="/cart" className="mt-2 inline-flex min-h-11 items-center font-semibold underline">
                Open basket
              </Link>
            )}
          </div>
        )}
        <TurnstileWidget action="checkout" {...botCheck.widget} />
        <PayBar payable={toPay} savings={data.summary.totalSavings}>
          <button type="button" onClick={submit} disabled={!ready || place.isPending} aria-busy={place.isPending || repricing} className={payButtonClass}>
            {place.isPending ? "Placing…" : repricing ? "Updating price…" : "Place order"}
          </button>
        </PayBar>
        {!pickup && !address && <p className="text-sm text-danger">Add a delivery address to place the order.</p>}
      </aside>
    </div>
  );
}
