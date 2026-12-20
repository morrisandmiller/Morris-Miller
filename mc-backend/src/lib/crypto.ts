import crypto from "crypto";
import bcrypt from "bcrypt";
import { env } from "./env";

const BCRYPT_ROUNDS = env.NODE_ENV === "test" ? 6 : 10;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MOBILE_RE = /^\d{10}$/;

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  if (!hash) return false;
  return bcrypt.compare(password, hash);
}

export function generateNumericOtp(): string {
  const num = crypto.randomInt(100000, 1000000);
  return String(num);
}

export function hashOtp(identifier: string, code: string): string {
  return crypto
    .createHmac("sha256", env.OTP_HMAC_SECRET)
    .update(`${identifier}:${code}`)
    .digest("hex");
}

export function verifyOtpHash(identifier: string, code: string, expectedHash: string): boolean {
  const candidate = Buffer.from(hashOtp(identifier, code), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim());
}

export function normalizeIndianMobile(value: string): string | null {
  const cleaned = value.trim().replace(/[\s()-]/g, "");
  const withoutPrefix = cleaned.startsWith("+91")
    ? cleaned.slice(3)
    : cleaned.length === 12 && cleaned.startsWith("91")
      ? cleaned.slice(2)
      : cleaned;
  return MOBILE_RE.test(withoutPrefix) ? withoutPrefix : null;
}

export function normalizeIdentifier(value: string): {
  type: "email" | "mobile";
  value: string;
} | null {
  const trimmed = value.trim();
  if (isValidEmail(trimmed)) {
    return { type: "email", value: trimmed.toLowerCase() };
  }
  const mobile = normalizeIndianMobile(trimmed);
  if (mobile) {
    return { type: "mobile", value: mobile };
  }
  return null;
}
