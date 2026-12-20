import crypto from "crypto";
import type { OrderStatus, Prisma } from "@prisma/client";
import { PRODUCT_SIZES, type ProductSize } from "../../lib/constants";
import { hashPassword } from "../../lib/crypto";
import { HttpError } from "../../lib/errors";
import { logger } from "../../lib/logger";
import { notifyOrderStatusChanged } from "../../lib/notifications";
import { prisma } from "../../lib/prisma";
import { refundRazorpayPaymentIfLive } from "../payments/razorpay.client";
import { listAuditLogs, recordAuditLog, type AuditActor } from "../audit/audit.service";
import { serializeCoupon, type CouponDto } from "../coupons/coupons.service";
import {
  restoreStockInTx,
  serializeOrder,
  type OrderDto
} from "../orders/orders.service";
import { getAllowedNextStatuses } from "../orders/orders.transitions";
import { serializeProduct, slugifyTitle, type ProductDto } from "../products/products.service";
import { serializeReview, type ReviewDto } from "../reviews/reviews.service";
import { serializeSettings, type SettingsDto } from "../settings/settings.service";
import { serializeUser, type UserProfileDto } from "../users/users.service";

function getTotalStockFromRecord(
  sizes: ProductSize[],
  stock: Record<ProductSize, number>
): number {
  return sizes.reduce((sum, sz) => sum + (stock[sz] ?? 0), 0);
}

// ---------------- Products & Inventory ----------------

export async function adminListProducts(): Promise<ProductDto[]> {
  const rows = await prisma.product.findMany({
    include: { stockEntries: true },
    orderBy: { createdAt: "desc" }
  });
  return rows.map((product) => serializeProduct(product));
}

export async function adminCreateProduct(
  input: {
    title: string;
    slug: string;
    category: "men" | "women" | "accessories";
    color: string;
    price: number;
    compareAtPrice?: number | null;
    shippingCost?: number | null;
    specs: string;
    description: string;
    image: string;
    gallery: string[];
    sizes: ProductSize[];
    stock: Record<ProductSize, number>;
    featured: boolean;
    published: boolean;
  },
  actor: AuditActor
): Promise<ProductDto> {
  const titleTrim = input.title.trim();
  const baseSlug = slugifyTitle(input.slug || titleTrim);
  if (!baseSlug) throw new HttpError(400, "Product slug is required.");

  return prisma.$transaction(async (tx) => {
    const duplicateTitle = await tx.product.findFirst({
      where: { title: { equals: titleTrim, mode: "insensitive" } },
      select: { id: true }
    });
    if (duplicateTitle) {
      throw new HttpError(409, `A product titled "${titleTrim}" already exists.`);
    }

    const duplicateSlug = await tx.product.findFirst({
      where: { slug: { equals: baseSlug, mode: "insensitive" } },
      select: { id: true }
    });
    if (duplicateSlug) {
      throw new HttpError(409, `Slug "${baseSlug}" is already in use.`);
    }

    let id = baseSlug;
    const existingId = await tx.product.findUnique({ where: { id }, select: { id: true } });
    if (existingId) {
      id = `${id}-${Date.now().toString(36).slice(-4)}`;
    }

    const uniqueSizes = Array.from(new Set(input.sizes));
    const created = await tx.product.create({
      data: {
        id,
        slug: baseSlug,
        title: titleTrim,
        category: input.category,
        color: input.color.trim(),
        price: Math.round(input.price),
        compareAtPrice:
          input.compareAtPrice && input.compareAtPrice > 0
            ? Math.round(input.compareAtPrice)
            : null,
        shippingCost:
          input.shippingCost !== undefined && input.shippingCost !== null
            ? Math.max(0, Math.round(input.shippingCost))
            : null,
        specs: input.specs.trim(),
        description: input.description.trim(),
        image: input.image.trim(),
        gallery: input.gallery.map((u) => u.trim()).filter(Boolean),
        sizes: uniqueSizes,
        featured: input.featured,
        published: input.published,
        stockEntries: {
          create: PRODUCT_SIZES.map((size) => ({
            size,
            qty: Math.max(0, Math.round(input.stock[size] ?? 0))
          }))
        }
      },
      include: { stockEntries: true }
    });

    const dto = serializeProduct(created);
    await recordAuditLog(
      tx,
      actor,
      "Created product",
      "product",
      dto.id,
      `${dto.title} (${getTotalStockFromRecord(dto.sizes, dto.stock)} units)`
    );
    return dto;
  });
}

export async function adminUpdateProduct(
  id: string,
  patch: Partial<{
    title: string;
    slug: string;
    category: "men" | "women" | "accessories";
    color: string;
    price: number;
    compareAtPrice: number | null;
    shippingCost: number | null;
    specs: string;
    description: string;
    image: string;
    gallery: string[];
    sizes: ProductSize[];
    stock: Record<ProductSize, number>;
    featured: boolean;
    published: boolean;
  }>,
  actor: AuditActor
): Promise<ProductDto> {
  return prisma.$transaction(async (tx) => {
    const current = await tx.product.findUnique({
      where: { id },
      include: { stockEntries: true }
    });
    if (!current) throw new HttpError(404, "Product not found.");

    const currentDto = serializeProduct(current);
    const nextTitle = (patch.title ?? currentDto.title).trim();
    const nextSlug = slugifyTitle(patch.slug ?? currentDto.slug ?? nextTitle);
    if (!nextTitle) throw new HttpError(400, "Product title is required.");
    if (!nextSlug) throw new HttpError(400, "Product slug is required.");

    const duplicateTitle = await tx.product.findFirst({
      where: { id: { not: id }, title: { equals: nextTitle, mode: "insensitive" } },
      select: { id: true }
    });
    if (duplicateTitle) {
      throw new HttpError(409, `A product titled "${nextTitle}" already exists.`);
    }

    const duplicateSlug = await tx.product.findFirst({
      where: { id: { not: id }, slug: { equals: nextSlug, mode: "insensitive" } },
      select: { id: true }
    });
    if (duplicateSlug) {
      throw new HttpError(409, `Slug "${nextSlug}" is already in use.`);
    }

    const nextSizes = patch.sizes ? Array.from(new Set(patch.sizes)) : currentDto.sizes;
    if (nextSizes.length === 0) {
      throw new HttpError(400, "Select at least one product size.");
    }

    const nextCompareAtPrice =
      patch.compareAtPrice !== undefined
        ? patch.compareAtPrice && patch.compareAtPrice > 0
          ? Math.round(patch.compareAtPrice)
          : null
        : current.compareAtPrice;

    const nextShippingCost =
      patch.shippingCost !== undefined
        ? patch.shippingCost !== null
          ? Math.max(0, Math.round(patch.shippingCost))
          : null
        : current.shippingCost;

    await tx.product.update({
      where: { id },
      data: {
        title: nextTitle,
        slug: nextSlug,
        category: patch.category ?? current.category,
        color: (patch.color ?? current.color).trim(),
        price: patch.price !== undefined ? Math.round(patch.price) : current.price,
        compareAtPrice: nextCompareAtPrice,
        shippingCost: nextShippingCost,
        specs: (patch.specs ?? current.specs).trim(),
        description: (patch.description ?? current.description).trim(),
        image: (patch.image ?? current.image).trim(),
        gallery:
          patch.gallery !== undefined
            ? patch.gallery.map((u) => u.trim()).filter(Boolean)
            : current.gallery,
        sizes: nextSizes,
        featured: patch.featured ?? current.featured,
        published: patch.published ?? current.published
      }
    });

    if (patch.stock) {
      for (const size of PRODUCT_SIZES) {
        const qty = Math.max(0, Math.round(patch.stock[size] ?? 0));
        await tx.productStock.upsert({
          where: { productId_size: { productId: id, size } },
          create: { productId: id, size, qty },
          update: { qty }
        });
      }
    }

    const updated = await tx.product.findUniqueOrThrow({
      where: { id },
      include: { stockEntries: true }
    });
    const dto = serializeProduct(updated);
    await recordAuditLog(tx, actor, "Updated product", "product", id, dto.title);
    return dto;
  });
}

export async function adminDuplicateProduct(id: string, actor: AuditActor): Promise<ProductDto> {
  return prisma.$transaction(async (tx) => {
    const source = await tx.product.findUnique({
      where: { id },
      include: { stockEntries: true }
    });
    if (!source) throw new HttpError(404, "Product not found.");

    const suffix = Date.now().toString(36).slice(-4);
    const copyId = `${source.id}-copy-${suffix}`;
    const copySlug = `${source.slug}-copy-${suffix}`;
    const copyTitle = `${source.title} (Copy ${suffix.toUpperCase()})`;

    const created = await tx.product.create({
      data: {
        id: copyId,
        slug: copySlug,
        title: copyTitle,
        category: source.category,
        color: source.color,
        price: source.price,
        compareAtPrice: source.compareAtPrice,
        shippingCost: source.shippingCost,
        specs: source.specs,
        description: source.description,
        image: source.image,
        gallery: source.gallery,
        sizes: source.sizes,
        featured: false,
        published: false,
        stockEntries: {
          create: source.stockEntries.map((entry) => ({
            size: entry.size,
            qty: entry.qty
          }))
        }
      },
      include: { stockEntries: true }
    });

    const dto = serializeProduct(created);
    await recordAuditLog(tx, actor, "Duplicated product", "product", dto.id, dto.title);
    return dto;
  });
}

export async function adminDeleteProduct(id: string, actor: AuditActor): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const target = await tx.product.findUnique({ where: { id } });
    if (!target) return;
    await tx.product.delete({ where: { id } });
    await recordAuditLog(tx, actor, "Deleted product", "product", id, target.title);
  });
}

export async function adminBulkPublishProducts(
  ids: string[],
  published: boolean,
  actor: AuditActor
): Promise<ProductDto[]> {
  return prisma.$transaction(async (tx) => {
    await tx.product.updateMany({
      where: { id: { in: ids } },
      data: { published }
    });
    await recordAuditLog(
      tx,
      actor,
      published ? "Bulk published products" : "Bulk unpublished products",
      "product",
      undefined,
      `${ids.length} product(s)`
    );
    const rows = await tx.product.findMany({
      include: { stockEntries: true },
      orderBy: { createdAt: "desc" }
    });
    return rows.map((product) => serializeProduct(product));
  });
}

export async function adminBulkDeleteProducts(ids: string[], actor: AuditActor): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.product.deleteMany({
      where: { id: { in: ids } }
    });
    await recordAuditLog(
      tx,
      actor,
      "Bulk deleted products",
      "product",
      undefined,
      `${ids.length} product(s)`
    );
  });
}

export async function adminUpdateInventoryBulk(
  updates: Array<{ productId: string; stock: Record<ProductSize, number> }>,
  actor: AuditActor
): Promise<ProductDto[]> {
  return prisma.$transaction(async (tx) => {
    for (const entry of updates) {
      const exists = await tx.product.findUnique({
        where: { id: entry.productId },
        select: { id: true }
      });
      if (!exists) continue;
      for (const size of PRODUCT_SIZES) {
        const qty = Math.max(0, Math.round(entry.stock[size] ?? 0));
        await tx.productStock.upsert({
          where: { productId_size: { productId: entry.productId, size } },
          create: { productId: entry.productId, size, qty },
          update: { qty }
        });
      }
    }

    await recordAuditLog(
      tx,
      actor,
      "Updated inventory stock",
      "product",
      undefined,
      `${updates.length} product(s) adjusted`
    );

    const rows = await tx.product.findMany({
      include: { stockEntries: true },
      orderBy: { createdAt: "desc" }
    });
    return rows.map((product) => serializeProduct(product));
  });
}

// ---------------- Orders ----------------

export async function adminListOrders(): Promise<OrderDto[]> {
  const rows = await prisma.order.findMany({
    include: {
      items: true,
      timeline: { orderBy: { at: "asc" } }
    },
    orderBy: { createdAt: "desc" }
  });
  return rows.map((row) => serializeOrder(row, { includeAdminNotes: true }));
}

export async function adminGetOrder(orderId: string): Promise<OrderDto> {
  const normalizedId = orderId.trim().toUpperCase();
  const row = await prisma.order.findUnique({
    where: { id: normalizedId },
    include: {
      items: true,
      timeline: { orderBy: { at: "asc" } }
    }
  });
  if (!row) throw new HttpError(404, "Order not found.");
  return serializeOrder(row, { includeAdminNotes: true });
}

export async function adminUpdateOrderStatus(
  orderId: string,
  nextStatus: OrderStatus,
  opts: {
    note?: string;
    courier?: string;
    trackingNumber?: string;
    expectedDelivery?: string;
    refundPayment?: boolean;
  },
  actor: AuditActor
): Promise<OrderDto> {
  const normalizedId = orderId.trim().toUpperCase();
  const existingForRefund = await prisma.order.findUnique({
    where: { id: normalizedId },
    select: {
      id: true,
      status: true,
      paymentStatus: true,
      razorpayPaymentId: true,
      total: true
    }
  });
  if (!existingForRefund) throw new HttpError(404, "Order not found.");

  if (
    (nextStatus === "cancelled" || nextStatus === "returned") &&
    opts.refundPayment &&
    existingForRefund.paymentStatus === "paid" &&
    existingForRefund.razorpayPaymentId
  ) {
    await refundRazorpayPaymentIfLive(existingForRefund.razorpayPaymentId, {
      amountRupees: existingForRefund.total,
      orderId: existingForRefund.id
    });
  }

  const updatedDto = await prisma.$transaction(async (tx) => {
    const target = await tx.order.findUnique({
      where: { id: normalizedId },
      include: { items: true }
    });
    if (!target) throw new HttpError(404, "Order not found.");

    const allowed = getAllowedNextStatuses(target.status);
    if (!allowed.includes(nextStatus)) {
      throw new HttpError(
        400,
        `Cannot transition order from "${target.status}" to "${nextStatus}".`
      );
    }

    const courier = (opts.courier ?? target.courier ?? "").trim();
    const trackingNumber = (opts.trackingNumber ?? target.trackingNumber ?? "").trim();
    const expectedDelivery = (opts.expectedDelivery ?? target.expectedDelivery ?? "").trim();

    if (nextStatus === "shipped" && (!courier || !trackingNumber)) {
      throw new HttpError(
        400,
        "Courier and tracking number are required when marking an order as Shipped."
      );
    }

    let nextPaymentStatus = target.paymentStatus;
    if (
      (nextStatus === "cancelled" || nextStatus === "returned") &&
      opts.refundPayment &&
      target.paymentStatus === "paid"
    ) {
      nextPaymentStatus = "refunded";
    }

    // Atomic concurrency guard against duplicate transitions
    const guard = await tx.order.updateMany({
      where: { id: normalizedId, status: target.status },
      data: {
        status: nextStatus,
        courier: courier || null,
        trackingNumber: trackingNumber || null,
        expectedDelivery: expectedDelivery || null,
        paymentStatus: nextPaymentStatus
      }
    });
    if (guard.count === 0) {
      throw new HttpError(409, "Order status was modified concurrently. Please refresh.");
    }

    if (nextStatus === "cancelled") {
      await restoreStockInTx(tx, target.items);
    }

    await tx.orderTimelineEntry.create({
      data: {
        orderId: normalizedId,
        status: nextStatus,
        note: opts.note?.trim() || null,
        by: "admin"
      }
    });

    await recordAuditLog(
      tx,
      actor,
      `Updated order status to ${nextStatus}`,
      "order",
      normalizedId,
      opts.note?.trim() || undefined
    );

    const updated = await tx.order.findUniqueOrThrow({
      where: { id: normalizedId },
      include: {
        items: true,
        timeline: { orderBy: { at: "asc" } }
      }
    });
    return serializeOrder(updated, { includeAdminNotes: true });
  });

  void notifyOrderStatusChanged(updatedDto, opts.note?.trim()).catch((err) => {
    logger.warn({ err, orderId: updatedDto.id }, "Failed to send order status email");
  });

  return updatedDto;
}

export async function adminBulkUpdateOrderStatus(
  orderIds: string[],
  nextStatus: OrderStatus,
  actor: AuditActor
): Promise<{ updatedCount: number; skippedCount: number }> {
  const normalizedIds = Array.from(new Set(orderIds.map((id) => id.trim().toUpperCase())));
  return prisma.$transaction(async (tx) => {
    const orders = await tx.order.findMany({
      where: { id: { in: normalizedIds } },
      include: { items: true }
    });

    let updatedCount = 0;
    let skippedCount = 0;

    for (const order of orders) {
      const allowed = getAllowedNextStatuses(order.status);
      if (!allowed.includes(nextStatus)) {
        skippedCount++;
        continue;
      }
      if (nextStatus === "shipped" && (!order.courier || !order.trackingNumber)) {
        skippedCount++;
        continue;
      }

      const guard = await tx.order.updateMany({
        where: { id: order.id, status: order.status },
        data: { status: nextStatus }
      });
      if (guard.count === 0) {
        skippedCount++;
        continue;
      }

      if (nextStatus === "cancelled") {
        await restoreStockInTx(tx, order.items);
      }

      await tx.orderTimelineEntry.create({
        data: {
          orderId: order.id,
          status: nextStatus,
          note: "Bulk status update",
          by: "admin"
        }
      });
      updatedCount++;
    }

    await recordAuditLog(
      tx,
      actor,
      `Bulk updated ${updatedCount} order(s) to ${nextStatus}`,
      "order",
      undefined,
      skippedCount > 0 ? `${skippedCount} skipped` : undefined
    );

    return { updatedCount, skippedCount };
  });
}

export async function adminUpdateOrderShipping(
  orderId: string,
  shipping: {
    courier?: string;
    trackingNumber?: string;
    expectedDelivery?: string;
    shipping?: number;
  },
  actor: AuditActor
): Promise<OrderDto> {
  const normalizedId = orderId.trim().toUpperCase();
  return prisma.$transaction(async (tx) => {
    const existing = await tx.order.findUnique({ where: { id: normalizedId } });
    if (!existing) throw new HttpError(404, "Order not found.");

    const nextShipping =
      shipping.shipping !== undefined
        ? Math.max(0, Math.round(shipping.shipping))
        : existing.shipping;
    const nextTotal = Math.max(0, existing.subtotal - existing.discount + nextShipping);

    const updated = await tx.order.update({
      where: { id: normalizedId },
      data: {
        ...(shipping.courier !== undefined
          ? { courier: shipping.courier.trim() || null }
          : {}),
        ...(shipping.trackingNumber !== undefined
          ? { trackingNumber: shipping.trackingNumber.trim() || null }
          : {}),
        ...(shipping.expectedDelivery !== undefined
          ? { expectedDelivery: shipping.expectedDelivery.trim() || null }
          : {}),
        ...(shipping.shipping !== undefined
          ? { shipping: nextShipping, total: nextTotal }
          : {})
      },
      include: {
        items: true,
        timeline: { orderBy: { at: "asc" } }
      }
    });

    const details: string[] = [];
    if (updated.trackingNumber) {
      details.push(`${updated.courier || "Courier"} • ${updated.trackingNumber}`);
    }
    if (shipping.shipping !== undefined && existing.shipping !== nextShipping) {
      details.push(`Shipping ₹${existing.shipping} → ₹${nextShipping}`);
    }

    await recordAuditLog(
      tx,
      actor,
      "Updated order shipping details",
      "order",
      normalizedId,
      details.length > 0 ? details.join(" · ") : undefined
    );

    return serializeOrder(updated, { includeAdminNotes: true });
  });
}

export async function adminDeleteOrder(orderId: string, actor: AuditActor): Promise<void> {
  const normalizedId = orderId.trim().toUpperCase();
  await prisma.$transaction(async (tx) => {
    const existing = await tx.order.findUnique({
      where: { id: normalizedId },
      include: { items: true }
    });
    if (!existing) throw new HttpError(404, "Order not found.");

    if (existing.status !== "cancelled" && existing.status !== "returned") {
      await restoreStockInTx(tx, existing.items);
    }

    await tx.order.delete({ where: { id: normalizedId } });

    await recordAuditLog(
      tx,
      actor,
      "Deleted order",
      "order",
      normalizedId,
      `${existing.customerName} • ₹${existing.total}`
    );
  });
}

export async function adminBulkDeleteOrders(
  orderIds: string[],
  actor: AuditActor
): Promise<{ deletedCount: number }> {
  let deletedCount = 0;
  for (const id of orderIds) {
    try {
      await adminDeleteOrder(id, actor);
      deletedCount++;
    } catch (err) {
      if (err instanceof HttpError && err.statusCode === 404) {
        continue;
      }
      throw err;
    }
  }
  return { deletedCount };
}

export async function adminUpdateOrderPaymentStatus(
  orderId: string,
  paymentStatus: "pending" | "paid" | "refunded",
  actor: AuditActor
): Promise<OrderDto> {
  const normalizedId = orderId.trim().toUpperCase();
  return prisma.$transaction(async (tx) => {
    const existing = await tx.order.findUnique({ where: { id: normalizedId } });
    if (!existing) throw new HttpError(404, "Order not found.");

    if (paymentStatus === "paid") {
      if (existing.paymentMethod !== "COD") {
        throw new HttpError(
          400,
          "Online orders become paid only via a verified Razorpay webhook."
        );
      }
      if (existing.status !== "delivered") {
        throw new HttpError(400, "COD payment can be marked paid only after delivery.");
      }
    }

    const updated = await tx.order.update({
      where: { id: normalizedId },
      data: { paymentStatus },
      include: {
        items: true,
        timeline: { orderBy: { at: "asc" } }
      }
    });

    await recordAuditLog(
      tx,
      actor,
      `Marked payment as ${paymentStatus}`,
      "order",
      normalizedId
    );

    return serializeOrder(updated, { includeAdminNotes: true });
  });
}

export async function adminUpdateOrderNotes(
  orderId: string,
  adminNotes: string,
  actor: AuditActor
): Promise<OrderDto> {
  const normalizedId = orderId.trim().toUpperCase();
  return prisma.$transaction(async (tx) => {
    const existing = await tx.order.findUnique({ where: { id: normalizedId } });
    if (!existing) throw new HttpError(404, "Order not found.");

    const updated = await tx.order.update({
      where: { id: normalizedId },
      data: { adminNotes: adminNotes.trim() || null },
      include: {
        items: true,
        timeline: { orderBy: { at: "asc" } }
      }
    });

    await recordAuditLog(tx, actor, "Updated internal order notes", "order", normalizedId);
    return serializeOrder(updated, { includeAdminNotes: true });
  });
}

// ---------------- Customers & Admin Guards ----------------

export async function adminListCustomers(): Promise<UserProfileDto[]> {
  const rows = await prisma.user.findMany({
    where: { role: { not: "staff" } },
    include: {
      addresses: {
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }]
      }
    },
    orderBy: { createdAt: "desc" }
  });
  return rows.map(serializeUser);
}

export async function adminGetCustomer(userId: string): Promise<UserProfileDto> {
  const row = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      addresses: {
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }]
      }
    }
  });
  if (!row || row.role === "staff") throw new HttpError(404, "Customer not found.");
  return serializeUser(row);
}

export async function adminSetUserBlocked(
  userId: string,
  blocked: boolean,
  actor: AuditActor
): Promise<UserProfileDto> {
  if (userId === actor.id && blocked) {
    throw new HttpError(400, "You cannot block your own admin account.");
  }

  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: userId } });
    if (!target || target.role === "staff") throw new HttpError(404, "Customer not found.");

    if (target.role === "admin" && blocked) {
      const activeAdmins = await tx.user.count({
        where: { role: "admin", blocked: false }
      });
      if (activeAdmins <= 1) {
        throw new HttpError(400, "At least one active admin account is required.");
      }
    }

    const updated = await tx.user.update({
      where: { id: userId },
      data: { blocked },
      include: {
        addresses: {
          orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }]
        }
      }
    });

    if (blocked) {
      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() }
      });
    }

    await recordAuditLog(
      tx,
      actor,
      blocked ? "Blocked user" : "Unblocked user",
      "user",
      userId,
      `${target.name} (${target.email ?? target.mobile ?? target.id})`
    );

    return serializeUser(updated);
  });
}

export async function adminSetUserRole(
  userId: string,
  role: "customer" | "admin",
  actor: AuditActor
): Promise<UserProfileDto> {
  if (userId === actor.id && role !== "admin") {
    throw new HttpError(400, "You cannot demote your own admin account.");
  }

  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: userId } });
    if (!target || target.role === "staff") throw new HttpError(404, "User not found.");

    if (target.role === "admin" && role !== "admin") {
      const activeAdmins = await tx.user.count({
        where: { role: "admin", blocked: false }
      });
      if (activeAdmins <= 1) {
        throw new HttpError(400, "Cannot demote the last admin.");
      }
    }

    const updated = await tx.user.update({
      where: { id: userId },
      data: { role },
      include: {
        addresses: {
          orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }]
        }
      }
    });

    await recordAuditLog(
      tx,
      actor,
      role === "admin" ? "Promoted user to admin" : "Demoted admin to customer",
      "user",
      userId,
      `${target.name} (${target.email ?? target.mobile ?? target.id})`
    );

    return serializeUser(updated);
  });
}

export async function adminResetUserPassword(
  userId: string,
  actor: AuditActor
): Promise<string> {
  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: userId } });
    if (!target) throw new HttpError(404, "User not found.");

    const tempPassword = `Mc${crypto.randomInt(100000, 999999)}`;
    const passwordHash = await hashPassword(tempPassword);

    await tx.user.update({
      where: { id: userId },
      data: { passwordHash }
    });
    await tx.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() }
    });

    await recordAuditLog(
      tx,
      actor,
      "Reset user password",
      "user",
      userId,
      `Temporary password generated for ${target.email ?? target.mobile ?? target.id}`
    );

    return tempPassword;
  });
}

// ---------------- Coupons ----------------

export async function adminListCoupons(): Promise<CouponDto[]> {
  const rows = await prisma.coupon.findMany({
    orderBy: { createdAt: "desc" }
  });
  return rows.map(serializeCoupon);
}

export async function adminUpsertCoupon(
  input: {
    code: string;
    originalCode?: string | null;
    type: "percent" | "flat";
    value: number;
    minSubtotal: number;
    active: boolean;
    expiresAt?: string | null;
  },
  actor: AuditActor
): Promise<CouponDto> {
  const normalizedCode = input.code.trim().toUpperCase();
  const originalNormalized = input.originalCode?.trim().toUpperCase() || null;

  return prisma.$transaction(async (tx) => {
    const conflict = await tx.coupon.findUnique({ where: { code: normalizedCode } });
    if (conflict && (!originalNormalized || conflict.code !== originalNormalized)) {
      throw new HttpError(409, `Coupon "${normalizedCode}" already exists.`);
    }

    let saved;
    if (originalNormalized) {
      const prev = await tx.coupon.findUnique({ where: { code: originalNormalized } });
      if (!prev) throw new HttpError(404, "Coupon not found.");

      if (originalNormalized !== normalizedCode) {
        await tx.coupon.delete({ where: { code: originalNormalized } });
        saved = await tx.coupon.create({
          data: {
            code: normalizedCode,
            type: input.type,
            value: Math.max(1, Math.round(input.value)),
            minSubtotal: Math.max(0, Math.round(input.minSubtotal)),
            active: input.active,
            expiresAt: input.expiresAt?.trim() || null,
            usedCount: prev.usedCount
          }
        });
      } else {
        saved = await tx.coupon.update({
          where: { code: normalizedCode },
          data: {
            type: input.type,
            value: Math.max(1, Math.round(input.value)),
            minSubtotal: Math.max(0, Math.round(input.minSubtotal)),
            active: input.active,
            expiresAt: input.expiresAt?.trim() || null
          }
        });
      }

      await recordAuditLog(
        tx,
        actor,
        "Updated coupon",
        "coupon",
        saved.code,
        `${saved.type === "percent" ? `${saved.value}%` : `₹${saved.value}`} off`
      );
    } else {
      saved = await tx.coupon.create({
        data: {
          code: normalizedCode,
          type: input.type,
          value: Math.max(1, Math.round(input.value)),
          minSubtotal: Math.max(0, Math.round(input.minSubtotal)),
          active: input.active,
          expiresAt: input.expiresAt?.trim() || null,
          usedCount: 0
        }
      });

      await recordAuditLog(
        tx,
        actor,
        "Created coupon",
        "coupon",
        saved.code,
        `${saved.type === "percent" ? `${saved.value}%` : `₹${saved.value}`} off`
      );
    }

    return serializeCoupon(saved);
  });
}

export async function adminToggleCoupon(code: string, actor: AuditActor): Promise<CouponDto> {
  const normalizedCode = code.trim().toUpperCase();
  return prisma.$transaction(async (tx) => {
    const target = await tx.coupon.findUnique({ where: { code: normalizedCode } });
    if (!target) throw new HttpError(404, "Coupon not found.");

    const updated = await tx.coupon.update({
      where: { code: normalizedCode },
      data: { active: !target.active }
    });

    await recordAuditLog(
      tx,
      actor,
      updated.active ? "Activated coupon" : "Deactivated coupon",
      "coupon",
      normalizedCode
    );
    return serializeCoupon(updated);
  });
}

export async function adminDeleteCoupon(code: string, actor: AuditActor): Promise<void> {
  const normalizedCode = code.trim().toUpperCase();
  await prisma.$transaction(async (tx) => {
    const target = await tx.coupon.findUnique({ where: { code: normalizedCode } });
    if (!target) return;
    await tx.coupon.delete({ where: { code: normalizedCode } });
    await recordAuditLog(tx, actor, "Deleted coupon", "coupon", normalizedCode);
  });
}

// ---------------- Settings & Export ----------------

export async function adminUpdateSettings(
  patch: Partial<{
    storeName: string;
    freeShippingThreshold: number;
    shippingFee: number;
    lowStockThreshold: number;
    supportEmail: string;
    supportPhone: string;
    announcement: string | null;
    whatsappUrl: string | null;
    instagramUrl: string | null;
    facebookUrl: string | null;
    twitterUrl: string | null;
  }>,
  actor: AuditActor
): Promise<SettingsDto> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.storeSettings.findUnique({ where: { id: "default" } });
    const data: Prisma.StoreSettingsUpdateInput = {
      ...(patch.storeName !== undefined ? { storeName: patch.storeName.trim() } : {}),
      ...(patch.freeShippingThreshold !== undefined
        ? { freeShippingThreshold: Math.max(0, Math.round(patch.freeShippingThreshold)) }
        : {}),
      ...(patch.shippingFee !== undefined
        ? { shippingFee: Math.max(0, Math.round(patch.shippingFee)) }
        : {}),
      ...(patch.lowStockThreshold !== undefined
        ? { lowStockThreshold: Math.max(1, Math.round(patch.lowStockThreshold)) }
        : {}),
      ...(patch.supportEmail !== undefined ? { supportEmail: patch.supportEmail.trim() } : {}),
      ...(patch.supportPhone !== undefined ? { supportPhone: patch.supportPhone.trim() } : {}),
      ...(patch.announcement !== undefined
        ? { announcement: patch.announcement?.trim() || null }
        : {}),
      ...(patch.whatsappUrl !== undefined
        ? { whatsappUrl: patch.whatsappUrl?.trim() || null }
        : {}),
      ...(patch.instagramUrl !== undefined
        ? { instagramUrl: patch.instagramUrl?.trim() || null }
        : {}),
      ...(patch.facebookUrl !== undefined
        ? { facebookUrl: patch.facebookUrl?.trim() || null }
        : {}),
      ...(patch.twitterUrl !== undefined
        ? { twitterUrl: patch.twitterUrl?.trim() || null }
        : {})
    };

    const updated = existing
      ? await tx.storeSettings.update({ where: { id: "default" }, data })
      : await tx.storeSettings.create({
          data: {
            id: "default",
            storeName: (patch.storeName ?? "MORRIS MILLER").trim(),
            freeShippingThreshold: Math.max(0, Math.round(patch.freeShippingThreshold ?? 1999)),
            shippingFee: Math.max(0, Math.round(patch.shippingFee ?? 99)),
            lowStockThreshold: Math.max(1, Math.round(patch.lowStockThreshold ?? 5)),
            supportEmail: (patch.supportEmail ?? "support@martincortis.com").trim(),
            supportPhone: (patch.supportPhone ?? "+91 6202477456").trim(),
            announcement: patch.announcement?.trim() || null,
            whatsappUrl: patch.whatsappUrl?.trim() || null,
            instagramUrl: patch.instagramUrl?.trim() || null,
            facebookUrl: patch.facebookUrl?.trim() || null,
            twitterUrl: patch.twitterUrl?.trim() || null
          }
        });

    await recordAuditLog(
      tx,
      actor,
      "Updated store settings",
      "settings",
      "store-settings",
      `Free shipping >= ₹${updated.freeShippingThreshold}, fee ₹${updated.shippingFee}`
    );

    return serializeSettings(updated);
  });
}

export async function adminExportSnapshot() {
  const [products, users, orders, coupons, settingsRow, activity] = await Promise.all([
    adminListProducts(),
    adminListCustomers(),
    adminListOrders(),
    adminListCoupons(),
    prisma.storeSettings.findUnique({ where: { id: "default" } }),
    listAuditLogs(500)
  ]);

  return {
    version: 1 as const,
    exportedAt: new Date().toISOString(),
    products,
    users,
    orders,
    orderCounter: orders.length,
    coupons,
    settings: settingsRow
      ? serializeSettings(settingsRow)
      : {
          storeName: "MORRIS MILLER",
          freeShippingThreshold: 1999,
          shippingFee: 99,
          lowStockThreshold: 5,
          supportEmail: "support@martincortis.com",
          supportPhone: "+91 6202477456"
        },
    activity
  };
}

// ---------------- Reviews Moderation ----------------

export async function adminListReviews(): Promise<ReviewDto[]> {
  const rows = await prisma.review.findMany({
    include: { product: { select: { title: true } } },
    orderBy: { createdAt: "desc" },
    take: 500
  });
  return rows.map(serializeReview);
}

export async function adminSetReviewPublished(
  id: string,
  published: boolean,
  actor: AuditActor
): Promise<ReviewDto> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.review.findUnique({ where: { id } });
    if (!existing) {
      throw new HttpError(404, "Review not found.");
    }
    const updated = await tx.review.update({
      where: { id },
      data: { published },
      include: { product: { select: { title: true } } }
    });
    await recordAuditLog(
      tx,
      actor,
      published ? "Published review" : "Hidden review",
      "review",
      id,
      `${updated.authorName} (${updated.rating}★)`
    );
    return serializeReview(updated);
  });
}

export async function adminDeleteReview(id: string, actor: AuditActor): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.review.findUnique({ where: { id } });
    if (!existing) {
      throw new HttpError(404, "Review not found.");
    }
    await tx.review.delete({ where: { id } });
    await recordAuditLog(
      tx,
      actor,
      "Deleted review",
      "review",
      id,
      `${existing.authorName} (${existing.rating}★)`
    );
  });
}
