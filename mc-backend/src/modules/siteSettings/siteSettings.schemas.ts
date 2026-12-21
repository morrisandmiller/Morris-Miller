import { z } from "zod";
import { DEFAULT_SITE_SETTINGS } from "../../lib/constants";

const LOCAL_HERO_VIDEO_RE = /^\/uploads\/hero-[a-f0-9-]+\.(mp4|webm)$/i;
const LOCAL_HERO_IMAGE_RE = /^\/uploads\/hero-[a-f0-9-]+\.(jpg|png|webp)$/i;
const BUILTIN_HERO_IMAGE_RE = /^\/assets\/hero-[a-z0-9-]+\.(webp|jpg|jpeg|png)$/i;
const HERO_VIDEO_PUBLIC_ID_RE =
  /^(?:(r2|s3):hero\/[a-f0-9-]+\.(mp4|webm)|local:hero-[a-f0-9-]+\.(mp4|webm))$/i;
const HERO_IMAGE_PUBLIC_ID_RE =
  /^(?:(r2|s3):hero\/[a-f0-9-]+\.(jpg|png|webp)|local:hero-[a-f0-9-]+\.(jpg|png|webp))$/i;

export function sanitizeText(value: string, options: { allowNewlines?: boolean } = {}): string {
  const withoutTags = value
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<[^>]*>/g, "")
    .replace(/[<>]/g, "");
  if (options.allowNewlines) {
    return withoutTags
      .replace(/\r\n?/g, "\n")
      .replace(/[\u0000-\u0009\u000B\u000C\u000E-\u001F\u007F]/g, "")
      .split("\n")
      .map((line) => line.replace(/[ \t]+/g, " ").trim())
      .filter((line, idx, arr) => line.length > 0 || (idx > 0 && idx < arr.length - 1))
      .slice(0, 3)
      .join("\n")
      .trim();
  }
  return withoutTags
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isValidHeroVideoUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed === DEFAULT_SITE_SETTINGS.heroVideoUrl) return true;
  if (LOCAL_HERO_VIDEO_RE.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    return /\.(mp4|webm)$/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

export function isValidOptionalHeroVideoUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  return isValidHeroVideoUrl(trimmed);
}

export function isValidHeroImageUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed === DEFAULT_SITE_SETTINGS.heroDesktopImageUrl) return true;
  if (BUILTIN_HERO_IMAGE_RE.test(trimmed)) return true;
  if (LOCAL_HERO_IMAGE_RE.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    return true;
  } catch {
    return false;
  }
}

// Backwards-compatible alias
export const isValidHeroPosterUrl = isValidHeroImageUrl;

export function isValidHeroButtonLink(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (/[\u0000-\u001F\u007F\\]/.test(trimmed)) return false;
  if (trimmed.startsWith("/")) {
    return !trimmed.startsWith("//") && !/\s/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    return true;
  } catch {
    return false;
  }
}

export function extractFilenameFromPublicId(publicId: string): string {
  const withoutPrefix = publicId.replace(/^(r2|s3|local):/, "");
  const parts = withoutPrefix.split("/");
  return parts[parts.length - 1] || "";
}

const HeroMediaTypeSchema = z.enum(["video", "image"]);
const HeroFocusSchema = z.enum(["left", "center", "right"]);

const OptionalVideoUrlField = z
  .string()
  .trim()
  .max(2000, "Video URL is too long.")
  .refine(
    isValidOptionalHeroVideoUrl,
    "Video URL must be an https:// link ending in .mp4 or .webm."
  )
  .nullable()
  .optional();

const OptionalImageUrlField = z
  .string()
  .trim()
  .max(2000, "Image URL is too long.")
  .refine(
    isValidHeroImageUrl,
    "Image URL must be an https:// link or an uploaded image."
  )
  .nullable()
  .optional();

const OptionalVideoPublicIdField = z
  .string()
  .trim()
  .max(300)
  .refine(
    (v) => HERO_VIDEO_PUBLIC_ID_RE.test(v),
    "Invalid uploaded video identifier."
  )
  .nullable()
  .optional();

const OptionalImagePublicIdField = z
  .string()
  .trim()
  .max(300)
  .refine(
    (v) => HERO_IMAGE_PUBLIC_ID_RE.test(v),
    "Invalid uploaded image identifier."
  )
  .nullable()
  .optional();

export const UpdateSiteSettingsSchema = z
  .object({
    // Legacy single-hero fields (still accepted for backwards compatibility)
    hero_video_url: z
      .string()
      .trim()
      .min(1, "Please choose a video file or enter an https .mp4/.webm video URL.")
      .max(2000, "Video URL is too long.")
      .refine(
        isValidHeroVideoUrl,
        "Video URL must be an https:// link ending in .mp4 or .webm."
      )
      .optional(),
    hero_video_public_id: OptionalVideoPublicIdField,
    hero_video_poster_url: OptionalImageUrlField,
    hero_video_poster_public_id: OptionalImagePublicIdField,

    // Desktop / PC hero
    hero_desktop_media_type: HeroMediaTypeSchema.optional(),
    hero_desktop_video_url: OptionalVideoUrlField,
    hero_desktop_video_public_id: OptionalVideoPublicIdField,
    hero_desktop_image_url: OptionalImageUrlField,
    hero_desktop_image_public_id: OptionalImagePublicIdField,
    hero_desktop_poster_url: OptionalImageUrlField,
    hero_desktop_poster_public_id: OptionalImagePublicIdField,
    hero_desktop_focus: HeroFocusSchema.optional(),

    // Mobile / Phone hero
    hero_mobile_use_desktop: z.boolean().optional(),
    hero_mobile_media_type: HeroMediaTypeSchema.optional(),
    hero_mobile_video_url: OptionalVideoUrlField,
    hero_mobile_video_public_id: OptionalVideoPublicIdField,
    hero_mobile_image_url: OptionalImageUrlField,
    hero_mobile_image_public_id: OptionalImagePublicIdField,
    hero_mobile_poster_url: OptionalImageUrlField,
    hero_mobile_poster_public_id: OptionalImagePublicIdField,
    hero_mobile_focus: HeroFocusSchema.optional(),

    // Overlay & copy
    hero_overlay_strength: z
      .number()
      .int("Overlay strength must be a whole number.")
      .min(0, "Overlay strength must be between 0% and 80%.")
      .max(80, "Overlay strength must be between 0% and 80%.")
      .optional(),
    hero_headline: z
      .string()
      .max(160, "Headline must be 120 characters or fewer.")
      .transform((v) => sanitizeText(v, { allowNewlines: true }))
      .refine((v) => v.length >= 1, "Headline text is required.")
      .refine((v) => v.length <= 120, "Headline must be 120 characters or fewer.")
      .optional(),
    hero_button_text: z
      .string()
      .max(60, "Button text must be 40 characters or fewer.")
      .transform((v) => sanitizeText(v))
      .refine((v) => v.length >= 1, "Button text is required.")
      .refine((v) => v.length <= 40, "Button text must be 40 characters or fewer.")
      .optional(),
    hero_button_link: z
      .string()
      .trim()
      .min(1, "Button link is required.")
      .max(500, "Button link is too long.")
      .refine(
        isValidHeroButtonLink,
        "Button link must start with / (internal path) or https://."
      )
      .optional()
  })
  .strict();

export const ResetSiteSettingsSchema = z
  .object({
    scope: z.enum(["all", "desktop", "mobile"]).default("all")
  })
  .optional();

export const DeleteHeroUploadSchema = z.object({
  publicId: z
    .string()
    .trim()
    .min(1, "publicId is required.")
    .max(300)
    .refine(
      (v) => HERO_VIDEO_PUBLIC_ID_RE.test(v) || HERO_IMAGE_PUBLIC_ID_RE.test(v),
      "Invalid hero upload identifier."
    )
});

export type UpdateSiteSettingsInput = z.infer<typeof UpdateSiteSettingsSchema>;
export type HeroResetScope = "all" | "desktop" | "mobile";
