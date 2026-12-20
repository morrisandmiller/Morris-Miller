import type { AuthSession } from "../types";
import { STORAGE_KEYS } from "./db/storage";

function normalizeApiBase(raw: string | undefined): string {
  const trimmed = (raw || "").trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const scheme = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(trimmed) ? "http" : "https";
  return `${scheme}://${trimmed}`;
}

export const API_BASE = normalizeApiBase(
  import.meta.env.VITE_API_BASE_URL as string | undefined
);

export function resolveApiAssetUrl(url: string): string {
  if (!url || !API_BASE) return url;
  if (url.startsWith("/uploads/")) {
    return `${API_BASE}${url}`;
  }
  return url;
}

const API_UNAVAILABLE_MESSAGE =
  "Backend API is not connected to this site. Deploy mc-backend and configure VITE_API_BASE_URL.";

const ACCESS_TOKEN_STORAGE_KEY = "mc_access_token";

function readStoredAccessToken(): string | null {
  try {
    return typeof window === "undefined"
      ? null
      : window.sessionStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

let accessTokenMemory: string | null = readStoredAccessToken();
let refreshPromise: Promise<string | null> | null = null;

export function getAccessToken(): string | null {
  return accessTokenMemory;
}

export function setAuthTokenAndSession(
  accessToken: string | null,
  user: AuthSession | null
): void {
  accessTokenMemory = accessToken;
  try {
    if (typeof window !== "undefined") {
      if (accessToken) {
        window.sessionStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, accessToken);
      } else {
        window.sessionStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
      }
      if (user) {
        window.localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(user));
      } else {
        window.localStorage.removeItem(STORAGE_KEYS.SESSION);
      }
    }
  } catch {
    // ignore storage errors
  }
}

async function readJsonSafe<T>(
  response: Response
): Promise<{ parsed: boolean; data?: T; isEmptyOrHtml: boolean }> {
  const text = await response.text();
  const trimmed = text.trim();
  const contentType = (response.headers.get("content-type") || "").toLowerCase();

  if (
    !trimmed ||
    contentType.includes("text/html") ||
    trimmed.startsWith("<!DOCTYPE") ||
    trimmed.startsWith("<html")
  ) {
    return { parsed: false, isEmptyOrHtml: true };
  }

  try {
    return { parsed: true, data: JSON.parse(trimmed) as T, isEmptyOrHtml: false };
  } catch {
    return { parsed: false, isEmptyOrHtml: false };
  }
}

export async function refreshAuthSession(): Promise<AuthSession | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/auth/refresh`, {
          method: "POST",
          credentials: "include"
        });
        if (!res.ok) {
          setAuthTokenAndSession(null, null);
          return null;
        }
        const result = await readJsonSafe<{ user: AuthSession; accessToken: string }>(res);
        if (!result.parsed || !result.data?.accessToken || !result.data?.user) {
          setAuthTokenAndSession(null, null);
          return null;
        }
        setAuthTokenAndSession(result.data.accessToken, result.data.user);
        return result.data.accessToken;
      } catch {
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }

  const token = await refreshPromise;
  if (!token) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.SESSION);
    return raw ? (JSON.parse(raw) as AuthSession) : null;
  } catch {
    return null;
  }
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

async function parseErrorMessage(
  response: Response
): Promise<{ message: string; code?: string }> {
  const result = await readJsonSafe<{ error?: string; message?: string; code?: string }>(
    response
  );
  if (result.parsed && result.data) {
    return {
      message:
        result.data.error ||
        result.data.message ||
        `Request failed (${response.status})`,
      code: result.data.code
    };
  }
  if (result.isEmptyOrHtml && (response.status === 404 || response.status === 405)) {
    return { message: API_UNAVAILABLE_MESSAGE, code: "API_UNAVAILABLE" };
  }
  return { message: `Request failed (${response.status})` };
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit & { auth?: boolean } = {}
): Promise<T> {
  const { auth = false, headers: rawHeaders, ...rest } = init;
  const headers = new Headers(rawHeaders);
  if (!headers.has("Content-Type") && rest.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  if (auth) {
    if (!accessTokenMemory) {
      await refreshAuthSession();
    }
    if (accessTokenMemory) {
      headers.set("Authorization", `Bearer ${accessTokenMemory}`);
    }
  }

  let response = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers,
    credentials: "include"
  });

  if (auth && response.status === 401) {
    const refreshed = await refreshAuthSession();
    if (refreshed && accessTokenMemory) {
      headers.set("Authorization", `Bearer ${accessTokenMemory}`);
      response = await fetch(`${API_BASE}${path}`, {
        ...rest,
        headers,
        credentials: "include"
      });
    }
  }

  if (!response.ok) {
    const errInfo = await parseErrorMessage(response);
    throw new ApiError(response.status, errInfo.message, errInfo.code);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const result = await readJsonSafe<T>(response);
  if (!result.parsed) {
    throw new ApiError(
      result.isEmptyOrHtml ? 503 : response.status,
      API_UNAVAILABLE_MESSAGE,
      "API_UNAVAILABLE"
    );
  }
  return result.data as T;
}
