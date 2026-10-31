"use client";

import { useState } from "react";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { formatDate } from "@/lib/format";
import type { CustomerRisk } from "@/lib/types";
import { useAction } from "@/lib/use-action";

type Result = { ok: true; data: unknown } | { ok: false; message: string; fieldErrors?: Record<string, string> };

const LEVEL: Record<CustomerRisk["level"], { tone: Tone; label: string }> = {
  NONE: { tone: "success", label: "Good record" },
  WATCH: { tone: "warning", label: "Watch" },
  COD_OFF: { tone: "danger", label: "COD off" },
  DEFAULTER: { tone: "danger", label: "Defaulter" },
};

/** One line on why: the cancels behind the badge, or the date pay-later comes back. */
export function riskLine(risk: CustomerRisk) {
  if (risk.isDefaulter) return `Prepaid only, marked by the admin${risk.defaulterReason ? `: ${risk.defaulterReason}` : ""}`;
  const counts = `${risk.strikes} cancel${risk.strikes === 1 ? "" : "s"}${risk.refusals ? `, ${risk.refusals} refused at the door` : ""} in ${risk.windowDays} days`;
  if (risk.payLater?.reason === "CANCELS" && risk.payLater.until) return `${counts}. Prepaid only until ${formatDate(risk.payLater.until)}`;
  return counts;
}

export function RiskBadge({ risk }: { risk: CustomerRisk }) {
  const level = LEVEL[risk.level];
  return <Badge tone={level.tone}>{level.label}</Badge>;
}

/** The customer's pay-later record, with the shop's own block and report when the shop is looking. */
export function CustomerRiskPanel({
  risk,
  onSetCodBlock,
  onReport,
}: {
  risk: CustomerRisk;
  onSetCodBlock?: (blocked: boolean, reason?: string) => Promise<Result>;
  onReport?: (reason: string) => Promise<Result>;
}) {
  const [dialog, setDialog] = useState<"block" | "report" | null>(null);
  const [reason, setReason] = useState("");
  const action = useAction();
  const close = () => {
    setDialog(null);
    setReason("");
  };

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <RiskBadge risk={risk} />
        {risk.shopBlock ? <Badge tone="danger">Prepaid only at your shop</Badge> : null}
      </div>
      <p className="text-xs text-ink-500">{riskLine(risk)}</p>
      {risk.shopBlock ? <p className="text-xs text-ink-500">Your reason: {risk.shopBlock.reason}</p> : null}
      {onSetCodBlock || onReport ? (
        <div className="flex flex-wrap gap-2">
          {onSetCodBlock ? (
            risk.shopBlock ? (
              <Button size="sm" variant="outline" pending={action.pending} onClick={() => action.run(() => onSetCodBlock(false), { success: "Cash on delivery is back on for this customer" })}>
                Allow COD again
              </Button>
            ) : (
              <Button size="sm" variant="outline" onClick={() => setDialog("block")}>
                Prepaid only at my shop
              </Button>
            )
          ) : null}
          {onReport ? (
            <Button size="sm" variant="outline" onClick={() => setDialog("report")}>
              Report to admin
            </Button>
          ) : null}
        </div>
      ) : null}

      <Modal
        open={dialog !== null}
        onClose={close}
        title={dialog === "block" ? "Prepaid only at your shop" : "Report this customer"}
        footer={
          <>
            <Button variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button
              variant="danger"
              pending={action.pending}
              disabled={reason.trim().length < 3}
              onClick={() => {
                const send = dialog === "block" ? onSetCodBlock && (() => onSetCodBlock(true, reason)) : onReport && (() => onReport(reason));
                if (send) action.run(send, { success: dialog === "block" ? "This customer now pays by UPI first at your shop" : "Sent to the admin", onSuccess: close });
              }}
            >
              {dialog === "block" ? "Turn COD off" : "Send report"}
            </Button>
          </>
        }
      >
        <p className="mb-4 text-ink-700">
          {dialog === "block"
            ? "The customer can still order from you, but must pay your UPI before you send it. Other shops are not affected."
            : "The admin looks at the customer's orders across all shops and decides if they become prepaid only everywhere."}
        </p>
        <Field label="Reason" htmlFor="risk-reason" error={action.fieldErrors.reason}>
          <Input id="risk-reason" value={reason} placeholder="Refused two COD orders at the door" onChange={(event) => setReason(event.target.value)} />
        </Field>
      </Modal>
    </div>
  );
}
