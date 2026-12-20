import { z } from "zod";
import { isValidEmail, normalizeIndianMobile } from "../../lib/crypto";

export const AdminSectionSchema = z.enum([
  "products", "orders", "customers", "reviews", "events", "coupons",
  "inventory", "traffic", "support", "activity", "settings", "employees"
]);

const StaffFieldsSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().optional(),
  mobile: z.string().trim().optional(),
  permissions: z.array(AdminSectionSchema).max(12).default([])
});

export const CreateStaffSchema = StaffFieldsSchema.extend({
  password: z.string().min(8).regex(/\d/).max(128).optional()
}).superRefine((value, ctx) => {
  if (!value.email && !value.mobile) {
    ctx.addIssue({ code: "custom", message: "Enter an email or mobile number." });
  }
  if (value.email && !isValidEmail(value.email)) {
    ctx.addIssue({ code: "custom", path: ["email"], message: "Enter a valid email address." });
  }
  if (value.mobile && !normalizeIndianMobile(value.mobile)) {
    ctx.addIssue({ code: "custom", path: ["mobile"], message: "Enter a valid 10-digit Indian mobile number." });
  }
});

export const UpdateStaffSchema = StaffFieldsSchema.partial();

export const StaffBlockSchema = z.object({ blocked: z.boolean() });

export const StaffManualPasswordSchema = z.object({
  password: z.string().min(8).regex(/\d/).max(128).optional()
});
