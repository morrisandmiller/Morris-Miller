import {
  API_BASE,
  apiFetch,
  getAccessToken,
  refreshAuthSession,
  setAuthTokenAndSession
} from "./api";
import { normalizeMobileDigits, STORAGE_KEYS } from "./db";
import { readStorage } from "./db/storage";
import type { AuthSession } from "../types";

export type { AuthSession as AuthUser };

export interface LoginPayload {
  identifier: string;
  password: string;
  rememberMe?: boolean;
}

export interface SignupPayload {
  name: string;
  email: string;
  mobile: string;
  password: string;
}

export type OAuthProvider = "google" | "facebook";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim());
}

export function normalizeIndianMobile(value: string): string | null {
  return normalizeMobileDigits(value);
}

export function validateIdentifier(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return "Enter your email or 10-digit mobile number.";
  if (isValidEmail(trimmed) || normalizeIndianMobile(trimmed) !== null) {
    return null;
  }
  return "Enter a valid email or 10-digit +91 mobile number.";
}

export function validatePassword(value: string): string | null {
  if (!value) return "Enter a password.";
  if (value.length < 8 || !/\d/.test(value)) {
    return "Password must be at least 8 characters and include a number.";
  }
  return null;
}

export function getStoredSession(): AuthSession | null {
  const parsed = readStorage<Partial<AuthSession> | null>(STORAGE_KEYS.SESSION, null);
  if (!parsed || typeof parsed.id !== "string" || typeof parsed.name !== "string") {
    return null;
  }
  return {
    id: parsed.id,
    name: parsed.name,
    email: parsed.email || "",
    mobile: parsed.mobile || "",
    role: parsed.role === "admin" || parsed.role === "staff" ? parsed.role : "customer",
    permissions: Array.isArray(parsed.permissions) ? parsed.permissions : [],
    mustChangePassword: Boolean(parsed.mustChangePassword)
  };
}

export async function restoreSession(): Promise<AuthSession | null> {
  const storedAccessToken = getAccessToken();
  if (storedAccessToken) {
    try {
      const user = await apiFetch<AuthSession>("/api/me", { auth: true });
      setAuthTokenAndSession(storedAccessToken, user);
      return user;
    } catch {
      setAuthTokenAndSession(null, null);
    }
  }
  return refreshAuthSession();
}

export async function loginRequest(payload: LoginPayload): Promise<AuthSession> {
  const data = await apiFetch<{ user: AuthSession; accessToken: string }>(
    "/api/auth/login",
    {
      method: "POST",
      body: JSON.stringify(payload)
    }
  );
  setAuthTokenAndSession(data.accessToken, data.user);
  return data.user;
}

export async function requestOtpCode(
  identifier: string
): Promise<{ ok: boolean; channel: string; expiresInSeconds: number }> {
  return apiFetch("/api/auth/otp/request", {
    method: "POST",
    body: JSON.stringify({ identifier })
  });
}

export async function otpLoginRequest(
  identifier: string,
  code = ""
): Promise<AuthSession> {
  const data = await apiFetch<{ user: AuthSession; accessToken: string }>(
    "/api/auth/otp/verify",
    {
      method: "POST",
      body: JSON.stringify({ identifier, code })
    }
  );
  setAuthTokenAndSession(data.accessToken, data.user);
  return data.user;
}

export async function forgotPasswordRequest(
  identifier: string
): Promise<{ ok: boolean; channel: string; expiresInSeconds: number; message: string }> {
  return apiFetch("/api/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ identifier })
  });
}

export async function resetPasswordRequest(payload: {
  identifier: string;
  code: string;
  newPassword: string;
}): Promise<{ ok: boolean }> {
  return apiFetch("/api/auth/reset-password", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export async function signupRequest(payload: SignupPayload): Promise<AuthSession> {
  const data = await apiFetch<{ user: AuthSession; accessToken: string }>(
    "/api/auth/signup",
    {
      method: "POST",
      body: JSON.stringify(payload)
    }
  );
  setAuthTokenAndSession(data.accessToken, data.user);
  return data.user;
}

export function beginOAuthLogin(provider: OAuthProvider): void {
  window.location.assign(`${API_BASE}/api/auth/${provider}/start`);
}

export async function completeOAuthLoginRequest(
  accessToken: string
): Promise<AuthSession> {
  setAuthTokenAndSession(accessToken, null);
  const user = await apiFetch<AuthSession>("/api/me", { auth: true });
  setAuthTokenAndSession(accessToken, user);
  return user;
}

export function logoutRequest(): void {
  setAuthTokenAndSession(null, null);
  void fetch(`${API_BASE}/api/auth/logout`, {
    method: "POST",
    credentials: "include"
  }).catch(() => undefined);
}
