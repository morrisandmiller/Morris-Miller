import { getOrderStatusBadgeStyle, ORDER_STATUS_LABELS } from "../../lib/format";
import type { OrderStatus } from "../../types";

interface StatusBadgeProps {
  status: OrderStatus;
  className?: string;
}

export function StatusBadge({ status, className = "" }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded text-[10px] uppercase tracking-wider font-semibold whitespace-nowrap ${getOrderStatusBadgeStyle(
        status
      )} ${className}`}
    >
      {ORDER_STATUS_LABELS[status]}
    </span>
  );
}
