"use client";

import { BadgeIndianRupee } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useStartMembershipPurchase } from "@/hooks/use-memberships";
import { errorMessage } from "@/lib/api-error";
import { membershipOffer } from "@/lib/membership";
import type { MembershipPlanOffer } from "@/lib/types";

/**
 * Memberships a shop sells, for the shop page. Choosing one starts a purchase and opens its
 * payment page; guests sign in first and come back here to choose again.
 * Owns its mutation so the server-rendered shop page only passes data.
 */
export function MembershipPlans({ plans, shopName }: { plans: readonly MembershipPlanOffer[]; shopName: string }) {
  const router = useRouter();
  const { guard } = useRequireAuth();
  const start = useStartMembershipPurchase();
  if (plans.length === 0) return null;
  const busyId = start.isPending ? start.variables : null;

  const buy = (plan: MembershipPlanOffer) =>
    guard(() =>
      start.mutate(plan.id, {
        onSuccess: (purchase) => router.push(`/membership/${purchase.id}`),
        onError: (error) => toast.error("Couldn't start the membership", { description: errorMessage(error) }),
      }),
    );

  return (
    <section aria-labelledby="membership-plans-title" className="space-y-3">
      <div>
        <h2 id="membership-plans-title" className="font-display text-2xl font-bold">
          Shop membership
        </h2>
        <p className="text-ink-soft">Pay once, spend it at {shopName}.</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {plans.map((plan) => {
          const offer = membershipOffer(plan);
          const busy = busyId === plan.id;
          return (
            <li key={plan.id}>
              <button
                type="button"
                onClick={() => buy(plan)}
                disabled={busyId !== null}
                aria-busy={busy}
                aria-label={`Buy the ${plan.name} membership: ${offer.headline}`}
                className="flex h-full w-full flex-col gap-1 rounded-2xl border-2 border-wood-light bg-cream p-4 text-left hover:border-wood-dark disabled:opacity-70"
              >
                <span className="flex items-center gap-2 font-semibold">
                  <BadgeIndianRupee aria-hidden className="size-5 text-wood" />
                  {plan.name}
                </span>
                <span className="font-display text-xl font-bold">{offer.headline}</span>
                {offer.bonusLine && <span className="text-sm text-ink-soft">{offer.bonusLine}</span>}
                <span className="mt-2 font-semibold text-awning-deep">{busy ? "Opening…" : "Buy this membership"}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-muted">
        Pay the shop by UPI; the shop starts your membership once it sees the money. Your deposit is yours and refundable at the shop. The bonus pays up to 10% of each bill. You can also join at the shop
        counter.
      </p>
    </section>
  );
}
