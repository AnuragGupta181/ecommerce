import { STATUS_LABEL, statusTone } from "@/lib/orders";
import { formatDateTime } from "@/lib/format";
import type { OrderDetail, OrderStatus } from "@/lib/types";

const TONE = { good: "border-leaf text-leaf", bad: "border-danger text-danger", moving: "border-awning text-awning" } as const;

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`inline-block rounded-full border bg-surface px-3 py-0.5 text-sm font-semibold ${TONE[statusTone(status)]}`}>{STATUS_LABEL[status]}</span>;
}

/** The server sends the steps and their timestamps; a step without one is still ahead. */
export function StatusTimeline({ timeline }: { timeline: OrderDetail["timeline"] }) {
  return (
    <ol className="space-y-0">
      {timeline.map((step, index) => {
        const done = step.at !== null;
        const last = index === timeline.length - 1;
        const nextDone = !last && timeline[index + 1].at !== null;
        return (
          <li key={step.status} className="flex gap-3">
            <span aria-hidden className="flex flex-col items-center">
              <span className={`mt-1 size-4 rounded-full border-[0.1875rem] ${done ? "border-leaf bg-leaf" : "border-line bg-surface"}`} />
              {!last && <span className={`w-0.5 flex-1 ${nextDone ? "bg-leaf" : "bg-line"}`} />}
            </span>
            <span className="pb-4">
              <span className={`block font-semibold ${done ? "text-ink" : "text-muted"}`}>
                {STATUS_LABEL[step.status]}
                <span className="sr-only">{done ? ", done" : ", not yet"}</span>
              </span>
              {step.at && <span className="block text-sm text-muted">{formatDateTime(step.at)}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
