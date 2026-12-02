import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PlanSubscribe } from "@/components/subscriptions/plan-subscribe";
import { ErrorBoard } from "@/components/ui/error-board";
import { ApiError } from "@/lib/api-error";
import { backend } from "@/lib/server/backend";
import { todayInIndia } from "@/lib/subscriptions";
import type { Plan } from "@/lib/types";
import { addDays } from "@/lib/weekdays";

async function loadPlan(id: string): Promise<Plan | null> {
  try {
    return await backend.get<Plan>(`/plans/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function generateMetadata({ params }: PageProps<"/plans/[id]">): Promise<Metadata> {
  const plan = await loadPlan((await params).id).catch(() => null);
  return plan ? { title: plan.name, description: plan.description || `Daily delivery from ${plan.shop.vendorName}.` } : { title: "Daily essentials" };
}

async function PlanBody({ params }: { params: PageProps<"/plans/[id]">["params"] }) {
  const { id } = await params;
  let plan: Plan | null;
  try {
    plan = await loadPlan(id);
  } catch (error) {
    return <ErrorBoard title="This stall is busy" message={error instanceof ApiError ? error.message : "We couldn't load this plan. Please try again."} />;
  }
  if (!plan) notFound();
  // The first delivery can be tomorrow at the earliest (the backend's rule, in IST). Read the
  // clock only at request time and pass it down, so server and browser render the same dates.
  await connection();
  const firstDay = addDays(todayInIndia(new Date()), 1);
  return <PlanSubscribe plan={plan} firstDay={firstDay} />;
}

function PlanSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading plan" className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="space-y-4">
        <div className="h-40 animate-pulse rounded-xl bg-cream" />
        <div className="h-28 animate-pulse rounded-xl bg-cream" />
        <div className="h-28 animate-pulse rounded-xl bg-cream" />
      </div>
      <div className="h-64 animate-pulse rounded-xl bg-cream" />
    </div>
  );
}

/** Public like a product page: guests see the plan and sign in only to subscribe. */
export default function PlanPage({ params }: PageProps<"/plans/[id]">) {
  return (
    <Suspense fallback={<PlanSkeleton />}>
      <PlanBody params={params} />
    </Suspense>
  );
}
