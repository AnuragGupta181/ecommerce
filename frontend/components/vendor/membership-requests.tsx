"use client";

import { useState } from "react";
import { confirmMembershipPurchase, rejectMembershipPurchase } from "@/app/vendor/(portal)/memberships/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { formatDateTime, formatINR } from "@/lib/format";
import type { MembershipPurchase } from "@/lib/types";
import { useAction } from "@/lib/use-action";

function RejectButton({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const { pending, fieldErrors, run } = useAction();
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        Not received
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Reject this request"
        footer={
          <Button variant="danger" pending={pending} disabled={reason.trim().length < 3} onClick={() => run(() => rejectMembershipPurchase(id, reason.trim()), { success: "Request rejected", onSuccess: () => setOpen(false) })}>
            Reject
          </Button>
        }
      >
        <p className="mb-4 text-ink-700">The customer is told. If they did pay, return their money yourself.</p>
        <Field label="Reason" htmlFor={`reject-${id}`} error={fieldErrors.reason}>
          <Input id={`reject-${id}`} value={reason} placeholder="Money not received" onChange={(event) => setReason(event.target.value)} />
        </Field>
      </Modal>
    </>
  );
}

/** Memberships customers paid for from the app. Confirming sells the plan to their phone, like at the counter. */
export function MembershipRequests({ requests }: { requests: MembershipPurchase[] }) {
  return (
    <ul className="flex flex-col divide-y divide-line">
      {requests.map((request) => (
        <li key={request.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
          <span>
            <span className="font-semibold">{request.customerName}</span> <span className="text-ink-500">{request.phone}</span>{" "}
            <Badge tone={request.status === "CLAIMED" ? "warning" : "neutral"}>{request.status === "CLAIMED" ? "Says paid" : "Not paid yet"}</Badge>
            <span className="block text-ink-700">
              {request.plan.name}: {formatINR(request.deposit)}
              {request.bonus ? ` + ${formatINR(request.bonus)} bonus` : ""}
              {request.reference ? ` · ref ${request.reference}` : ""}
            </span>
            <span className="block text-xs text-ink-500">{formatDateTime(request.claimedAt ?? request.createdAt)}</span>
          </span>
          {request.status === "CLAIMED" ? (
            <span className="flex gap-2">
              <ConfirmAction
                label="Money received"
                variant="primary"
                title="Confirm the payment"
                description={`Check that ${formatINR(request.deposit)} reached your UPI. This starts the ${request.plan.name} membership for ${request.phone}.`}
                confirmLabel="Start membership"
                success="Membership started"
                action={() => confirmMembershipPurchase(request.id)}
              />
              <RejectButton id={request.id} />
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
