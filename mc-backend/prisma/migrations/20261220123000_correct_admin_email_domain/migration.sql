UPDATE "User"
SET "email" = 'admin@morrisandmiller.com'
WHERE "role" = 'admin'
  AND "email" = 'admin@marrisandmiller.com'
  AND NOT EXISTS (
    SELECT 1 FROM "User" WHERE "email" = 'admin@morrisandmiller.com'
  );
