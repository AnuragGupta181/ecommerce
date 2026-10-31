/**
 * ESC/POS bytes for a counter bill, for thermal printers driven straight over USB or serial
 * (no print dialog). Pure: the transport lives in lib/hardware.ts. Most printers' code pages have
 * no rupee sign, so amounts print as "Rs". Widths: 32 characters on 58 mm, 48 on 80 mm.
 */

export type ReceiptLine = { left: string; right?: string; bold?: boolean; center?: boolean; big?: boolean };
export type PaperWidth = 58 | 80;

const ESC = 0x1b;
const GS = 0x1d;
export const COLUMNS: Record<PaperWidth, number> = { 58: 32, 80: 48 };

export const rs = (paise: number) => `Rs ${(paise / 100).toFixed(2)}`;

/** Plain ASCII: anything the printer cannot show becomes "?"; "₹" becomes "Rs". */
export function asciiOnly(text: string): string {
  return text.replace(/₹\s?/g, "Rs ").replace(/[^\x20-\x7e]/g, "?");
}

/** Text on the left, amount on the right, wrapping a long left part onto lines of its own. */
export function columns(left: string, right: string, width: number): string[] {
  const l = asciiOnly(left);
  const r = asciiOnly(right);
  const room = width - r.length - 1;
  if (room <= 0) return [l.slice(0, width), r.padStart(width)];
  const out: string[] = [];
  let rest = l;
  while (rest.length > room) {
    const cut = rest.lastIndexOf(" ", room) > 0 ? rest.lastIndexOf(" ", room) : room;
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut).trimStart();
  }
  out.push(`${rest.padEnd(room)} ${r}`);
  return out;
}

/** The bytes for the lines, a feed, a paper cut, and optionally the cash drawer kick. */
export function encodeReceipt(lines: ReceiptLine[], { width, openDrawer = false, cut = true }: { width: PaperWidth; openDrawer?: boolean; cut?: boolean }): Uint8Array {
  const bytes: number[] = [ESC, 0x40]; // initialise
  const push = (...values: number[]) => bytes.push(...values);
  const text = (value: string) => {
    for (const char of asciiOnly(value)) bytes.push(char.charCodeAt(0));
    bytes.push(0x0a);
  };
  const cols = COLUMNS[width];
  for (const line of lines) {
    push(ESC, 0x61, line.center ? 1 : 0); // align
    push(ESC, 0x45, line.bold ? 1 : 0); // bold
    push(GS, 0x21, line.big ? 0x11 : 0x00); // double size
    if (line.right === undefined) text(line.left);
    else for (const row of columns(line.left, line.right, line.big ? Math.floor(cols / 2) : cols)) text(row);
  }
  push(ESC, 0x61, 0, ESC, 0x45, 0, GS, 0x21, 0);
  push(ESC, 0x64, 4); // feed 4 lines
  if (cut) push(GS, 0x56, 0x42, 0x00); // partial cut
  if (openDrawer) push(ESC, 0x70, 0x00, 0x19, 0xfa); // pulse pin 2: 50 ms on, 500 ms off
  return Uint8Array.from(bytes);
}

/** Only the drawer kick, for "open drawer" without printing. */
export const drawerKick = () => Uint8Array.from([ESC, 0x40, ESC, 0x70, 0x00, 0x19, 0xfa]);
