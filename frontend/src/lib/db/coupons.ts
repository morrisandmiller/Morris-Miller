import type { AdminActor, Coupon } from "../../types";
import { apiFetch } from "../api";
import { notifyDbChange, STORAGE_KEYS } from "./storage";

export async function listCoupons(): Promise<Coupon[]> {
  return apiFetch<Coupon[]>("/api/admin/coupons", { auth: true });
}

export function computeCouponDiscount(coupon: Coupon, subtotal: number): number {
  if (coupon.type === "percent") {
    return Math.min(subtotal, Math.round((subtotal * coupon.value) / 100));
  }
  return Math.min(subtotal, coupon.value);
}

export async function validateCouponCode(
  code: string,
  subtotal: number
): Promise<{ valid: true; coupon: Coupon; discount: number } | { valid: false; reason: string }> {
  return apiFetch("/api/coupons/validate", {
    method: "POST",
    body: JSON.stringify({ code, subtotal: Math.max(0, Math.round(subtotal)) })
  });
}

export async function upsertCoupon(
  input: Omit<Coupon, "usedCount"> & { usedCount?: number },
  originalCode: string | null,
  _actor: AdminActor
): Promise<Coupon> {
  void _actor;
  const saved = await apiFetch<Coupon>("/api/admin/coupons", {
    method: "POST",
    auth: true,
    body: JSON.stringify({
      code: input.code,
      originalCode,
      type: input.type,
      value: Math.max(1, Math.round(input.value)),
      minSubtotal: Math.max(0, Math.round(input.minSubtotal)),
      active: input.active,
      expiresAt: input.expiresAt?.trim() || null
    })
  });
  notifyDbChange(STORAGE_KEYS.COUPONS);
  return saved;
}

export async function toggleCouponActive(
  code: string,
  _actor: AdminActor
): Promise<Coupon> {
  void _actor;
  const updated = await apiFetch<Coupon>(
    `/api/admin/coupons/${encodeURIComponent(code)}/toggle`,
    {
      method: "POST",
      auth: true
    }
  );
  notifyDbChange(STORAGE_KEYS.COUPONS);
  return updated;
}

export async function deleteCoupon(code: string, _actor: AdminActor): Promise<void> {
  void _actor;
  await apiFetch(`/api/admin/coupons/${encodeURIComponent(code)}`, {
    method: "DELETE",
    auth: true
  });
  notifyDbChange(STORAGE_KEYS.COUPONS);
}
