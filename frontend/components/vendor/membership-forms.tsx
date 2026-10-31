"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { refundMembership, saveMembershipPlan, sellMembership } from "@/app/vendor/(portal)/memberships/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { formatINR, paiseToRupees, rupeesToPaise } from "@/lib/format";
import type { MembershipPlan } from "@/lib/types";
import { useAction } from "@/lib/use-action";

type Branch = { id: string; name: string };

/** Owner: a plan such as "Gold: pay ₹10,000, get ₹1,000 bonus for a year". */
export function PlanButton({ plan }: { plan?: MembershipPlan }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(plan?.name ?? "");
  const [deposit, setDeposit] = useState(plan ? paiseToRupees(plan.deposit) : "");
  const [bonus, setBonus] = useState(plan ? paiseToRupees(plan.bonus) : "");
  const [days, setDays] = useState(String(plan?.durationDays ?? 365));
  const [active, setActive] = useState(plan?.isActive ?? true);
  const save = useAction();

  return (
    <>
      <Button size="sm" variant={plan ? "outline" : "primary"} onClick={() => setOpen(true)}>
        {plan ? "Edit" : "New plan"}
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={plan ? `Edit ${plan.name}` : "New membership plan"}
        footer={
          <Button
            pending={save.pending}
            onClick={() =>
              save.run(() => saveMembershipPlan(plan?.id ?? null, { name, deposit: rupeesToPaise(deposit || "0"), bonus: rupeesToPaise(bonus || "0"), durationDays: Number(days) || 365, isActive: active }), {
                success: "Plan saved",
                onSuccess: () => setOpen(false),
              })
            }
          >
            Save plan
          </Button>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="plan-name" error={save.fieldErrors.name}>
            <Input id="plan-name" value={name} placeholder="Gold" onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="Valid for (days)" htmlFor="plan-days" error={save.fieldErrors.durationDays}>
            <Input id="plan-days" inputMode="numeric" value={days} onChange={(event) => setDays(event.target.value.replace(/\D/g, ""))} />
          </Field>
          <Field label="Customer pays (₹)" htmlFor="plan-deposit" hint="Their money: never expires, refundable" error={save.fieldErrors.deposit}>
            <Input id="plan-deposit" inputMode="decimal" value={deposit} placeholder="10000" onChange={(event) => setDeposit(event.target.value)} />
          </Field>
          <Field label="Your bonus (₹)" htmlFor="plan-bonus" hint="Expires with the plan; pays at most 10% of a bill" error={save.fieldErrors.bonus}>
            <Input id="plan-bonus" inputMode="decimal" value={bonus} placeholder="1000" onChange={(event) => setBonus(event.target.value)} />
          </Field>
          {plan ? (
            <label className="flex items-center gap-2 text-ink-700 sm:col-span-2">
              <input type="checkbox" className="size-4 accent-brand-600" checked={active} onChange={(event) => setActive(event.target.checked)} />
              On sale (members who bought it keep their balance either way)
            </label>
          ) : null}
        </div>
      </Modal>
    </>
  );
}

/** Sell or renew a membership at the counter: the money comes in cash or UPI now. */
export function SellMembershipButton({ plans, branches }: { plans: MembershipPlan[]; branches: Branch[] }) {
  const router = useRouter();
  const onSale = plans.filter((plan) => plan.isActive);
  const [open, setOpen] = useState(false);
  const [planId, setPlanId] = useState(onSale[0]?.id ?? "");
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [mode, setMode] = useState<"CASH" | "UPI">("CASH");
  const [reference, setReference] = useState("");
  const sell = useAction();
  const plan = onSale.find((option) => option.id === planId);

  return (
    <>
      <Button disabled={onSale.length === 0} onClick={() => setOpen(true)}>
        Sell membership
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Sell membership"
        footer={
          <Button
            pending={sell.pending}
            disabled={!plan || phone.replace(/\D/g, "").length < 10}
            onClick={() =>
              sell.run(() => sellMembership({ planId, phone, name, mode, reference, branchId }), {
                success: "Membership active. The customer gets a WhatsApp message.",
                onSuccess: (membership) => {
                  setOpen(false);
                  router.push(`/vendor/memberships/${membership.id}`);
                },
              })
            }
          >
            {plan ? `${formatINR(plan.deposit)} received` : "Sell"}
          </Button>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Plan" htmlFor="sell-plan">
            <Select id="sell-plan" value={planId} onChange={(event) => setPlanId(event.target.value)}>
              {onSale.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}: {formatINR(option.deposit)} + {formatINR(option.bonus)} bonus
                </option>
              ))}
            </Select>
          </Field>
          {branches.length > 1 ? (
            <Field label="Counter" htmlFor="sell-branch">
              <Select id="sell-branch" value={branchId} onChange={(event) => setBranchId(event.target.value)}>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          <Field label="Customer phone" htmlFor="sell-phone" hint="Already a member? This renews it." error={sell.fieldErrors.phone}>
            <Input id="sell-phone" inputMode="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />
          </Field>
          <Field label="Name (optional)" htmlFor="sell-name">
            <Input id="sell-name" value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="Paid by" htmlFor="sell-mode">
            <Select id="sell-mode" value={mode} onChange={(event) => setMode(event.target.value as "CASH" | "UPI")}>
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
            </Select>
          </Field>
          {mode === "UPI" ? (
            <Field label="UPI reference (optional)" htmlFor="sell-ref">
              <Input id="sell-ref" value={reference} onChange={(event) => setReference(event.target.value)} />
            </Field>
          ) : null}
        </div>
      </Modal>
    </>
  );
}

/** Pay the deposit back and close; staff need the owner's PIN. */
export function RefundMembershipButton({ id, deposit, bonus, branches }: { id: string; deposit: number; bonus: number; branches: Branch[] }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"CASH" | "UPI">("CASH");
  const [reference, setReference] = useState("");
  const [pin, setPin] = useState("");
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const refund = useAction();

  return (
    <>
      <Button variant="danger" onClick={() => setOpen(true)}>
        Refund and close
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Refund membership"
        footer={
          <Button variant="danger" pending={refund.pending} onClick={() => refund.run(() => refundMembership(id, { mode, reference, branchId, ownerPin: pin }), { success: "Deposit refunded, membership closed", onSuccess: () => setOpen(false) })}>
            Pay back {formatINR(deposit)}
          </Button>
        }
      >
        <p className="mb-4 text-ink-700">
          The customer gets {formatINR(deposit)} back{bonus ? ` and loses the ${formatINR(bonus)} bonus` : ""}. The membership closes.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Paid back by" htmlFor="refund-mode">
            <Select id="refund-mode" value={mode} onChange={(event) => setMode(event.target.value as "CASH" | "UPI")}>
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
            </Select>
          </Field>
          {branches.length > 1 ? (
            <Field label="Counter" htmlFor="refund-branch">
              <Select id="refund-branch" value={branchId} onChange={(event) => setBranchId(event.target.value)}>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          {mode === "UPI" ? (
            <Field label="UPI reference (optional)" htmlFor="refund-ref">
              <Input id="refund-ref" value={reference} onChange={(event) => setReference(event.target.value)} />
            </Field>
          ) : null}
          <Field label="Owner PIN (staff only)" htmlFor="refund-pin">
            <Input id="refund-pin" type="password" inputMode="numeric" value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, ""))} />
          </Field>
        </div>
      </Modal>
    </>
  );
}
