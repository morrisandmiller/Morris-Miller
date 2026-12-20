import { z } from "zod";
import { isValidEmail, normalizeIndianMobile } from "../../lib/crypto";

export const SignupSchema = z.object({
  name: z.string().trim().min(1, "Enter your full name.").max(120),
  email: z
    .string()
    .trim()
    .refine(isValidEmail, "Enter a valid email address."),
  mobile: z
    .string()
    .trim()
    .refine((v) => normalizeIndianMobile(v) !== null, "Enter a valid 10-digit Indian mobile number."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters and include a number.")
    .regex(/\d/, "Password must be at least 8 characters and include a number.")
    .max(128)
});

export const LoginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, "Enter your email or 10-digit mobile number.")
    .refine(
      (v) => isValidEmail(v) || normalizeIndianMobile(v) !== null,
      "Enter a valid email or 10-digit +91 mobile number."
    ),
  password: z.string().min(1, "Enter your password.").max(128),
  rememberMe: z.boolean().optional().default(false)
});

export const OtpRequestSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, "Enter your email or 10-digit mobile number.")
    .refine(
      (v) => isValidEmail(v) || normalizeIndianMobile(v) !== null,
      "Enter a valid email or 10-digit +91 mobile number."
    )
});

export const OtpVerifySchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, "Enter your email or 10-digit mobile number.")
    .refine(
      (v) => isValidEmail(v) || normalizeIndianMobile(v) !== null,
      "Enter a valid email or 10-digit +91 mobile number."
    ),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit verification code.")
});

export const ForgotPasswordSchema = OtpRequestSchema;

export const ResetPasswordSchema = z.object({
  identifier: OtpVerifySchema.shape.identifier,
  code: OtpVerifySchema.shape.code,
  newPassword: SignupSchema.shape.password
});
