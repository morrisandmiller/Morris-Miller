import type { StoreSettings } from "@prisma/client";
import { DEFAULT_STORE_SETTINGS } from "../../lib/constants";
import { prisma } from "../../lib/prisma";

export interface SettingsDto {
  storeName: string;
  freeShippingThreshold: number;
  shippingFee: number;
  lowStockThreshold: number;
  supportEmail: string;
  supportPhone: string;
  announcement?: string;
  whatsappUrl?: string;
  instagramUrl?: string;
  facebookUrl?: string;
  twitterUrl?: string;
}

export function serializeSettings(row: StoreSettings): SettingsDto {
  return {
    storeName: row.storeName,
    freeShippingThreshold: row.freeShippingThreshold,
    shippingFee: row.shippingFee,
    lowStockThreshold: row.lowStockThreshold,
    supportEmail: row.supportEmail,
    supportPhone: row.supportPhone,
    ...(row.announcement ? { announcement: row.announcement } : {}),
    ...(row.whatsappUrl ? { whatsappUrl: row.whatsappUrl } : {}),
    ...(row.instagramUrl ? { instagramUrl: row.instagramUrl } : {}),
    ...(row.facebookUrl ? { facebookUrl: row.facebookUrl } : {}),
    ...(row.twitterUrl ? { twitterUrl: row.twitterUrl } : {})
  };
}

export async function getPublicSettings(): Promise<SettingsDto> {
  const row = await prisma.storeSettings.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      storeName: DEFAULT_STORE_SETTINGS.storeName,
      freeShippingThreshold: DEFAULT_STORE_SETTINGS.freeShippingThreshold,
      shippingFee: DEFAULT_STORE_SETTINGS.shippingFee,
      lowStockThreshold: DEFAULT_STORE_SETTINGS.lowStockThreshold,
      supportEmail: DEFAULT_STORE_SETTINGS.supportEmail,
      supportPhone: DEFAULT_STORE_SETTINGS.supportPhone,
      announcement: DEFAULT_STORE_SETTINGS.announcement ?? null,
      whatsappUrl: DEFAULT_STORE_SETTINGS.whatsappUrl
    },
    update: {}
  });
  return serializeSettings(row);
}
