import type { Coupon, Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "../../lib/prisma";

export interface CouponDto {
  code: string;
  type: "percent" | "flat";
  value: number;
  minSubtotal: number;
  active: boolean;
  expiresAt?: string;
  usedCount: number;
}

export function serializeCoupon(row: Coupon): CouponDto {
  return {
    code: row.code,
    type: row.type,
    value: row.value,
    minSubtotal: row.minSubtotal,
    active: row.active,
    ...(row.expiresAt ? { expiresAt: row.expiresAt } : {}),
    usedCount: row.usedCount
  };
}

export function computeCouponDiscount(
  coupon: Pick<Coupon, "type" | "value">,
  subtotal: number
): number {
  if (coupon.type === "percent") {
    return Math.min(subtotal, Math.round((subtotal * coupon.value) / 100));
  }
  return Math.min(subtotal, coupon.value);
}

export type CouponValidationResult =
  | { valid: true; coupon: CouponDto; discount: number }
  | { valid: false; reason: string };

export async function validateCouponWithDb(
  db: PrismaClient | Prisma.TransactionClient,
  code: string,
  subtotal: number
): Promise<CouponValidationResult> {
  const normalized = code.trim().toUpperCase();
  if (!normalized) {
    return { valid: false, reason: "Enter a coupon code." };
  }

  const coupon = await db.coupon.findUnique({ where: { code: normalized } });
  if (!coupon) {
    return { valid: false, reason: "Coupon code not found." };
  }
  if (!coupon.active) {
    return { valid: false, reason: "This coupon is currently inactive." };
  }
  if (coupon.expiresAt) {
    const expTime = new Date(coupon.expiresAt).getTime();
    if (Number.isFinite(expTime) && expTime < Date.now()) {
      return { valid: false, reason: "This coupon has expired." };
    }
  }
  if (subtotal < coupon.minSubtotal) {
    return {
      valid: false,
      reason: `Minimum order subtotal of ₹${coupon.minSubtotal.toLocaleString("en-IN")} required.`
    };
  }

  return {
    valid: true,
    coupon: serializeCoupon(coupon),
    discount: computeCouponDiscount(coupon, subtotal)
  };
}

export async function computeSubtotalForItems(
  items: Array<{ productId: string; qty: number }>
): Promise<number> {
  const ids = Array.from(new Set(items.map((i) => i.productId)));
  const products = await prisma.product.findMany({
    where: { id: { in: ids }, published: true },
    select: { id: true, price: true }
  });
  const priceMap = new Map(products.map((p) => [p.id, p.price]));
  return items.reduce((sum, item) => sum + (priceMap.get(item.productId) ?? 0) * item.qty, 0);
}
