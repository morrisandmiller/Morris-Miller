-- Extend site_settings with separate Desktop/PC and Mobile/Phone hero media, focus, and overlay strength.
-- Idempotent: safe to run more than once without overwriting existing custom data.

ALTER TABLE "site_settings"
  ADD COLUMN IF NOT EXISTS "hero_desktop_media_type" TEXT NOT NULL DEFAULT 'video',
  ADD COLUMN IF NOT EXISTS "hero_desktop_video_url" TEXT,
  ADD COLUMN IF NOT EXISTS "hero_desktop_video_public_id" TEXT,
  ADD COLUMN IF NOT EXISTS "hero_desktop_image_url" TEXT DEFAULT '/assets/hero-desktop.webp',
  ADD COLUMN IF NOT EXISTS "hero_desktop_image_public_id" TEXT,
  ADD COLUMN IF NOT EXISTS "hero_desktop_poster_url" TEXT,
  ADD COLUMN IF NOT EXISTS "hero_desktop_poster_public_id" TEXT,
  ADD COLUMN IF NOT EXISTS "hero_desktop_focus" TEXT NOT NULL DEFAULT 'right',
  ADD COLUMN IF NOT EXISTS "hero_mobile_media_type" TEXT NOT NULL DEFAULT 'video',
  ADD COLUMN IF NOT EXISTS "hero_mobile_video_url" TEXT,
  ADD COLUMN IF NOT EXISTS "hero_mobile_video_public_id" TEXT,
  ADD COLUMN IF NOT EXISTS "hero_mobile_image_url" TEXT,
  ADD COLUMN IF NOT EXISTS "hero_mobile_image_public_id" TEXT,
  ADD COLUMN IF NOT EXISTS "hero_mobile_poster_url" TEXT,
  ADD COLUMN IF NOT EXISTS "hero_mobile_poster_public_id" TEXT,
  ADD COLUMN IF NOT EXISTS "hero_mobile_focus" TEXT NOT NULL DEFAULT 'center',
  ADD COLUMN IF NOT EXISTS "hero_mobile_use_desktop" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "hero_overlay_strength" INTEGER NOT NULL DEFAULT 55;

-- Ensure default row exists if migration runs on a table without it
INSERT INTO "site_settings" (
  "id",
  "hero_video_url",
  "hero_desktop_media_type",
  "hero_desktop_video_url",
  "hero_desktop_image_url",
  "hero_desktop_focus",
  "hero_mobile_media_type",
  "hero_mobile_focus",
  "hero_mobile_use_desktop",
  "hero_overlay_strength",
  "hero_headline",
  "hero_button_text",
  "hero_button_link",
  "updated_at"
) VALUES (
  'default',
  '/assets/hero-loop.mp4',
  'video',
  '/assets/hero-loop.mp4',
  '/assets/hero-desktop.webp',
  'right',
  'video',
  'center',
  true,
  55,
  E'Tailored with\nprecision.',
  'Shop Now',
  '/men',
  CURRENT_TIMESTAMP
) ON CONFLICT ("id") DO NOTHING;

-- Migrate existing single-hero values into the new desktop fields when not yet populated
UPDATE "site_settings"
SET
  "hero_desktop_video_url" = COALESCE("hero_desktop_video_url", "hero_video_url", '/assets/hero-loop.mp4'),
  "hero_desktop_video_public_id" = COALESCE("hero_desktop_video_public_id", "hero_video_public_id"),
  "hero_desktop_poster_url" = COALESCE("hero_desktop_poster_url", "hero_video_poster_url"),
  "hero_desktop_poster_public_id" = COALESCE("hero_desktop_poster_public_id", "hero_video_poster_public_id"),
  "hero_desktop_image_url" = COALESCE("hero_desktop_image_url", '/assets/hero-desktop.webp')
WHERE "id" = 'default';
