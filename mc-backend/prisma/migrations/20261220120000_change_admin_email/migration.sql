UPDATE "User"
SET "email" = 'admin@marrisandmiller.com'
WHERE "role" = 'admin'
  AND "email" = 'admin@martincortis.com'
  AND NOT EXISTS (
    SELECT 1 FROM "User" WHERE "email" = 'admin@marrisandmiller.com'
  );