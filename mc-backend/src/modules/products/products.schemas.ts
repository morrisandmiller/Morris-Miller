import { z } from "zod";
import { PRODUCT_SIZES } from "../../lib/constants";

export const ProductSizeSchema = z.enum(PRODUCT_SIZES);
export const ProductCategorySchema = z.enum(["men", "women", "accessories"]);

const StockRecordSchema = z.record(
  ProductSizeSchema,
  z.number().int().min(0, "Stock must be a whole number >= 0.")
);

const ImageStringSchema = z
  .string()
  .trim()
  .min(1, "Primary product image is required.")
  .max(2_000_000, "Image data is too large.")
  .refine(
    (v) =>
      v.startsWith("https://") ||
      v.startsWith("http://") ||
      v.startsWith("/uploads/") ||
      v.startsWith("/assets/") ||
      /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(v),
    "Unsupported image URL or format."
  );

export const ProductInputSchema = z.object({
  title: z.string().trim().min(1, "Product title is required.").max(200),
  slug: z.string().trim().min(1, "Product slug is required.").max(200),
  category: ProductCategorySchema,
  color: z.string().trim().max(100).optional().default(""),
  price: z.number().int("Price must be integer rupees.").positive("Price must be greater than ₹0."),
  compareAtPrice: z.number().int().nonnegative().optional().nullable(),
  shippingCost: z.number().int("Shipping cost must be integer rupees.").min(0, "Shipping cost cannot be negative.").max(100_000).optional().nullable(),
  specs: z.string().trim().max(300).optional().default(""),
  description: z.string().trim().max(5000).optional().default(""),
  image: ImageStringSchema,
  gallery: z.array(ImageStringSchema).max(5).optional().default([]),
  sizes: z.array(ProductSizeSchema).min(1, "Select at least one product size."),
  stock: StockRecordSchema,
  featured: z.boolean().optional().default(false),
  published: z.boolean().optional().default(true)
});

export const ProductPatchSchema = ProductInputSchema.partial();

export const BulkPublishSchema = z.object({
  ids: z.array(z.string().min(1)).min(1),
  published: z.boolean()
});

export const BulkIdsSchema = z.object({
  ids: z.array(z.string().min(1)).min(1)
});

export const BulkStockSchema = z.object({
  updates: z
    .array(
      z.object({
        productId: z.string().min(1),
        stock: StockRecordSchema
      })
    )
    .min(1)
});
