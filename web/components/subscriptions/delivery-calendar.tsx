"use client";

import { DELIVERY_STATUS_LABEL } from "@/lib/subscriptions";
import type { DeliveryStatus, SubscriptionDetail } from "@/lib/types";
import { calendarMonths, formatDay, formatMonth, WEEKDAYS } from "@/lib/weekdays";

type Drop = SubscriptionDetail["deliveries"][number];

const STATUS_STYLE: Record<DeliveryStatus, string> = {
  SCHEDULED: "bg-cream-strong text-ink",
  DELIVERED: "bg-surface text-leaf font-bold",
  SKIPPED: "bg-page text-muted line-through",
  MISSED: "bg-surface text-danger font-bold",
  CANCELLED: "bg-page text-muted",
};

const LEGEND: { status: DeliveryStatus; swatch: string }[] = [
  { status: "SCHEDULED", swatch: "bg-cream-strong border-wood-dark" },
  { status: "DELIVERED", swatch: "bg-leaf border-leaf" },
  { status: "SKIPPED", swatch: "bg-page border-muted" },
  { status: "MISSED", swatch: "bg-danger border-danger" },
];

/** Month grids of the subscription's drops. An upcoming day is a button: skip it, or bring it back. */
export function DeliveryCalendar({ deliveries, busyDate, onToggle }: { deliveries: Drop[]; busyDate?: string; onToggle: (drop: Drop) => void }) {
  const byDate = new Map(deliveries.map((drop) => [drop.date.slice(0, 10), drop]));
  const months = calendarMonths([...byDate.keys()]);

  return (
    <div className="space-y-5">
      {months.map(({ month, weeks }) => (
        <div key={month} role="group" aria-label={formatMonth(month)}>
          <h3 className="mb-1 font-display text-base font-bold">{formatMonth(month)}</h3>
          <div aria-hidden className="grid grid-cols-7 gap-1 text-center text-sm text-muted">
            {WEEKDAYS.map((day) => (
              <span key={day.name}>{day.name.charAt(0)}</span>
            ))}
          </div>
          <div className="mt-1 space-y-1">
            {weeks.map((week, index) => (
              <div key={index} className="grid grid-cols-7 gap-1">
                {week.map((date, cell) => {
                  const drop = date ? byDate.get(date) : undefined;
                  if (!date) return <span key={cell} aria-hidden />;
                  const day = Number(date.slice(8));
                  if (!drop) {
                    return (
                      <span key={cell} aria-hidden className="grid aspect-square max-h-14 place-items-center rounded-lg text-sm text-muted">
                        {day}
                      </span>
                    );
                  }
                  const status = DELIVERY_STATUS_LABEL[drop.status];
                  const look = `grid aspect-square max-h-14 w-full place-items-center rounded-lg text-sm ${STATUS_STYLE[drop.status]}`;
                  if (!drop.canChange) {
                    return (
                      <span key={cell} role="img" aria-label={`${formatDay(date)}: ${status}`} className={look}>
                        {day}
                      </span>
                    );
                  }
                  const skipping = drop.status === "SCHEDULED";
                  return (
                    <button
                      key={cell}
                      type="button"
                      disabled={busyDate === date}
                      aria-busy={busyDate === date}
                      aria-label={`${formatDay(date)}: ${status}. ${skipping ? "Skip this day" : "Bring this day back"}`}
                      onClick={() => onToggle(drop)}
                      className={`${look} min-h-11 border-2 border-wood-light hover:border-awning-deep disabled:opacity-60`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      ))}
      <ul aria-label="Calendar key" className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft">
        {LEGEND.map((entry) => (
          <li key={entry.status} className="flex items-center gap-1.5">
            <span aria-hidden className={`size-3 rounded-full border ${entry.swatch}`} />
            {DELIVERY_STATUS_LABEL[entry.status]}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="size-3 rounded-sm border-2 border-wood-light" />
          Can still change
        </li>
      </ul>
    </div>
  );
}
