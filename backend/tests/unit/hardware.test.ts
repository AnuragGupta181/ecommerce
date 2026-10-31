import { describe, expect, it } from "vitest";

// Pure portal helpers for the counter hardware; loaded at run time so tsc's rootDir holds.
type Escpos = {
  asciiOnly: (text: string) => string;
  columns: (left: string, right: string, width: number) => string[];
  encodeReceipt: (lines: { left: string; right?: string; bold?: boolean }[], options: { width: 58 | 80; openDrawer?: boolean; cut?: boolean }) => Uint8Array;
};
type Scale = { parseScaleReading: (line: string) => { grams: number; stable: boolean } | null };
const load = <T,>(file: string) => import(new URL(`../../../frontend/lib/${file}`, import.meta.url).pathname) as Promise<T>;

describe("ESC/POS receipts", () => {
  it("keeps text printable and the rupee readable", async () => {
    const { asciiOnly } = await load<Escpos>("escpos.ts");
    expect(asciiOnly("Kaju ₹800/kg · fresh")).toBe("Kaju Rs 800/kg ? fresh");
  });

  it("puts amounts on the right and wraps long names", async () => {
    const { columns } = await load<Escpos>("escpos.ts");
    const [row] = columns("Atta 5kg", "Rs 310.00", 32);
    expect(row).toHaveLength(32);
    expect(row!.startsWith("Atta 5kg ")).toBe(true);
    expect(row!.endsWith(" Rs 310.00")).toBe(true);
    const wrapped = columns("Premium California Almonds Loose Large", "Rs 1200.00", 32);
    expect(wrapped.length).toBe(2);
    expect(wrapped.every((row) => row.length <= 32)).toBe(true);
    expect(wrapped[1]!.endsWith("Rs 1200.00")).toBe(true);
  });

  it("starts with init, cuts the paper, and kicks the drawer only when asked", async () => {
    const { encodeReceipt } = await load<Escpos>("escpos.ts");
    const plain = Array.from(encodeReceipt([{ left: "Total", right: "Rs 10.00", bold: true }], { width: 80 }));
    expect(plain.slice(0, 2)).toEqual([0x1b, 0x40]);
    expect(plain).toEqual(expect.arrayContaining([0x1d, 0x56, 0x42]));
    expect(plain.join(",")).not.toContain([0x1b, 0x70].join(","));
    const drawer = Array.from(encodeReceipt([{ left: "x" }], { width: 58, openDrawer: true }));
    expect(drawer.slice(-5)).toEqual([0x1b, 0x70, 0x00, 0x19, 0xfa]);
  });
});

describe("weighing scale", () => {
  it("reads the common line formats into grams", async () => {
    const { parseScaleReading } = await load<Scale>("scale.ts");
    expect(parseScaleReading("ST,GS,+  0.750kg")).toEqual({ grams: 750, stable: true });
    expect(parseScaleReading("US,GS,+  0.748kg")).toEqual({ grams: 748, stable: false });
    expect(parseScaleReading("  1.250 kg")).toEqual({ grams: 1250, stable: true });
    expect(parseScaleReading("W: 350 g")).toEqual({ grams: 350, stable: true });
    expect(parseScaleReading("+000.500")).toEqual({ grams: 500, stable: true });
    expect(parseScaleReading("")).toBeNull();
    expect(parseScaleReading("ERR")).toBeNull();
  });
});
