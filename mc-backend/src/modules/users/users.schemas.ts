import { z } from "zod";
import { isValidEmail, normalizeIndianMobile } from "../../lib/crypto";

export const AddressInputSchema = z.object({
  fullName: z.string().trim().min(1, "Full name is required.").max(120),
  mobile: z
    .string()
    .trim()
    .refine((v) => normalizeIndianMobile(v) !== null, "Enter a valid 10-digit Indian mobile number."),
  line1: z.string().trim().min(1, "Address line 1 is required.").max(250),
  line2: z.string().trim().max(250).optional(),
  city: z.string().trim().min(1, "City is required.").max(100),
  state: z.string().trim().min(1, "State is required.").max(100),
  pincode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter a valid 6-digit pincode."),
  isDefault: z.boolean().optional().default(false)
});

export const AddressPatchSchema = AddressInputSchema.partial();

export const UpdateMeSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(120).optional(),
  email: z
    .string()
    .trim()
    .refine(isValidEmail, "Enter a valid email address.")
    .optional(),
  mobile: z
    .string()
    .trim()
    .refine((v) => normalizeIndianMobile(v) !== null, "Enter a valid 10-digit Indian mobile number.")
    .optional(),
  addresses: z.array(AddressInputSchema.extend({ id: z.string().optional() })).optional()
});

export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password.").max(128),
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters and include a number.")
    .regex(/\d/, "Password must be at least 8 characters and include a number.")
    .max(128)
});
