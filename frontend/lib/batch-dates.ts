import type { Tone } from "@/components/ui/badge";

const IST_OFFSET_MS = 330 * 60_000;

/** Today's calendar day in India, matching the backend's expiry rules. */
export function todayIST(now = new Date()): string {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Whole days until the last selling day; 0 means today is the last day, negative means expired. */
export function daysLeft(expiryDate: string, today = todayIST()): number {
  return Math.round((Date.parse(`${expiryDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

export function expiryBadge(expiryDate: string | null, alertDays = 7): { tone: Tone; label: string } | null {
  if (!expiryDate) return null;
  const days = daysLeft(expiryDate);
  if (days < 0) return { tone: "danger", label: "Expired" };
  if (days === 0) return { tone: "danger", label: "Last day" };
  if (days <= alertDays) return { tone: "warning", label: `${days} day${days === 1 ? "" : "s"} left` };
  return null;
}
