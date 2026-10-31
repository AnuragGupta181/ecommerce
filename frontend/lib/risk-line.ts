import { formatDate } from "@/lib/format";
import type { CustomerRisk } from "@/lib/types";

/** One line on why: the cancels behind the badge, or the date pay-later comes back. Not in a `"use client"` file, so server pages can call it. */
export function riskLine(risk: CustomerRisk) {
  if (risk.isDefaulter) return `Prepaid only, marked by the admin${risk.defaulterReason ? `: ${risk.defaulterReason}` : ""}`;
  const counts = `${risk.strikes} cancel${risk.strikes === 1 ? "" : "s"}${risk.refusals ? `, ${risk.refusals} refused at the door` : ""} in ${risk.windowDays} days`;
  if (risk.payLater?.reason === "CANCELS" && risk.payLater.until) return `${counts}. Prepaid only until ${formatDate(risk.payLater.until)}`;
  return counts;
}
