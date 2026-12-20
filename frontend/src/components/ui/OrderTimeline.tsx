import { formatDateTimeIN, ORDER_STATUS_LABELS } from "../../lib/format";
import type { Order, OrderStatus } from "../../types";

const NORMAL_STEPS: OrderStatus[] = [
  "placed",
  "confirmed",
  "packed",
  "shipped",
  "out_for_delivery",
  "delivered"
];

interface OrderTimelineProps {
  order: Pick<Order, "status" | "timeline">;
  showActor?: boolean;
}

export function OrderTimeline({ order, showActor = false }: OrderTimelineProps) {
  const isExceptionalTerminal =
    order.status === "cancelled" ||
    order.status === "return_requested" ||
    order.status === "returned";

  const entryByStatus = new Map<OrderStatus, Order["timeline"][number]>();
  for (const entry of order.timeline) {
    entryByStatus.set(entry.status, entry);
  }

  const currentFlowIndex = NORMAL_STEPS.indexOf(order.status);

  if (isExceptionalTerminal) {
    return (
      <ol className="space-y-4">
        {order.timeline.map((entry, idx) => {
          const isAlert =
            entry.status === "cancelled" || entry.status === "returned";
          return (
            <li key={`${entry.status}-${idx}`} className="flex gap-3.5">
              <div className="flex flex-col items-center">
                <span
                  className={`w-3.5 h-3.5 rounded-full shrink-0 mt-0.5 ${
                    isAlert ? "bg-rose-700" : "bg-rust"
                  }`}
                />
                {idx < order.timeline.length - 1 && (
                  <span className="w-px flex-1 bg-ruleLine mt-1" />
                )}
              </div>
              <div className="pb-2">
                <p className="text-xs font-semibold text-ink">
                  {ORDER_STATUS_LABELS[entry.status]}
                  {showActor && (
                    <span className="ml-2 text-[10px] font-normal uppercase tracking-wider text-inkMuted">
                      by {entry.by}
                    </span>
                  )}
                </p>
                <p className="text-[11px] text-inkMuted mt-0.5">
                  {formatDateTimeIN(entry.at)}
                </p>
                {entry.note && (
                  <p className="text-xs text-ink mt-1">{entry.note}</p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    );
  }

  return (
    <ol className="space-y-4">
      {NORMAL_STEPS.map((step, idx) => {
        const entry = entryByStatus.get(step);
        const completed = Boolean(entry) || idx <= currentFlowIndex;
        return (
          <li key={step} className="flex gap-3.5">
            <div className="flex flex-col items-center">
              <span
                className={`w-3.5 h-3.5 rounded-full shrink-0 mt-0.5 ${
                  completed
                    ? "bg-rust"
                    : "bg-newsprintDeep border border-ruleLine"
                }`}
              />
              {idx < NORMAL_STEPS.length - 1 && (
                <span
                  className={`w-px flex-1 mt-1 ${
                    completed && idx < currentFlowIndex
                      ? "bg-rust/50"
                      : "bg-ruleLine"
                  }`}
                />
              )}
            </div>
            <div className="pb-2">
              <p
                className={`text-xs font-semibold ${
                  completed ? "text-ink" : "text-inkMuted"
                }`}
              >
                {ORDER_STATUS_LABELS[step]}
                {showActor && entry && (
                  <span className="ml-2 text-[10px] font-normal uppercase tracking-wider text-inkMuted">
                    by {entry.by}
                  </span>
                )}
              </p>
              {entry ? (
                <>
                  <p className="text-[11px] text-inkMuted mt-0.5">
                    {formatDateTimeIN(entry.at)}
                  </p>
                  {entry.note && (
                    <p className="text-xs text-ink mt-1">{entry.note}</p>
                  )}
                </>
              ) : (
                <p className="text-[11px] text-inkMuted/70 mt-0.5">Pending</p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
