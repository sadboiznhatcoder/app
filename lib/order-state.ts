import type { OrderStatus } from "./types";

/**
 * Single source of truth for allowed order status transitions:
 * - pending   -> paid | cancelled
 * - paid      -> shipped | cancelled (requires refund reason)
 * - shipped   -> completed (returns must use a separate stock return receipt)
 * - completed -> (terminal)
 * - cancelled -> (terminal; late payments must be flagged via needs_attention)
 */
export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ["paid", "cancelled"],
  paid: ["shipped", "cancelled"],
  shipped: ["completed"],
  completed: [],
  cancelled: [],
};

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  return ALLOWED_ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

export function requiresRefundReason(from: OrderStatus, to: OrderStatus): boolean {
  return from === "paid" && to === "cancelled";
}

export function getAllowedNextStatuses(from: OrderStatus): readonly OrderStatus[] {
  return ALLOWED_ORDER_TRANSITIONS[from] ?? [];
}
