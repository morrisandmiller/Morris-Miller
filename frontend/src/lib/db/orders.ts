import type {
  Address,
  AdminActor,
  Order,
  OrderItem,
  OrderStatus
} from "../../types";
import { ApiError, apiFetch } from "../api";
import { openRazorpayCheckout } from "../razorpay";
import { notifyDbChange, readStorage, STORAGE_KEYS } from "./storage";

const TRANSITION_MAP: Record<OrderStatus, OrderStatus[]> = {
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

export async function listOrders(): Promise<Order[]> {
  return apiFetch<Order[]>("/api/admin/orders", { auth: true });
}

export async function listOrdersByUserId(_userId: string): Promise<Order[]> {
  void _userId;
  return apiFetch<Order[]>("/api/me/orders", { auth: true });
}

export async function getOrderById(orderId: string): Promise<Order | null> {
  const session = readStorage<{ role?: string } | null>(STORAGE_KEYS.SESSION, null);
  try {
    if (session?.role === "admin") {
      return await apiFetch<Order>(
        `/api/admin/orders/${encodeURIComponent(orderId)}`,
        { auth: true }
      );
    }
    return await apiFetch<Order>(
      `/api/me/orders/${encodeURIComponent(orderId)}`,
      { auth: true }
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    return null;
  }
}

export async function findOrderForGuestTrack(
  orderId: string,
  contact: string
): Promise<Omit<Order, "adminNotes"> | null> {
  try {
    return await apiFetch<Omit<Order, "adminNotes">>("/api/track", {
      method: "POST",
      body: JSON.stringify({ orderId, contact })
    });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export interface CreateOrderInput {
  userId: string;
  customerName: string;
  customerEmail: string;
  customerMobile: string;
  items: OrderItem[];
  address: Address;
  paymentMethod: Order["paymentMethod"];
  couponCode?: string;
  saveAddress?: boolean;
}

export async function createOrder(input: CreateOrderInput): Promise<Order> {
  const order = await apiFetch<Order>("/api/orders", {
    method: "POST",
    auth: true,
    body: JSON.stringify({
      items: input.items.map((item) => ({
        productId: item.productId,
        size: item.size,
        qty: item.qty
      })),
      address: {
        fullName: input.address.fullName,
        mobile: input.address.mobile,
        line1: input.address.line1,
        ...(input.address.line2 ? { line2: input.address.line2 } : {}),
        city: input.address.city,
        state: input.address.state,
        pincode: input.address.pincode,
        isDefault: input.address.isDefault
      },
      paymentMethod: input.paymentMethod,
      ...(input.couponCode ? { couponCode: input.couponCode } : {}),
      saveAddress: input.saveAddress
    })
  });
  notifyDbChange(STORAGE_KEYS.ORDERS);
  notifyDbChange(STORAGE_KEYS.PRODUCTS);
  return order;
}

export async function getRazorpayConfig(): Promise<{
  enabled: boolean;
  mode: "live" | "mock";
  keyId: string | null;
}> {
  return apiFetch("/api/payments/razorpay/config");
}

export async function createRazorpayOrder(orderId: string): Promise<{
  mode: "live" | "mock";
  razorpayOrderId: string;
  amount: number;
  currency: string;
  keyId: string | null;
}> {
  return apiFetch("/api/payments/razorpay/order", {
    method: "POST",
    auth: true,
    body: JSON.stringify({ orderId })
  });
}

export async function verifyRazorpayPayment(payload: {
  orderId: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}): Promise<{ ok: true; order: Order }> {
  const res = await apiFetch<{ ok: true; order: Order }>("/api/payments/razorpay/verify", {
    method: "POST",
    auth: true,
    body: JSON.stringify(payload)
  });
  notifyDbChange(STORAGE_KEYS.ORDERS);
  return res;
}

export async function completeRazorpayPaymentForOrder(options: {
  order: Order;
  storeName: string;
  preferredMethod?: "upi" | "card";
}): Promise<{ mode: "live" | "mock"; order: Order }> {
  const rzpOrder = await createRazorpayOrder(options.order.id);
  if (rzpOrder.mode !== "live" || !rzpOrder.keyId) {
    return { mode: "mock", order: options.order };
  }

  const rzpResponse = await openRazorpayCheckout({
    keyId: rzpOrder.keyId,
    amount: rzpOrder.amount,
    currency: rzpOrder.currency,
    razorpayOrderId: rzpOrder.razorpayOrderId,
    storeName: options.storeName,
    orderId: options.order.id,
    customerName: options.order.customerName,
    customerEmail: options.order.customerEmail,
    customerMobile: options.order.customerMobile,
    preferredMethod: options.preferredMethod
  });

  const verified = await verifyRazorpayPayment({
    orderId: options.order.id,
    razorpay_order_id: rzpResponse.razorpay_order_id,
    razorpay_payment_id: rzpResponse.razorpay_payment_id,
    razorpay_signature: rzpResponse.razorpay_signature
  });

  return { mode: "live", order: verified.order };
}

export async function cancelOrderByCustomer(
  orderId: string,
  _userId: string,
  reason?: string
): Promise<Order> {
  void _userId;
  const updated = await apiFetch<Order>(
    `/api/me/orders/${encodeURIComponent(orderId)}/cancel`,
    {
      method: "POST",
      auth: true,
      body: JSON.stringify({ reason })
    }
  );
  notifyDbChange(STORAGE_KEYS.ORDERS);
  notifyDbChange(STORAGE_KEYS.PRODUCTS);
  return updated;
}

export async function requestReturnByCustomer(
  orderId: string,
  _userId: string,
  reason: string
): Promise<Order> {
  void _userId;
  const updated = await apiFetch<Order>(
    `/api/me/orders/${encodeURIComponent(orderId)}/return`,
    {
      method: "POST",
      auth: true,
      body: JSON.stringify({ reason })
    }
  );
  notifyDbChange(STORAGE_KEYS.ORDERS);
  return updated;
}

export async function updateOrderStatus(
  orderId: string,
  nextStatus: OrderStatus,
  opts: {
    note?: string;
    courier?: string;
    trackingNumber?: string;
    expectedDelivery?: string;
    refundPayment?: boolean;
  },
  _actor: AdminActor
): Promise<Order> {
  void _actor;
  const updated = await apiFetch<Order>(
    `/api/admin/orders/${encodeURIComponent(orderId)}/status`,
    {
      method: "PATCH",
      auth: true,
      body: JSON.stringify({
        status: nextStatus,
        ...opts
      })
    }
  );
  notifyDbChange(STORAGE_KEYS.ORDERS);
  notifyDbChange(STORAGE_KEYS.PRODUCTS);
  return updated;
}

export async function bulkUpdateOrderStatus(
  orderIds: string[],
  nextStatus: OrderStatus,
  _actor: AdminActor
): Promise<{ updatedCount: number; skippedCount: number }> {
  void _actor;
  const res = await apiFetch<{ updatedCount: number; skippedCount: number }>(
    "/api/admin/orders/bulk-status",
    {
      method: "POST",
      auth: true,
      body: JSON.stringify({ orderIds, status: nextStatus })
    }
  );
  notifyDbChange(STORAGE_KEYS.ORDERS);
  notifyDbChange(STORAGE_KEYS.PRODUCTS);
  return res;
}

export async function updateOrderShippingDetails(
  orderId: string,
  shipping: {
    courier?: string;
    trackingNumber?: string;
    expectedDelivery?: string;
    shipping?: number;
  },
  _actor: AdminActor
): Promise<Order> {
  void _actor;
  const updated = await apiFetch<Order>(
    `/api/admin/orders/${encodeURIComponent(orderId)}/shipping`,
    {
      method: "PATCH",
      auth: true,
      body: JSON.stringify(shipping)
    }
  );
  notifyDbChange(STORAGE_KEYS.ORDERS);
  return updated;
}

export async function deleteOrderAdmin(
  orderId: string,
  _actor: AdminActor
): Promise<void> {
  void _actor;
  await apiFetch(`/api/admin/orders/${encodeURIComponent(orderId)}`, {
    method: "DELETE",
    auth: true
  });
  notifyDbChange(STORAGE_KEYS.ORDERS);
  notifyDbChange(STORAGE_KEYS.PRODUCTS);
}

export async function bulkDeleteOrdersAdmin(
  orderIds: string[],
  _actor: AdminActor
): Promise<{ deletedCount: number }> {
  void _actor;
  const res = await apiFetch<{ deletedCount: number }>("/api/admin/orders/bulk-delete", {
    method: "POST",
    auth: true,
    body: JSON.stringify({ ids: orderIds })
  });
  notifyDbChange(STORAGE_KEYS.ORDERS);
  notifyDbChange(STORAGE_KEYS.PRODUCTS);
  return res;
}

export async function updateOrderPaymentStatus(
  orderId: string,
  paymentStatus: Order["paymentStatus"],
  _actor: AdminActor
): Promise<Order> {
  void _actor;
  const updated = await apiFetch<Order>(
    `/api/admin/orders/${encodeURIComponent(orderId)}/payment`,
    {
      method: "PATCH",
      auth: true,
      body: JSON.stringify({ paymentStatus })
    }
  );
  notifyDbChange(STORAGE_KEYS.ORDERS);
  return updated;
}

export async function updateOrderAdminNotes(
  orderId: string,
  adminNotes: string,
  _actor: AdminActor
): Promise<Order> {
  void _actor;
  const updated = await apiFetch<Order>(
    `/api/admin/orders/${encodeURIComponent(orderId)}/notes`,
    {
      method: "PATCH",
      auth: true,
      body: JSON.stringify({ adminNotes })
    }
  );
  notifyDbChange(STORAGE_KEYS.ORDERS);
  return updated;
}
