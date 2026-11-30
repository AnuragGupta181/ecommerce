"use client";

import { Settings2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Switch } from "@/components/ui/switch";
import { connectPrinter, connectScale, openDrawer, printDirect, readScale, saveHardware, supports, type HardwareSettings, type PrinterMode } from "@/lib/hardware";

/** This laptop's printer, cash drawer and scale. Kept per laptop; nothing goes to the server. */
export function HardwareDialog({ settings, onChange }: { settings: HardwareSettings; onChange: (settings: HardwareSettings) => void }) {
  const [open, setOpen] = useState(false);
  const can = typeof navigator === "undefined" ? { usb: false, serial: false } : supports();
  const update = (change: Partial<HardwareSettings>) => {
    const next = { ...settings, ...change };
    saveHardware(next);
    onChange(next);
  };
  const attempt = async (label: string, run: () => Promise<unknown>) => {
    try {
      await run();
      toast.success(label);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not reach the device");
    }
  };

  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)} aria-label="Counter hardware">
        <Settings2 size={14} /> Hardware
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Counter hardware">
        <div className="flex flex-col gap-4">
          {!can.usb && !can.serial ? <p className="text-danger">This browser cannot talk to USB or serial devices. Use Chrome or Edge on the counter laptop; bills still print through the print dialog.</p> : null}
          <Field label="Receipt printer" htmlFor="hw-printer" hint="Direct printing skips the print dialog and can open the cash drawer">
            <Select id="hw-printer" value={settings.printer} onChange={(event) => update({ printer: event.target.value as PrinterMode })}>
              <option value="browser">Print dialog (any printer)</option>
              <option value="usb" disabled={!can.usb}>
                Thermal printer on USB (ESC/POS)
              </option>
              <option value="serial" disabled={!can.serial}>
                Thermal printer on a serial / COM port
              </option>
            </Select>
          </Field>
          <Field label="Paper width" htmlFor="hw-width">
            <Select id="hw-width" value={settings.width} onChange={(event) => update({ width: Number(event.target.value) as 58 | 80 })}>
              <option value={80}>80 mm</option>
              <option value={58}>58 mm</option>
            </Select>
          </Field>
          {settings.printer === "serial" ? (
            <Field label="Printer speed (baud)" htmlFor="hw-baud">
              <Select id="hw-baud" value={settings.printerBaud} onChange={(event) => update({ printerBaud: Number(event.target.value) })}>
                {[9600, 19200, 38400, 115200].map((baud) => (
                  <option key={baud} value={baud}>
                    {baud}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          {settings.printer !== "browser" ? (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => void attempt("Printer connected", () => connectPrinter(settings))}>
                Connect printer
              </Button>
              <Button size="sm" variant="outline" onClick={() => void attempt("Test page sent", () => printDirect(settings, [{ left: "GroLo counter test", center: true, bold: true }, { left: "Printer works", right: "OK" }]))}>
                Test print
              </Button>
            </div>
          ) : null}
          <Switch checked={settings.drawer} disabled={settings.printer === "browser"} onChange={(drawer) => update({ drawer })} label="Open the cash drawer on cash payments (drawer plugged into the printer)" />
          {settings.drawer && settings.printer !== "browser" ? (
            <Button size="sm" variant="outline" onClick={() => void attempt("Drawer opened", () => openDrawer(settings))}>
              Open drawer now
            </Button>
          ) : null}
          <Switch checked={settings.scale} disabled={!can.serial} onChange={(scale) => update({ scale })} label="Weighing scale on a serial port (loose goods read their weight)" />
          {settings.scale ? (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => void attempt("Scale connected", () => connectScale(settings))}>
                Connect scale
              </Button>
              <Button size="sm" variant="outline" onClick={() => void attempt("Scale read", async () => toast.message(`Scale shows ${(await readScale(settings)).grams} g`))}>
                Read scale
              </Button>
            </div>
          ) : null}
        </div>
      </Modal>
    </>
  );
}
