import type { OrderStatus } from "@prisma/client";

export const TRANSITION_MAP: Record<OrderStatus, OrderStatus[]> = {
  placed: ["confirmed", "packed", "cancelled"],
  confirmed: ["packed", "shipped", "cancelled"],
  packed: ["shipped", "out_for_delivery", "cancelled"],
  shipped: ["out_for_delivery", "delivered"],
  out_for_delivery: ["delivered"],
  delivered: ["return_requested", "returned"],
  return_requested: ["returned", "delivered"],
  cancelled: [],
  returned: []
};

export function getAllowedNextStatuses(current: OrderStatus): OrderStatus[] {
  return TRANSITION_MAP[current] || [];
}
