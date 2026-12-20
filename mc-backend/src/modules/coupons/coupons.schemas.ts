import { z } from "zod";
import { PRODUCT_SIZES } from "../../lib/constants";

export const ValidateCouponSchema = z
  .object({
    code: z.string().trim().max(64),
    subtotal: z.number().int().min(0).optional(),
    items: z
      .array(
        z.object({
          productId: z.string().min(1),
          size: z.enum(PRODUCT_SIZES),
          qty: z.number().int().positive().max(50)
        })
      )
      .optional()
  })
  .refine(
    (v) => v.subtotal !== undefined || (v.items && v.items.length > 0),
    "Subtotal or items are required to validate a coupon."
  );

export const UpsertCouponSchema = z.object({
  code: z.string().trim().min(1, "Coupon code is required.").max(64),
  originalCode: z.string().trim().max(64).optional().nullable(),
  type: z.enum(["percent", "flat"]),
  value: z.number().int().positive("Coupon value must be at least 1."),
  minSubtotal: z.number().int().min(0).default(0),
  active: z.boolean().default(true),
  expiresAt: z.string().trim().max(40).optional().nullable()
});
