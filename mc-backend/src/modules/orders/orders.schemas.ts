import { z } from "zod";
import { PRODUCT_SIZES } from "../../lib/constants";
import { isValidEmail, normalizeIndianMobile } from "../../lib/crypto";
import { AddressInputSchema } from "../users/users.schemas";

export const CreateOrderSchema = z
  .object({
    items: z
      .array(
        z.object({
          productId: z.string().min(1, "Product ID is required."),
          size: z.enum(PRODUCT_SIZES),
          qty: z.number().int().positive().max(20, "Maximum quantity per item is 20.")
        })
      )
      .min(1, "Your bag is empty."),
    addressId: z.string().min(1).optional(),
    address: AddressInputSchema.optional(),
    paymentMethod: z.enum(["COD", "UPI", "CARD"]),
    couponCode: z.string().trim().max(64).optional(),
    saveAddress: z.boolean().optional().default(true)
  })
  .refine((v) => Boolean(v.addressId || v.address), "Delivery address is required.");

export const CancelOrderSchema = z.object({
  reason: z.string().trim().max(500).optional()
});

export const ReturnOrderSchema = z.object({
  reason: z.string().trim().min(1, "Please provide a reason for your return request.").max(500)
});

export const GuestTrackSchema = z.object({
  orderId: z.string().trim().min(1, "Enter your Order ID (for example MC-2026-00001).").max(64),
  contact: z
    .string()
    .trim()
    .min(1, "Enter the email or 10-digit mobile number used for the order.")
    .refine(
      (v) => isValidEmail(v) || normalizeIndianMobile(v) !== null,
      "Enter a valid email or 10-digit mobile number."
    )
});
