"use client";

import { useState } from "react";
import { clearCodBlock, resolveCustomerReport, setDefaulter } from "@/app/(dashboard)/customers/actions";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import type { CustomerRisk } from "@/lib/types";
import { useAction } from "@/lib/use-action";

/** Admin: flag or clear a defaulter (prepaid only on every shop), or lift the automatic COD pause. */
export function DefaulterControls({ id, risk }: { id: string; risk: CustomerRisk }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const flag = useAction();

  return (
    <div className="flex flex-wrap gap-2">
      {risk.isDefaulter ? (
        <ConfirmAction
          size="md"
          variant="outline"
          label="Clear defaulter"
          title="Clear the defaulter flag?"
          description="Cash on delivery comes back unless their recent cancels still pause it."
          confirmLabel="Clear"
          success="Defaulter flag cleared"
          action={() => setDefaulter(id, false)}
        />
      ) : (
        <Button variant="danger" onClick={() => setOpen(true)}>
          Mark defaulter
        </Button>
      )}
      {risk.payLater?.reason === "CANCELS" ? (
        <ConfirmAction
          size="md"
          variant="outline"
          label="Allow COD now"
          title="Lift the COD pause early?"
          description="Use this when the customer explained their cancels. A new cancel can pause it again."
          confirmLabel="Allow COD"
          success="Cash on delivery is back on"
          action={() => clearCodBlock(id)}
        />
      ) : null}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Mark as defaulter"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              pending={flag.pending}
              disabled={reason.trim().length < 3}
              onClick={() => flag.run(() => setDefaulter(id, true, reason), { success: "Marked as defaulter", onSuccess: () => setOpen(false) })}
            >
              Mark defaulter
            </Button>
          </>
        }
      >
        <p className="mb-4 text-ink-700">They can still sign in and order, but every shop asks them to pay by UPI first. Nothing else changes.</p>
        <Field label="Reason" htmlFor="defaulter-reason" error={flag.fieldErrors.reason}>
          <Input id="defaulter-reason" value={reason} placeholder="Refused five COD orders across shops" onChange={(event) => setReason(event.target.value)} />
        </Field>
      </Modal>
    </div>
  );
}

/** Admin: close a shop's report, optionally marking the customer a defaulter. */
export function ResolveReport({ id, isDefaulter }: { id: string; isDefaulter: boolean }) {
  const [open, setOpen] = useState(false);
  const [resolution, setResolution] = useState("");
  const resolve = useAction();
  const send = (markDefaulter: boolean) =>
    resolve.run(() => resolveCustomerReport(id, resolution, markDefaulter), { success: markDefaulter ? "Marked as defaulter" : "Report closed", onSuccess: () => setOpen(false) });

  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        Resolve
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Resolve report"
        footer={
          <>
            <Button variant="outline" pending={resolve.pending} disabled={resolution.trim().length < 3} onClick={() => send(false)}>
              Close, no action
            </Button>
            {!isDefaulter ? (
              <Button variant="danger" pending={resolve.pending} disabled={resolution.trim().length < 3} onClick={() => send(true)}>
                Mark defaulter
              </Button>
            ) : null}
          </>
        }
      >
        <Field label="What you found" htmlFor="report-resolution" error={resolve.fieldErrors.resolution}>
          <Input id="report-resolution" value={resolution} onChange={(event) => setResolution(event.target.value)} />
        </Field>
      </Modal>
    </>
  );
}
