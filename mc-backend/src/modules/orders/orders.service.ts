import type { Order, OrderItem, OrderTimelineEntry, Prisma } from "@prisma/client";
import { DEFAULT_STORE_SETTINGS } from "../../lib/constants";
import { normalizeIndianMobile, isValidEmail } from "../../lib/crypto";
import { HttpError } from "../../lib/errors";
import { logger } from "../../lib/logger";
import { notifyOrderPlaced, notifyOrderStatusChanged } from "../../lib/notifications";
import { prisma } from "../../lib/prisma";
import { validateCouponWithDb } from "../coupons/coupons.service";
import {
  getActiveSaleEvents,
  getBestActiveSaleEvent,
  getDiscountedPrice
} from "../events/events.service";
import { refundRazorpayPaymentIfLive } from "../payments/razorpay.client";
import type { AddressDto } from "../users/users.service";

export interface OrderItemDto {
  productId: string;
  title: string;
  image: string;
  size: string;
  qty: number;
  price: number;
}

export interface OrderTimelineEntryDto {
  status: Order["status"];
  at: string;
  note?: string;
  by: "system" | "admin" | "customer";
}

export interface OrderDto {
  id: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerMobile: string;
  items: OrderItemDto[];
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  couponCode?: string;
  address: AddressDto;
  paymentMethod: "COD" | "UPI" | "CARD";
  paymentStatus: "pending" | "paid" | "refunded";
  razorpayPaymentId?: string;
  status: Order["status"];
  courier?: string;
  trackingNumber?: string;
  expectedDelivery?: string;
  timeline: OrderTimelineEntryDto[];
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export type OrderWithRelations = Order & {
  items: OrderItem[];
  timeline: OrderTimelineEntry[];
};

export function serializeOrder(
  order: OrderWithRelations,
  options: { includeAdminNotes: boolean }
): OrderDto {
  const dto: OrderDto = {
    id: order.id,
    userId: order.userId,
    customerName: order.customerName,
    customerEmail: order.customerEmail,
    customerMobile: order.customerMobile,
    items: order.items.map((item) => ({
      productId: item.productId,
      title: item.title,
      image: item.image,
      size: item.size,
      qty: item.qty,
      price: item.price
    })),
    subtotal: order.subtotal,
    discount: order.discount,
    shipping: order.shipping,
    total: order.total,
    ...(order.couponCode ? { couponCode: order.couponCode } : {}),
    address: order.addressSnapshot as unknown as AddressDto,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    ...(order.razorpayPaymentId ? { razorpayPaymentId: order.razorpayPaymentId } : {}),
    status: order.status,
    ...(order.courier ? { courier: order.courier } : {}),
    ...(order.trackingNumber ? { trackingNumber: order.trackingNumber } : {}),
    ...(order.expectedDelivery ? { expectedDelivery: order.expectedDelivery } : {}),
    timeline: order.timeline.map((entry) => ({
      status: entry.status,
      at: entry.at.toISOString(),
      ...(entry.note ? { note: entry.note } : {}),
      by: entry.by
    })),
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString()
  };

  if (options.includeAdminNotes && order.adminNotes) {
    dto.adminNotes = order.adminNotes;
  }

  return dto;
}

export async function restoreStockInTx(
  tx: Prisma.TransactionClient,
  items: Array<{ productId: string; size: string; qty: number }>
): Promise<void> {
  const sorted = [...items].sort((a, b) =>
    `${a.productId}:${a.size}`.localeCompare(`${b.productId}:${b.size}`)
  );
  for (const item of sorted) {
    await tx.$executeRaw`
      UPDATE "ProductStock" SET qty = qty + ${item.qty}
      WHERE "productId" = ${item.productId} AND size = ${item.size}
    `;
  }
}

export async function createOrderForUser(
  userId: string,
  input: {
    items: Array<{ productId: string; size: string; qty: number }>;
    addressId?: string;
    address?: {
      fullName: string;
      mobile: string;
      line1: string;
      line2?: string;
      city: string;
      state: string;
      pincode: string;
      isDefault?: boolean;
    };
    paymentMethod: "COD" | "UPI" | "CARD";
    couponCode?: string;
    saveAddress?: boolean;
  }
): Promise<OrderDto> {
  // Aggregate duplicate (productId, size) lines and sort deterministically to prevent deadlocks
  const aggregatedMap = new Map<string, { productId: string; size: string; qty: number }>();
  for (const raw of input.items) {
    const key = `${raw.productId}::${raw.size}`;
    const existing = aggregatedMap.get(key);
    if (existing) {
      existing.qty += raw.qty;
    } else {
      aggregatedMap.set(key, {
        productId: raw.productId,
        size: raw.size,
        qty: raw.qty
      });
    }
  }
  const normalizedItems = Array.from(aggregatedMap.values()).sort((a, b) =>
    `${a.productId}:${a.size}`.localeCompare(`${b.productId}:${b.size}`)
  );

  const createdOrder = await prisma.$transaction(
    async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId } });
    if (!user) throw new HttpError(404, "User not found.");
    if (user.blocked) throw new HttpError(403, "Your account has been suspended.");

    // Resolve and validate delivery address
    let resolvedAddress: AddressDto;
    if (input.addressId) {
      const saved = await tx.address.findFirst({
        where: { id: input.addressId, userId }
      });
      if (!saved) {
        throw new HttpError(404, "Delivery address not found.");
      }
      resolvedAddress = {
        id: saved.id,
        fullName: saved.fullName,
        mobile: saved.mobile,
        line1: saved.line1,
        ...(saved.line2 ? { line2: saved.line2 } : {}),
        city: saved.city,
        state: saved.state,
        pincode: saved.pincode,
        isDefault: saved.isDefault
      };
    } else if (input.address) {
      const normMob = normalizeIndianMobile(input.address.mobile);
      if (!normMob) {
        throw new HttpError(400, "Enter a valid 10-digit Indian mobile number.");
      }
      if (input.saveAddress !== false) {
        const existingAddresses = await tx.address.findMany({ where: { userId } });
        const matchedExisting = existingAddresses.find(
          (a) =>
            a.line1.trim().toLowerCase() === input.address!.line1.trim().toLowerCase() &&
            a.pincode === input.address!.pincode.trim()
        );
        if (matchedExisting) {
          const updatedAddr = await tx.address.update({
            where: { id: matchedExisting.id },
            data: {
              fullName: input.address.fullName.trim(),
              mobile: normMob,
              line1: input.address.line1.trim(),
              line2: input.address.line2?.trim() || null,
              city: input.address.city.trim(),
              state: input.address.state.trim(),
              pincode: input.address.pincode.trim()
            }
          });
          resolvedAddress = {
            id: updatedAddr.id,
            fullName: updatedAddr.fullName,
            mobile: updatedAddr.mobile,
            line1: updatedAddr.line1,
            ...(updatedAddr.line2 ? { line2: updatedAddr.line2 } : {}),
            city: updatedAddr.city,
            state: updatedAddr.state,
            pincode: updatedAddr.pincode,
            isDefault: updatedAddr.isDefault
          };
        } else {
          const makeDefault =
            Boolean(input.address.isDefault) || existingAddresses.length === 0;
          if (makeDefault) {
            await tx.address.updateMany({
              where: { userId, isDefault: true },
              data: { isDefault: false }
            });
          }
          const createdAddr = await tx.address.create({
            data: {
              userId,
              fullName: input.address.fullName.trim(),
              mobile: normMob,
              line1: input.address.line1.trim(),
              line2: input.address.line2?.trim() || null,
              city: input.address.city.trim(),
              state: input.address.state.trim(),
              pincode: input.address.pincode.trim(),
              isDefault: makeDefault
            }
          });
          resolvedAddress = {
            id: createdAddr.id,
            fullName: createdAddr.fullName,
            mobile: createdAddr.mobile,
            line1: createdAddr.line1,
            ...(createdAddr.line2 ? { line2: createdAddr.line2 } : {}),
            city: createdAddr.city,
            state: createdAddr.state,
            pincode: createdAddr.pincode,
            isDefault: createdAddr.isDefault
          };
        }
      } else {
        resolvedAddress = {
          id: `addr-${Date.now()}`,
          fullName: input.address.fullName.trim(),
          mobile: normMob,
          line1: input.address.line1.trim(),
          ...(input.address.line2?.trim() ? { line2: input.address.line2.trim() } : {}),
          city: input.address.city.trim(),
          state: input.address.state.trim(),
          pincode: input.address.pincode.trim(),
          isDefault: false
        };
      }
    } else {
      throw new HttpError(400, "Delivery address is required.");
    }

    // Load authoritative products & prices from database (ignore client prices)
    const productIds = Array.from(new Set(normalizedItems.map((i) => i.productId)));
    const products = await tx.product.findMany({
      where: { id: { in: productIds } }
    });
    const productMap = new Map(products.map((p) => [p.id, p]));
    const activeSaleEvents = await getActiveSaleEvents(tx);

    const orderItemsData: Array<{
      productId: string;
      title: string;
      image: string;
      size: string;
      qty: number;
      price: number;
    }> = [];

    for (const item of normalizedItems) {
      const product = productMap.get(item.productId);
      if (!product || !product.published) {
        throw new HttpError(400, "One or more items are no longer available.");
      }
      if (!product.sizes.includes(item.size)) {
        throw new HttpError(400, `"${product.title}" is not available in size ${item.size}.`);
      }

      // Atomic stock deduction guarded by qty >= requested
      const updatedRows = await tx.$executeRaw`
        UPDATE "ProductStock" SET qty = qty - ${item.qty}
        WHERE "productId" = ${item.productId} AND size = ${item.size} AND qty >= ${item.qty}
      `;
      if (updatedRows === 0) {
        throw new HttpError(409, "Out of stock");
      }

      orderItemsData.push({
        productId: product.id,
        title: product.title,
        image: product.image,
        size: item.size,
        qty: item.qty,
        price: getDiscountedPrice(
          product.price,
          getBestActiveSaleEvent(activeSaleEvents, product.id)?.discountPercent ?? 0
        )
      });
    }

    const subtotal = orderItemsData.reduce((sum, i) => sum + i.price * i.qty, 0);

    let discount = 0;
    let appliedCouponCode: string | null = null;
    if (input.couponCode && input.couponCode.trim()) {
      const check = await validateCouponWithDb(tx, input.couponCode, subtotal);
      if (!check.valid) {
        throw new HttpError(400, check.reason);
      }
      discount = check.discount;
      appliedCouponCode = check.coupon.code;
      await tx.coupon.update({
        where: { code: appliedCouponCode },
        data: { usedCount: { increment: 1 } }
      });
    }

    const settings = await tx.storeSettings.findUnique({ where: { id: "default" } });
    const freeThreshold =
      settings?.freeShippingThreshold ?? DEFAULT_STORE_SETTINGS.freeShippingThreshold;
    const shippingFee = settings?.shippingFee ?? DEFAULT_STORE_SETTINGS.shippingFee;
    const defaultShipping = subtotal >= freeThreshold ? 0 : shippingFee;
    const orderedProducts = normalizedItems
      .map((item) => productMap.get(item.productId))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));
    const customShippingFees = orderedProducts
      .map((p) => p.shippingCost)
      .filter((fee): fee is number => fee !== null && fee !== undefined);
    const hasDefaultShippingProduct = orderedProducts.some(
      (p) => p.shippingCost === null || p.shippingCost === undefined
    );
    const shipping =
      customShippingFees.length === 0
        ? defaultShipping
        : Math.max(...customShippingFees, hasDefaultShippingProduct ? defaultShipping : 0);
    const total = Math.max(0, subtotal - discount + shipping);

    // Order ID from PostgreSQL sequence
    const seqRows = await tx.$queryRaw<Array<{ nextval: bigint }>>`SELECT nextval('order_seq')`;
    const seqNum = Number(seqRows[0].nextval);
    const year = new Date().getFullYear();
    const orderId = `MC-${year}-${String(seqNum).padStart(5, "0")}`;

    const created = await tx.order.create({
      data: {
        id: orderId,
        userId: user.id,
        customerName: user.name,
        customerEmail: user.email ?? "",
        customerMobile: user.mobile ?? resolvedAddress.mobile,
        subtotal,
        discount,
        shipping,
        total,
        couponCode: appliedCouponCode,
        addressSnapshot: resolvedAddress as unknown as Prisma.InputJsonValue,
        paymentMethod: input.paymentMethod,
        // Online orders become paid ONLY via verified Razorpay webhook; COD stays pending until delivered.
        paymentStatus: "pending",
        status: "placed",
        items: {
          create: orderItemsData
        },
        timeline: {
          create: {
            status: "placed",
            note: "Order placed",
            by: "customer"
          }
        }
      },
      include: {
        items: true,
        timeline: { orderBy: { at: "asc" } }
      }
    });

    return serializeOrder(created, { includeAdminNotes: false });
  },
  { maxWait: 10_000, timeout: 15_000 }
  );

  void notifyOrderPlaced(createdOrder).catch((err) => {
    logger.warn({ err, orderId: createdOrder.id }, "Failed to send order confirmation email");
  });

  return createdOrder;
}

export async function listMyOrders(userId: string): Promise<OrderDto[]> {
  const rows = await prisma.order.findMany({
    where: { userId },
    include: {
      items: true,
      timeline: { orderBy: { at: "asc" } }
    },
    orderBy: { createdAt: "desc" }
  });
  return rows.map((row) => serializeOrder(row, { includeAdminNotes: false }));
}

export async function getMyOrderById(orderId: string, userId: string): Promise<OrderDto> {
  const normalizedId = orderId.trim().toUpperCase();
  const row = await prisma.order.findFirst({
    where: { id: normalizedId, userId },
    include: {
      items: true,
      timeline: { orderBy: { at: "asc" } }
    }
  });
  if (!row) {
    throw new HttpError(404, "Order not found.");
  }
  return serializeOrder(row, { includeAdminNotes: false });
}

export async function cancelMyOrder(
  orderId: string,
  userId: string,
  reason?: string
): Promise<OrderDto> {
  const normalizedId = orderId.trim().toUpperCase();
  const existingTarget = await prisma.order.findFirst({
    where: { id: normalizedId, userId },
    select: {
      id: true,
      status: true,
      paymentStatus: true,
      razorpayPaymentId: true,
      total: true
    }
  });
  if (!existingTarget) {
    throw new HttpError(404, "Order not found.");
  }
  if (existingTarget.status !== "placed" && existingTarget.status !== "confirmed") {
    throw new HttpError(400, "This order can no longer be cancelled.");
  }

  if (existingTarget.paymentStatus === "paid" && existingTarget.razorpayPaymentId) {
    await refundRazorpayPaymentIfLive(existingTarget.razorpayPaymentId, {
      amountRupees: existingTarget.total,
      orderId: existingTarget.id
    });
  }

  const cancelled = await prisma.$transaction(async (tx) => {
    const target = await tx.order.findFirst({
      where: { id: normalizedId, userId },
      include: { items: true }
    });
    if (!target) {
      throw new HttpError(404, "Order not found.");
    }
    if (target.status !== "placed" && target.status !== "confirmed") {
      throw new HttpError(400, "This order can no longer be cancelled.");
    }

    // Concurrency-safe status guard so stock cannot be restored twice
    const nextPaymentStatus = target.paymentStatus === "paid" ? "refunded" : target.paymentStatus;
    const guard = await tx.order.updateMany({
      where: {
        id: normalizedId,
        userId,
        status: { in: ["placed", "confirmed"] }
      },
      data: {
        status: "cancelled",
        paymentStatus: nextPaymentStatus
      }
    });
    if (guard.count === 0) {
      throw new HttpError(400, "This order can no longer be cancelled.");
    }

    await restoreStockInTx(tx, target.items);

    await tx.orderTimelineEntry.create({
      data: {
        orderId: normalizedId,
        status: "cancelled",
        note: reason?.trim() || "Cancelled by customer",
        by: "customer"
      }
    });

    const updated = await tx.order.findUniqueOrThrow({
      where: { id: normalizedId },
      include: {
        items: true,
        timeline: { orderBy: { at: "asc" } }
      }
    });
    return serializeOrder(updated, { includeAdminNotes: false });
  });

  void notifyOrderStatusChanged(cancelled, reason?.trim() || "Cancelled by customer").catch(
    (err) => {
      logger.warn({ err, orderId: cancelled.id }, "Failed to send cancellation email");
    }
  );

  return cancelled;
}

export async function requestReturnMyOrder(
  orderId: string,
  userId: string,
  reason: string
): Promise<OrderDto> {
  const normalizedId = orderId.trim().toUpperCase();
  const trimmedReason = reason.trim();
  if (!trimmedReason) {
    throw new HttpError(400, "Please provide a reason for your return request.");
  }

  return prisma.$transaction(async (tx) => {
    const target = await tx.order.findFirst({
      where: { id: normalizedId, userId },
      include: { timeline: { orderBy: { at: "asc" } } }
    });
    if (!target) {
      throw new HttpError(404, "Order not found.");
    }
    if (target.status !== "delivered") {
      throw new HttpError(400, "Only delivered orders can be returned.");
    }

    const deliveredEntry = [...target.timeline]
      .reverse()
      .find((t) => t.status === "delivered");
    const deliveredAtMs = (deliveredEntry?.at ?? target.updatedAt).getTime();
    const daysSinceDelivery = (Date.now() - deliveredAtMs) / (1000 * 60 * 60 * 24);
    if (daysSinceDelivery > 7) {
      throw new HttpError(400, "The 7-day return window has passed for this order.");
    }

    const guard = await tx.order.updateMany({
      where: { id: normalizedId, userId, status: "delivered" },
      data: { status: "return_requested" }
    });
    if (guard.count === 0) {
      throw new HttpError(400, "Only delivered orders can be returned.");
    }

    await tx.orderTimelineEntry.create({
      data: {
        orderId: normalizedId,
        status: "return_requested",
        note: trimmedReason,
        by: "customer"
      }
    });

    const updated = await tx.order.findUniqueOrThrow({
      where: { id: normalizedId },
      include: {
        items: true,
        timeline: { orderBy: { at: "asc" } }
      }
    });
    return serializeOrder(updated, { includeAdminNotes: false });
  });
}

export async function trackOrderGuest(orderIdInput: string, contactInput: string): Promise<OrderDto> {
  const normalizedId = orderIdInput.trim().toUpperCase();
  const trimmedContact = contactInput.trim();
  const emailLower = isValidEmail(trimmedContact) ? trimmedContact.toLowerCase() : null;
  const mobileDigits = normalizeIndianMobile(trimmedContact);

  const matched = await prisma.order.findFirst({
    where: {
      id: normalizedId,
      OR: [
        ...(emailLower
          ? [{ customerEmail: { equals: emailLower, mode: "insensitive" as const } }]
          : []),
        ...(mobileDigits ? [{ customerMobile: mobileDigits }] : [])
      ]
    },
    include: {
      items: true,
      timeline: { orderBy: { at: "asc" } }
    }
  });

  if (!matched) {
    throw new HttpError(404, "No order matched that Order ID and email/mobile.");
  }

  return serializeOrder(matched, { includeAdminNotes: false });
}
