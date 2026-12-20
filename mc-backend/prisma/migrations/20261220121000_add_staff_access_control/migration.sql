ALTER TYPE "Role" ADD VALUE 'staff';

CREATE TYPE "AdminSection" AS ENUM (
  'products',
  'orders',
  'customers',
  'reviews',
  'events',
  'coupons',
  'inventory',
  'traffic',
  'support',
  'activity',
  'settings'
);

ALTER TYPE "ActivityEntity" ADD VALUE 'staff';

ALTER TABLE "User"
  ADD COLUMN "permissions" "AdminSection"[] NOT NULL DEFAULT ARRAY[]::"AdminSection"[],
  ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "createdById" TEXT;