import type { Settings } from "../../types";

export const DEFAULT_SETTINGS: Settings = {
  storeName: "MORRIS MILLER",
  freeShippingThreshold: 1999,
  shippingFee: 99,
  lowStockThreshold: 5,
  supportEmail: "support@martincortis.com",
  supportPhone: "+91 6202477456",
  announcement: undefined,
  whatsappUrl: "https://wa.me/916202477456"
};

export async function ensureSeeded(): Promise<void> {
  // Backend PostgreSQL database is seeded via Prisma migrations/seed.
}

export async function resetDemoData(): Promise<void> {
  throw new Error(
    "Demo data reset is disabled while connected to the PostgreSQL backend."
  );
}
