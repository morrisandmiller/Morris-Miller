-- AlterTable
ALTER TABLE "Product" ADD COLUMN "shippingCost" INTEGER;

-- Non-negative shipping cost guard
ALTER TABLE "Product" ADD CONSTRAINT "Product_shippingCost_non_negative" CHECK ("shippingCost" IS NULL OR "shippingCost" >= 0);
