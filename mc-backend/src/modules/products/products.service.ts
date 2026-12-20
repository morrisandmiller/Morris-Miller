import type { Product, ProductStock } from "@prisma/client";
import { PRODUCT_SIZES, type ProductSize } from "../../lib/constants";
import { HttpError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import {
  getActiveSaleEvents,
  getBestActiveSaleEvent,
  getDiscountedPrice,
  type SaleEventDto
} from "../events/events.service";

export interface ProductDto {
  id: string;
  slug: string;
  title: string;
  category: "men" | "women" | "accessories";
  color: string;
  price: number;
  compareAtPrice?: number;
  saleEvent?: {
    title: string;
    discountPercent: number;
    endsAt: string;
  };
  shippingCost?: number;
  specs: string;
  description: string;
  image: string;
  gallery: string[];
  sizes: ProductSize[];
  stock: Record<ProductSize, number>;
  featured: boolean;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

export function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function serializeProduct(
  product: Product & { stockEntries: ProductStock[] },
  activeSaleEvent?: SaleEventDto
): ProductDto {
  const stockMap = new Map(product.stockEntries.map((entry) => [entry.size, entry.qty]));
  const stock = Object.fromEntries(
    PRODUCT_SIZES.map((size) => [size, stockMap.get(size) ?? 0])
  ) as Record<ProductSize, number>;

  const eventPrice = activeSaleEvent
    ? getDiscountedPrice(product.price, activeSaleEvent.discountPercent)
    : product.price;

  return {
    id: product.id,
    slug: product.slug,
    title: product.title,
    category: product.category,
    color: product.color,
    price: eventPrice,
    ...(activeSaleEvent
      ? {
          compareAtPrice: product.price,
          saleEvent: {
            title: activeSaleEvent.title,
            discountPercent: activeSaleEvent.discountPercent,
            endsAt: activeSaleEvent.endAt
          }
        }
      : product.compareAtPrice && product.compareAtPrice > 0
      ? { compareAtPrice: product.compareAtPrice }
      : {}),
    ...(product.shippingCost !== null && product.shippingCost !== undefined
      ? { shippingCost: product.shippingCost }
      : {}),
    specs: product.specs,
    description: product.description,
    image: product.image,
    gallery: product.gallery,
    sizes: product.sizes.filter((s): s is ProductSize =>
      (PRODUCT_SIZES as readonly string[]).includes(s)
    ),
    stock,
    featured: product.featured,
    published: product.published,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString()
  };
}

export async function listPublishedProducts(filters?: {
  category?: string;
  featured?: boolean;
  q?: string;
}): Promise<ProductDto[]> {
  const activeSaleEvents = await getActiveSaleEvents();
  const rows = await prisma.product.findMany({
    where: {
      published: true,
      ...(filters?.category && ["men", "women", "accessories"].includes(filters.category)
        ? { category: filters.category as "men" | "women" | "accessories" }
        : {}),
      ...(filters?.featured !== undefined ? { featured: filters.featured } : {}),
      ...(filters?.q
        ? {
            OR: [
              { title: { contains: filters.q, mode: "insensitive" } },
              { color: { contains: filters.q, mode: "insensitive" } },
              { specs: { contains: filters.q, mode: "insensitive" } }
            ]
          }
        : {})
    },
    include: { stockEntries: true },
    orderBy: [{ featured: "desc" }, { createdAt: "desc" }]
  });

  return rows.map((row) =>
    serializeProduct(
      row,
      getBestActiveSaleEvent(activeSaleEvents, row.id)
    )
  );
}

export async function getPublishedProductByIdOrSlug(idOrSlug: string): Promise<ProductDto> {
  const row = await prisma.product.findFirst({
    where: {
      published: true,
      OR: [{ id: idOrSlug }, { slug: idOrSlug }]
    },
    include: { stockEntries: true }
  });
  if (!row) {
    throw new HttpError(404, "Product not found.");
  }
  const activeSaleEvents = await getActiveSaleEvents();
  return serializeProduct(
    row,
    getBestActiveSaleEvent(activeSaleEvents, row.id)
  );
}
