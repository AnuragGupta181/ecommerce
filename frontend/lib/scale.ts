/**
 * Reads a weighing scale's serial output. Scales print lines such as "ST,GS,+  0.750kg",
 * "  0.750 kg", "W: 750 g" or "+000.750"; most mark an unsteady reading with "US". Pure, so it is
 * tested without a scale; lib/hardware.ts does the port.
 */
export type ScaleReading = { grams: number; stable: boolean };

export function parseScaleReading(line: string): ScaleReading | null {
  const text = line.trim().toUpperCase();
  if (!text) return null;
  const stable = !/\bUS\b|UNSTABLE/.test(text);
  const match = /([+-]?\s*\d+(?:\.\d+)?)\s*(KG|G|GM|LB)?\b/.exec(text.replace(/^[A-Z]+,[A-Z]+,/, ""));
  if (!match) return null;
  const value = Number(match[1]!.replace(/\s+/g, ""));
  if (!Number.isFinite(value) || value < 0) return null;
  const unit = match[2] ?? (match[1]!.includes(".") ? "KG" : "G");
  if (unit === "LB") return null;
  const grams = unit === "KG" ? Math.round(value * 1000) : Math.round(value);
  return { grams, stable };
}
