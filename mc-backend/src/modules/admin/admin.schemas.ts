import { z } from "zod";

export const AdminOrderStatusSchema = z.object({
  status: z.enum([
    "placed",
    "confirmed",
    "packed",
    "shipped",
    "out_for_delivery",
    "delivered",
    "cancelled",
    "return_requested",
    "returned"
  ]),
  note: z.string().trim().max(500).optional(),
  courier: z.string().trim().max(100).optional(),
  trackingNumber: z.string().trim().max(120).optional(),
  expectedDelivery: z.string().trim().max(40).optional(),
  refundPayment: z.boolean().optional()
});

export const AdminBulkOrderStatusSchema = z.object({
  orderIds: z.array(z.string().min(1)).min(1),
  status: AdminOrderStatusSchema.shape.status
});

export const AdminOrderShippingSchema = z.object({
  courier: z.string().trim().max(100).optional(),
  trackingNumber: z.string().trim().max(120).optional(),
  expectedDelivery: z.string().trim().max(40).optional(),
  shipping: z.coerce.number().int().min(0).max(100_000).optional()
});

export const AdminOrderPaymentSchema = z.object({
  paymentStatus: z.enum(["pending", "paid", "refunded"])
});

export const AdminOrderNotesSchema = z.object({
  adminNotes: z.string().max(4000)
});

export const AdminBlockUserSchema = z.object({
  blocked: z.boolean()
});

export const AdminRoleUserSchema = z.object({
  role: z.enum(["customer", "admin"])
});

export const AdminReviewPublishSchema = z.object({
  published: z.boolean()
});
