-- CreateTable
CREATE TABLE IF NOT EXISTS "site_settings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "hero_video_url" TEXT DEFAULT '/assets/hero-loop.mp4',
    "hero_video_poster_url" TEXT,
    "hero_video_poster_public_id" TEXT,
    "hero_video_public_id" TEXT,
    "hero_headline" TEXT NOT NULL DEFAULT E'Tailored with\nprecision.',
    "hero_button_text" TEXT NOT NULL DEFAULT 'Shop Now',
    "hero_button_link" TEXT NOT NULL DEFAULT '/men',
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" TEXT,

    CONSTRAINT "site_settings_pkey" PRIMARY KEY ("id")
);

-- Seed default record matching the existing home page hero
INSERT INTO "site_settings" (
    "id",
    "hero_video_url",
    "hero_video_poster_url",
    "hero_video_poster_public_id",
    "hero_video_public_id",
    "hero_headline",
    "hero_button_text",
    "hero_button_link",
    "updated_at",
    "updated_by"
) VALUES (
    'default',
    '/assets/hero-loop.mp4',
    NULL,
    NULL,
    NULL,
    E'Tailored with\nprecision.',
    'Shop Now',
    '/men',
    CURRENT_TIMESTAMP,
    NULL
) ON CONFLICT ("id") DO NOTHING;
