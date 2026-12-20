ALTER TABLE "StoreSettings"
  ALTER COLUMN "supportPhone" SET DEFAULT '+91 6202477456';

UPDATE "StoreSettings"
SET "supportPhone" = '+91 6202477456'
WHERE "id" = 'default';
