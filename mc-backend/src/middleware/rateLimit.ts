import { rateLimit } from "express-rate-limit";
import { env } from "../lib/env";

const shouldSkipInTest = () => env.NODE_ENV === "test" && process.env.FORCE_RATE_LIMIT !== "1";

export const trackRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skip: shouldSkipInTest,
  message: {
    error: "Too many tracking requests. Please wait a minute and try again.",
    code: "RATE_LIMITED"
  }
});

export const otpRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  skip: shouldSkipInTest,
  message: {
    error: "Too many OTP requests. Please wait before requesting another code.",
    code: "RATE_LIMITED"
  }
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  skip: shouldSkipInTest,
  message: {
    error: "Too many authentication attempts. Please try again shortly.",
    code: "RATE_LIMITED"
  }
});

export const visitRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  skip: shouldSkipInTest,
  message: {
    error: "Too many visit tracking updates.",
    code: "RATE_LIMITED"
  }
});

export const reviewRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  skip: shouldSkipInTest,
  message: {
    error: "Too many reviews submitted. Please try again later.",
    code: "RATE_LIMITED"
  }
});
