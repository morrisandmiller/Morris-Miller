export const STORAGE_KEYS = {
  SEEDED: "mc_seeded_v1",
  PRODUCTS: "mc_products",
  USERS: "mc_users",
  SESSION: "mc_session",
  ORDERS: "mc_orders",
  ORDER_COUNTER: "mc_order_counter",
  COUPONS: "mc_coupons",
  SETTINGS: "mc_settings",
  ACTIVITY: "mc_activity",
  REVIEWS: "mc_reviews",
  BAG: "mc_bag",
  FAVORITES: "mc_favorites"
} as const;

export const DB_CHANGE_EVENT = "mc-db-change";

export function simulateLatency(ms = 175): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function notifyDbChange(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent(DB_CHANGE_EVENT, { detail: { key } }));
  } catch {
    // Ignore event dispatch failures
  }
}

export function readStorage<T>(key: string, fallback: T): T {
  try {
    if (typeof window === "undefined") return fallback;
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeStorage(key: string, value: unknown): boolean {
  try {
    if (typeof window === "undefined") return false;
    window.localStorage.setItem(key, JSON.stringify(value));
    notifyDbChange(key);
    return true;
  } catch {
    return false;
  }
}

export function writeStorageStrict(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    notifyDbChange(key);
  } catch (err) {
    if (err instanceof Error && err.name === "QuotaExceededError") {
      throw new Error(
        "Browser storage is nearly full. Use an image URL or a smaller image."
      );
    }
    throw new Error("Unable to save changes to browser storage.");
  }
}

export function removeStorage(key: string): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(key);
    notifyDbChange(key);
  } catch {
    // Ignore storage removal errors
  }
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await window.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function getStorageUsageInfo(): {
  usedBytes: number;
  estimatedLimitBytes: number;
  percentUsed: number;
  nearLimit: boolean;
} {
  let usedBytes = 0;
  try {
    if (typeof window !== "undefined") {
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith("mc_")) {
          const val = window.localStorage.getItem(key) || "";
          usedBytes += (key.length + val.length) * 2;
        }
      }
    }
  } catch {
    // ignore
  }
  const estimatedLimitBytes = 5 * 1024 * 1024;
  const percentUsed = Math.min(100, Math.round((usedBytes / estimatedLimitBytes) * 100));
  return {
    usedBytes,
    estimatedLimitBytes,
    percentUsed,
    nearLimit: percentUsed >= 75
  };
}
