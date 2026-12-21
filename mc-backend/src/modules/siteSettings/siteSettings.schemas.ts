import { z } from "zod";
import { DEFAULT_SITE_SETTINGS } from "../../lib/constants";

const LOCAL_HERO_VIDEO_RE = /^\/uploads\/hero-[a-f0-9-]+\.(mp4|webm)$/i;
const LOCAL_HERO_IMAGE_RE = /^\/uploads\/hero-[a-f0-9-]+\.(jpg|png|webp)$/i;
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

export function isValidHeroPosterUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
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

export const UpdateSiteSettingsSchema = z
  .object({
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
    hero_video_public_id: z
      .string()
      .trim()
      .max(300)
      .refine(
        (v) => HERO_VIDEO_PUBLIC_ID_RE.test(v),
        "Invalid uploaded video identifier."
      )
      .nullable()
      .optional(),
    hero_video_poster_url: z
      .string()
      .trim()
      .max(2000, "Poster URL is too long.")
      .refine(
        isValidHeroPosterUrl,
        "Poster URL must be an https:// link or an uploaded image."
      )
      .nullable()
      .optional(),
    hero_video_poster_public_id: z
      .string()
      .trim()
      .max(300)
      .refine(
        (v) => HERO_IMAGE_PUBLIC_ID_RE.test(v),
        "Invalid uploaded poster identifier."
      )
      .nullable()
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
