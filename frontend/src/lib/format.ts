import {
  getProductSizesAvailability,
  getProductStatus
} from "./db/products";
import type {
  OrderStatus,
  Product,
  ProductCategory,
  ProductSize,
  StockStatus,
} from "../types";
import { ALL_PRODUCT_SIZES } from "../data/garments";

export type CategoryFilter = "All" | ProductCategory;
export type WaistFilter = "All" | ProductSize;
export type SortOption = "featured" | "price-asc" | "price-desc";

export function formatINR(num: number): string {
  return "₹" + num.toLocaleString("en-IN");
}

export function computeOrderShipping(
  items: Array<{ id: string }>,
  products: Product[],
  subtotal: number,
  freeShippingThreshold: number,
  shippingFee: number
): { shipping: number; hasCustomShipping: boolean } {
  const defaultShipping = subtotal >= freeShippingThreshold ? 0 : shippingFee;
  const productMap = new Map(products.map((p) => [p.id, p]));
  const matched = items
    .map((item) => productMap.get(item.id))
    .filter((p): p is Product => Boolean(p));

  if (matched.length === 0) {
    return { shipping: defaultShipping, hasCustomShipping: false };
  }

  const customFees = matched
    .map((p) => p.shippingCost)
    .filter((fee): fee is number => fee !== undefined && fee !== null);
  const hasDefaultItem = matched.some(
    (p) => p.shippingCost === undefined || p.shippingCost === null
  );

  if (customFees.length === 0) {
    return { shipping: defaultShipping, hasCustomShipping: false };
  }

  return {
    shipping: Math.max(...customFees, hasDefaultItem ? defaultShipping : 0),
    hasCustomShipping: true
  };
}

export function formatDateTimeIN(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const formatted = new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(date);
  return formatted;
}

export function formatDateIN(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(date);
}

export function getDefaultSize(item: Product): ProductSize {
  const pref: ProductSize[] = ["32", "30", "34", "28", "36", ...ALL_PRODUCT_SIZES.slice(5), "M", "S", "L", "XL"];
  const avail = getProductSizesAvailability(item);
  return pref.find((sz) => item.sizes.includes(sz) && avail[sz]) || item.sizes[0] || "32";
}

export function getStockBadgeStyle(status: StockStatus): string {
  if (status === "in_stock") {
    return "bg-[#E6EFE4] text-[#1E4620] border border-[#B7CEB2]";
  }
  if (status === "low_stock") {
    return "bg-[#F7EAD9] text-[#8A3912] border border-[#DFC09C]";
  }
  return "bg-newsprintDeep text-inkMuted border border-ruleLine";
}

export function getCategoryLabel(category: string): string {
  const map: Record<string, string> = {
    men: "Men",
    women: "Women",
    accessories: "Accessories",
    "Engineered Cargos": "Men",
    "Lightweight Cargos": "Women",
    Trousers: "Accessories"
  };
  return map[category] || category;
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  placed: "Placed",
  confirmed: "Confirmed",
  packed: "Packed",
  shipped: "Shipped",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
  return_requested: "Return Requested",
  returned: "Returned"
};

export function getOrderStatusBadgeStyle(status: OrderStatus): string {
  switch (status) {
    case "placed":
      return "bg-newsprintDeep text-ink border border-ruleLine";
    case "confirmed":
      return "bg-sky-50 text-sky-900 border border-sky-200";
    case "packed":
      return "bg-amber-50 text-amber-900 border border-amber-200";
    case "shipped":
      return "bg-purple-50 text-purple-900 border border-purple-200";
    case "out_for_delivery":
      return "bg-[#F7EAD9] text-[#8A3912] border border-[#DFC09C]";
    case "delivered":
      return "bg-[#E6EFE4] text-[#1E4620] border border-[#B7CEB2]";
    case "return_requested":
      return "bg-amber-50 text-amber-900 border border-amber-200";
    case "cancelled":
    case "returned":
      return "bg-rose-50 text-rose-900 border border-rose-200";
  }
}

export interface FilterCatalogOptions {
  products: Product[];
  category: CategoryFilter;
  waist: WaistFilter;
  inStockOnly: boolean;
  lowStockThreshold: number;
  queries: string[];
  sortBy: SortOption;
}

/** Shared filter & sort helper used by both Home catalog and CategoryPage. */
export function filterAndSortProducts({
  products,
  category,
  waist,
  inStockOnly,
  lowStockThreshold,
  queries,
  sortBy
}: FilterCatalogOptions): Product[] {
  const activeQueries = queries
    .map((q) => q.trim().toLowerCase())
    .filter((q) => q.length > 0);

  let list = products.filter((item) => {
    if (!item.published) return false;
    const status = getProductStatus(item, lowStockThreshold);
    if (inStockOnly && status === "sold_out") return false;
    if (category !== "All" && item.category !== category) return false;
    if (waist !== "All" && (!item.sizes.includes(waist) || (item.stock[waist] || 0) <= 0)) return false;
    if (activeQueries.length > 0) {
      const hay =
        `${item.title} ${item.color} ${item.specs} ${item.category}`.toLowerCase();
      for (const q of activeQueries) {
        if (!hay.includes(q)) return false;
      }
    }
    return true;
  });

  if (sortBy === "price-asc") {
    list = [...list].sort((a, b) => a.price - b.price);
  } else if (sortBy === "price-desc") {
    list = [...list].sort((a, b) => b.price - a.price);
  }

  return list;
}
