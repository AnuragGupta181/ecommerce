"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";

type Result<T> = { ok: true; data: T } | { ok: false; message: string; code?: string; fieldErrors?: Record<string, string> };

/**
 * Runs a counter action; when the server says it needs the owner (PIN_REQUIRED), asks for the
 * owner's PIN and runs it again with it. Owners never see the prompt.
 */
export function useOwnerPin() {
  const [ask, setAsk] = useState<{ message: string; retry: (pin: string) => void } | null>(null);
  const [pin, setPin] = useState("");

  async function run<T>(action: (pin?: string) => Promise<Result<T>>, onDone: (data: T) => void, pinGiven?: string): Promise<void> {
    const result = await action(pinGiven);
    if (result.ok) {
      setAsk(null);
      onDone(result.data);
      return;
    }
    if (result.code === "PIN_REQUIRED") {
      setPin("");
      setAsk({ message: result.message, retry: (entered) => void run(action, onDone, entered) });
      return;
    }
    toast.error(result.message);
  }

  /** For flows that handle their own result: ask, then call `retry` with the PIN. */
  function request(message: string, retry: (pin: string) => void) {
    setPin("");
    setAsk({ message, retry });
  }

  const dialog = (
    <Modal open={ask !== null} onClose={() => setAsk(null)} title="Owner's PIN">
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          ask?.retry(pin);
        }}
      >
        <p className="text-ink-700">{ask?.message}. Ask the owner to enter the PIN.</p>
        <Field label="PIN" htmlFor="owner-pin">
          <Input id="owner-pin" type="password" inputMode="numeric" autoFocus autoComplete="off" value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))} className="text-lg tracking-widest" />
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setAsk(null)}>
            Cancel
          </Button>
          <Button type="submit" disabled={pin.length < 4}>
            Approve
          </Button>
        </div>
      </form>
    </Modal>
  );

  return { run, request, close: () => setAsk(null), dialog };
}
