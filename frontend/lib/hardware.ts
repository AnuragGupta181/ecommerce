/**
 * Counter hardware from the browser (Chrome / Edge): a thermal printer over WebUSB or a serial
 * port, the cash drawer wired to that printer, and a weighing scale on a serial port. Each laptop
 * keeps its own choice in localStorage. Anything unsupported falls back to the browser's print.
 */
import { drawerKick, encodeReceipt, type PaperWidth, type ReceiptLine } from "./escpos";
import { parseScaleReading, type ScaleReading } from "./scale";

export type PrinterMode = "browser" | "usb" | "serial";
export type HardwareSettings = { printer: PrinterMode; width: PaperWidth; drawer: boolean; scale: boolean; printerBaud: number; scaleBaud: number };

const KEY = "haat-pos-hardware";
const DEFAULTS: HardwareSettings = { printer: "browser", width: 80, drawer: false, scale: false, printerBaud: 9600, scaleBaud: 9600 };

export function loadHardware(): HardwareSettings {
  try {
    return { ...DEFAULTS, ...(JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Partial<HardwareSettings>) };
  } catch {
    return DEFAULTS;
  }
}

export function saveHardware(settings: HardwareSettings) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Blocked storage: the choice lasts for this visit.
  }
}

// Minimal shapes of the WebUSB and Web Serial APIs; TypeScript's DOM types do not ship them.
type UsbEndpoint = { endpointNumber: number; direction: "in" | "out"; type: string };
type UsbInterface = { interfaceNumber: number; alternate: { endpoints: UsbEndpoint[] } };
type UsbDevice = {
  opened: boolean;
  configuration: { interfaces: UsbInterface[] } | null;
  open(): Promise<void>;
  selectConfiguration(value: number): Promise<void>;
  claimInterface(number: number): Promise<void>;
  transferOut(endpoint: number, data: Uint8Array): Promise<unknown>;
};
type Usb = { requestDevice(options: { filters: { classCode?: number }[] }): Promise<UsbDevice>; getDevices(): Promise<UsbDevice[]> };
type SerialPortLike = {
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
  open(options: { baudRate: number }): Promise<void>;
};
type Serial = { requestPort(): Promise<SerialPortLike>; getPorts(): Promise<SerialPortLike[]> };

const usbApi = () => (navigator as unknown as { usb?: Usb }).usb;
const serialApi = () => (navigator as unknown as { serial?: Serial }).serial;
export const supports = () => ({ usb: !!usbApi(), serial: !!serialApi() });

let usbPrinter: { device: UsbDevice; endpoint: number } | null = null;
let serialPrinter: SerialPortLike | null = null;
let scalePort: SerialPortLike | null = null;

async function readyUsb(device: UsbDevice) {
  if (!device.opened) await device.open();
  if (!device.configuration) await device.selectConfiguration(1);
  for (const iface of device.configuration?.interfaces ?? []) {
    const out = iface.alternate.endpoints.find((endpoint) => endpoint.direction === "out" && endpoint.type === "bulk");
    if (out) {
      await device.claimInterface(iface.interfaceNumber);
      return { device, endpoint: out.endpointNumber };
    }
  }
  throw new Error("This USB device has no printer output");
}

async function openSerial(port: SerialPortLike, baudRate: number) {
  // A port already open (readable set) must not be opened twice.
  if (!port.readable) await port.open({ baudRate });
  return port;
}

/** Asks the cashier to pick the printer once; the browser remembers the permission. */
export async function connectPrinter(settings: HardwareSettings) {
  if (settings.printer === "usb") {
    const usb = usbApi();
    if (!usb) throw new Error("This browser has no WebUSB; use Chrome or Edge");
    usbPrinter = await readyUsb(await usb.requestDevice({ filters: [{ classCode: 7 }] }));
  } else if (settings.printer === "serial") {
    const serial = serialApi();
    if (!serial) throw new Error("This browser has no Web Serial; use Chrome or Edge");
    serialPrinter = await openSerial(await serial.requestPort(), settings.printerBaud);
  }
}

/** Reconnects to a printer allowed before, without a prompt. */
async function printerOrRemembered(settings: HardwareSettings) {
  if (settings.printer === "usb") {
    if (!usbPrinter) {
      const [device] = (await usbApi()?.getDevices()) ?? [];
      if (device) usbPrinter = await readyUsb(device);
    }
    return usbPrinter;
  }
  if (!serialPrinter) {
    const [port] = (await serialApi()?.getPorts()) ?? [];
    if (port) serialPrinter = await openSerial(port, settings.printerBaud);
  }
  return serialPrinter;
}

async function send(settings: HardwareSettings, data: Uint8Array) {
  const target = await printerOrRemembered(settings);
  if (!target) throw new Error("Connect the printer in Counter hardware first");
  if ("endpoint" in target) {
    await target.device.transferOut(target.endpoint, data);
    return;
  }
  const writer = target.writable?.getWriter();
  if (!writer) throw new Error("The printer port is busy");
  try {
    await writer.write(data);
  } finally {
    writer.releaseLock();
  }
}

/** Prints lines straight to the printer. Returns false when the browser print should be used instead. */
export async function printDirect(settings: HardwareSettings, lines: ReceiptLine[], { openDrawer = false } = {}): Promise<boolean> {
  if (settings.printer === "browser") return false;
  await send(settings, encodeReceipt(lines, { width: settings.width, openDrawer: openDrawer && settings.drawer }));
  return true;
}

export async function openDrawer(settings: HardwareSettings) {
  if (settings.printer === "browser" || !settings.drawer) return false;
  await send(settings, drawerKick());
  return true;
}

export async function connectScale(settings: HardwareSettings) {
  const serial = serialApi();
  if (!serial) throw new Error("This browser has no Web Serial; use Chrome or Edge");
  scalePort = await openSerial(await serial.requestPort(), settings.scaleBaud);
}

/** Waits for a steady weight from the scale, or the last reading when it never settles. */
export async function readScale(settings: HardwareSettings, timeoutMs = 3000): Promise<ScaleReading> {
  if (!scalePort) {
    const [port] = (await serialApi()?.getPorts()) ?? [];
    if (!port) throw new Error("Connect the scale in Counter hardware first");
    scalePort = await openSerial(port, settings.scaleBaud);
  }
  const reader = scalePort.readable?.getReader();
  if (!reader) throw new Error("The scale port is busy");
  const decoder = new TextDecoder();
  const deadline = Date.now() + timeoutMs;
  let buffer = "";
  let last: ScaleReading | null = null;
  try {
    while (Date.now() < deadline) {
      const chunk = await Promise.race([reader.read(), new Promise<{ done: true; value?: undefined }>((resolve) => setTimeout(() => resolve({ done: true }), Math.max(0, deadline - Date.now())))]);
      if (chunk.done || !chunk.value) break;
      buffer += decoder.decode(chunk.value, { stream: true });
      const lines = buffer.split(/\r?\n|\r/);
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const reading = parseScaleReading(line);
        if (reading) last = reading;
        if (reading?.stable) return reading;
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  if (!last) throw new Error("No reading from the scale");
  return last;
}
