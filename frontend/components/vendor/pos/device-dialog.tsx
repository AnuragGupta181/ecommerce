"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";

/** Each billing laptop gets its own short name, so bills made offline on two counters never share a number. */
export function DeviceDialog({ open, pending, onSave }: { open: boolean; pending: boolean; onSave: (series: string) => void }) {
  const [series, setSeries] = useState("C1");
  const valid = /^[A-Z0-9]{1,4}$/.test(series);
  return (
    <Modal
      open={open}
      onClose={() => undefined}
      title="Name this counter"
      footer={
        <Button pending={pending} disabled={!valid} onClick={() => onSave(series)}>
          Use {series || "…"}
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-ink-700">Give every laptop that bills a different name, like C1 at the front counter and C2 at the back. Bills made without internet are numbered with it.</p>
        <Field label="Counter name" htmlFor="device-series" hint="1 to 4 letters or digits">
          <Input id="device-series" autoFocus value={series} onChange={(event) => setSeries(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4))} />
        </Field>
      </div>
    </Modal>
  );
}
