import type {
  AdminSiteSettings,
  HeroFocus,
  HeroMediaType,
  HeroResetScope,
  SiteSettings
} from "../../types";
import {
  API_BASE,
  ApiError,
  apiFetch,
  getAccessToken,
  refreshAuthSession,
  resolveApiAssetUrl
} from "../api";
import { MEDIA_URLS } from "../media";

export const MAX_DESKTOP_VIDEO_BYTES = 25 * 1024 * 1024;
export const MAX_MOBILE_VIDEO_BYTES = 15 * 1024 * 1024;
export const MAX_DESKTOP_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_MOBILE_IMAGE_BYTES = 3 * 1024 * 1024;

// Backwards-compatible aliases
export const MAX_HERO_VIDEO_BYTES = MAX_DESKTOP_VIDEO_BYTES;
export const MAX_HERO_POSTER_BYTES = MAX_DESKTOP_IMAGE_BYTES;

export const DEFAULT_HERO_VIDEO_PATH = "/assets/hero-loop.mp4";
export const DEFAULT_HERO_DESKTOP_IMAGE_PATH = "/assets/hero-desktop.webp";

const LOCAL_HERO_VIDEO_RE = /^\/uploads\/hero-[a-f0-9-]+\.(mp4|webm)$/i;
const LOCAL_HERO_IMAGE_RE = /^\/uploads\/hero-[a-f0-9-]+\.(jpg|png|webp)$/i;
const BUILTIN_HERO_IMAGE_RE = /^\/assets\/hero-[a-z0-9-]+\.(webp|jpg|jpeg|png)$/i;
const ALLOWED_VIDEO_MIMES = new Set(["video/mp4", "video/webm"]);
const ALLOWED_IMAGE_MIMES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const CACHE_TTL_MS = 30_000;

export const SITE_SETTINGS_CHANGE_EVENT = "mc-site-settings-change";

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  hero_video_url: MEDIA_URLS.heroVideo,
  hero_video_poster_url: null,
  hero_desktop_media_type: "video",
  hero_desktop_video_url: MEDIA_URLS.heroVideo,
  hero_desktop_image_url: DEFAULT_HERO_DESKTOP_IMAGE_PATH,
  hero_desktop_poster_url: null,
  hero_desktop_focus: "right",
  hero_mobile_use_desktop: true,
  hero_mobile_media_type: "video",
  hero_mobile_video_url: null,
  hero_mobile_image_url: null,
  hero_mobile_poster_url: null,
  hero_mobile_focus: "center",
  hero_overlay_strength: 55,
  hero_headline: "Tailored with\nprecision.",
  hero_button_text: "Shop Now",
  hero_button_link: "/men",
  updated_at: ""
};

let cachedSettings: { data: SiteSettings; fetchedAt: number } | null = null;
let inflightRequest: Promise<SiteSettings> | null = null;

function resolveVideoUrl(raw: string | null | undefined, fallback: string): string;
function resolveVideoUrl(raw: string | null | undefined, fallback: null): string | null;
function resolveVideoUrl(
  raw: string | null | undefined,
  fallback: string | null
): string | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return fallback;
  if (trimmed === DEFAULT_HERO_VIDEO_PATH) return DEFAULT_SITE_SETTINGS.hero_video_url;
  return resolveApiAssetUrl(trimmed);
}

function resolveImageUrl(raw: string | null | undefined): string | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/assets/")) return trimmed;
  return resolveApiAssetUrl(trimmed);
}

function normalizeFocus(value: string | undefined, fallback: HeroFocus): HeroFocus {
  if (value === "left" || value === "center" || value === "right") return value;
  return fallback;
}

function normalizeOverlayStrength(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_SITE_SETTINGS.hero_overlay_strength;
  }
  return Math.max(0, Math.min(80, Math.round(value)));
}

function normalizeSiteSettings(raw: Partial<SiteSettings> | null | undefined): SiteSettings {
  const legacyVideo = resolveVideoUrl(
    raw?.hero_video_url,
    DEFAULT_SITE_SETTINGS.hero_video_url
  );
  const legacyPoster = resolveImageUrl(raw?.hero_video_poster_url);

  return {
    hero_video_url: legacyVideo,
    hero_video_poster_url: legacyPoster,
    hero_desktop_media_type:
      raw?.hero_desktop_media_type === "image" ? "image" : "video",
    hero_desktop_video_url: resolveVideoUrl(raw?.hero_desktop_video_url, legacyVideo),
    hero_desktop_image_url: resolveImageUrl(raw?.hero_desktop_image_url),
    hero_desktop_poster_url: resolveImageUrl(raw?.hero_desktop_poster_url) ?? legacyPoster,
    hero_desktop_focus: normalizeFocus(raw?.hero_desktop_focus, "right"),
    hero_mobile_use_desktop:
      raw?.hero_mobile_use_desktop !== undefined ? Boolean(raw.hero_mobile_use_desktop) : true,
    hero_mobile_media_type:
      raw?.hero_mobile_media_type === "image" ? "image" : "video",
    hero_mobile_video_url: resolveVideoUrl(raw?.hero_mobile_video_url, null),
    hero_mobile_image_url: resolveImageUrl(raw?.hero_mobile_image_url),
    hero_mobile_poster_url: resolveImageUrl(raw?.hero_mobile_poster_url),
    hero_mobile_focus: normalizeFocus(raw?.hero_mobile_focus, "center"),
    hero_overlay_strength: normalizeOverlayStrength(raw?.hero_overlay_strength),
    hero_headline: (raw?.hero_headline || "").trim() || DEFAULT_SITE_SETTINGS.hero_headline,
    hero_button_text:
      (raw?.hero_button_text || "").trim() || DEFAULT_SITE_SETTINGS.hero_button_text,
    hero_button_link:
      (raw?.hero_button_link || "").trim() || DEFAULT_SITE_SETTINGS.hero_button_link,
    updated_at: raw?.updated_at || ""
  };
}

function notifySiteSettingsChange(): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent(SITE_SETTINGS_CHANGE_EVENT));
  } catch {
    // ignore dispatch errors
  }
}

export function getSiteSettingsSync(): SiteSettings {
  return cachedSettings?.data ?? DEFAULT_SITE_SETTINGS;
}

export function invalidateSiteSettingsCache(): void {
  cachedSettings = null;
}

export async function getSiteSettings(
  options: { force?: boolean } = {}
): Promise<SiteSettings> {
  if (
    !options.force &&
    cachedSettings &&
    Date.now() - cachedSettings.fetchedAt < CACHE_TTL_MS
  ) {
    return cachedSettings.data;
  }
  if (!options.force && inflightRequest) {
    return inflightRequest;
  }

  inflightRequest = apiFetch<SiteSettings>("/api/site-settings")
    .then((raw) => {
      const normalized = normalizeSiteSettings(raw);
      cachedSettings = { data: normalized, fetchedAt: Date.now() };
      return normalized;
    })
    .finally(() => {
      inflightRequest = null;
    });

  return inflightRequest;
}

export async function getAdminSiteSettings(): Promise<AdminSiteSettings> {
  return apiFetch<AdminSiteSettings>("/api/admin/site-settings", { auth: true });
}

export interface HeroUploadResult {
  url: string;
  publicId: string;
  storageMode: "r2" | "s3" | "local";
  size: number;
  mimeType: string;
}

export interface HeroUploadOptions {
  target?: "desktop" | "mobile";
  slot?: "video" | "image" | "poster";
}

function sendRawUpload(
  file: Blob,
  mimeType: string,
  resourceType: "video" | "image",
  token: string | null,
  onProgress?: (percent: number) => void,
  options?: HeroUploadOptions
): Promise<{ status: number; bodyText: string }> {
  return new Promise((resolve, reject) => {
    const params = new URLSearchParams({
      resourceType,
      target: options?.target ?? "desktop",
      slot: options?.slot ?? resourceType
    });
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE}/api/admin/site-settings/upload?${params.toString()}`);
    xhr.withCredentials = true;
    xhr.setRequestHeader("Content-Type", mimeType);
    if (token) {
      xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };

    xhr.onload = () => {
      resolve({ status: xhr.status, bodyText: xhr.responseText || "" });
    };
    xhr.onerror = () => {
      reject(new Error("Network error while uploading file. Please try again."));
    };
    xhr.onabort = () => {
      reject(new Error("Upload was cancelled."));
    };
    xhr.send(file);
  });
}

function inferVideoMime(file: File): string {
  const mime = file.type.trim().toLowerCase();
  if (ALLOWED_VIDEO_MIMES.has(mime)) return mime;
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".webm")) return "video/webm";
  if (lower.endsWith(".mp4")) return "video/mp4";
  return mime || "application/octet-stream";
}

function inferImageMime(file: File | Blob): string {
  const mime = file.type.trim().toLowerCase();
  if (mime === "image/jpg") return "image/jpeg";
  if (ALLOWED_IMAGE_MIMES.has(mime)) return mime;
  if (file instanceof File) {
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".png")) return "image/png";
    if (lower.endsWith(".webp")) return "image/webp";
    if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  }
  return mime || "image/jpeg";
}

export async function uploadHeroMediaFile(
  file: File | Blob,
  resourceType: "video" | "image",
  onProgress?: (percent: number) => void,
  options?: HeroUploadOptions
): Promise<HeroUploadResult> {
  const mimeType =
    resourceType === "video" && file instanceof File
      ? inferVideoMime(file)
      : inferImageMime(file);

  let token = getAccessToken();
  if (!token) {
    await refreshAuthSession();
    token = getAccessToken();
  }

  let res = await sendRawUpload(file, mimeType, resourceType, token, onProgress, options);
  if (res.status === 401) {
    const refreshed = await refreshAuthSession();
    if (refreshed) {
      token = getAccessToken();
      res = await sendRawUpload(file, mimeType, resourceType, token, onProgress, options);
    }
  }

  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = JSON.parse(res.bodyText) as Record<string, unknown>;
  } catch {
    parsed = null;
  }

  if (res.status < 200 || res.status >= 300) {
    const message =
      (typeof parsed?.error === "string" && parsed.error) ||
      (typeof parsed?.message === "string" && parsed.message) ||
      `Upload failed (${res.status}).`;
    throw new ApiError(
      res.status,
      message,
      typeof parsed?.code === "string" ? parsed.code : undefined
    );
  }

  if (!parsed || typeof parsed.url !== "string" || typeof parsed.publicId !== "string") {
    throw new Error("Unexpected upload response from the server.");
  }

  onProgress?.(100);
  return {
    url: parsed.url,
    publicId: parsed.publicId,
    storageMode: (parsed.storageMode as "r2" | "s3" | "local") || "local",
    size: typeof parsed.size === "number" ? parsed.size : file.size,
    mimeType: typeof parsed.mimeType === "string" ? parsed.mimeType : mimeType
  };
}

export async function cleanupHeroUpload(publicId: string): Promise<void> {
  await apiFetch<{ deleted: boolean }>("/api/admin/site-settings/upload", {
    method: "DELETE",
    auth: true,
    body: JSON.stringify({ publicId })
  });
}

export interface UpdateSiteSettingsPayload {
  hero_video_url?: string;
  hero_video_public_id?: string | null;
  hero_video_poster_url?: string | null;
  hero_video_poster_public_id?: string | null;
  hero_desktop_media_type?: HeroMediaType;
  hero_desktop_video_url?: string | null;
  hero_desktop_video_public_id?: string | null;
  hero_desktop_image_url?: string | null;
  hero_desktop_image_public_id?: string | null;
  hero_desktop_poster_url?: string | null;
  hero_desktop_poster_public_id?: string | null;
  hero_desktop_focus?: HeroFocus;
  hero_mobile_use_desktop?: boolean;
  hero_mobile_media_type?: HeroMediaType;
  hero_mobile_video_url?: string | null;
  hero_mobile_video_public_id?: string | null;
  hero_mobile_image_url?: string | null;
  hero_mobile_image_public_id?: string | null;
  hero_mobile_poster_url?: string | null;
  hero_mobile_poster_public_id?: string | null;
  hero_mobile_focus?: HeroFocus;
  hero_overlay_strength?: number;
  hero_headline?: string;
  hero_button_text?: string;
  hero_button_link?: string;
}

export async function updateSiteSettings(
  payload: UpdateSiteSettingsPayload
): Promise<AdminSiteSettings> {
  const updated = await apiFetch<AdminSiteSettings>("/api/admin/site-settings", {
    method: "PATCH",
    auth: true,
    body: JSON.stringify(payload)
  });
  cachedSettings = { data: normalizeSiteSettings(updated), fetchedAt: Date.now() };
  notifySiteSettingsChange();
  return updated;
}

export async function resetSiteSettings(
  scope: HeroResetScope = "all"
): Promise<AdminSiteSettings> {
  const updated = await apiFetch<AdminSiteSettings>("/api/admin/site-settings/reset", {
    method: "POST",
    auth: true,
    body: JSON.stringify({ scope })
  });
  cachedSettings = { data: normalizeSiteSettings(updated), fetchedAt: Date.now() };
  notifySiteSettingsChange();
  return updated;
}

export function validateHeroVideoFile(
  file: File,
  target: "desktop" | "mobile" = "desktop"
): string | null {
  const maxBytes = target === "mobile" ? MAX_MOBILE_VIDEO_BYTES : MAX_DESKTOP_VIDEO_BYTES;
  const maxMb = target === "mobile" ? 15 : 25;
  const mime = file.type.trim().toLowerCase();
  const lowerName = file.name.toLowerCase();
  const validExt = lowerName.endsWith(".mp4") || lowerName.endsWith(".webm");
  const validMime = ALLOWED_VIDEO_MIMES.has(mime);

  if (!validMime && !(mime === "" && validExt)) {
    return "Only MP4 and WebM videos are supported.";
  }
  if (!validExt && !validMime) {
    return "Only MP4 and WebM videos are supported.";
  }
  if (file.size <= 0) {
    return "The selected video file is empty.";
  }
  if (file.size > maxBytes) {
    return `${
      target === "mobile" ? "Mobile" : "Desktop"
    } video is too large (${formatFileSize(file.size)}). Maximum allowed size is ${maxMb} MB.`;
  }
  return null;
}

export function validateHeroImageFile(
  file: File,
  target: "desktop" | "mobile" = "desktop",
  label?: string
): string | null {
  const maxBytes = target === "mobile" ? MAX_MOBILE_IMAGE_BYTES : MAX_DESKTOP_IMAGE_BYTES;
  const maxMb = target === "mobile" ? 3 : 5;
  const displayLabel = label ?? (target === "mobile" ? "Mobile image" : "Desktop image");
  const mime = file.type.trim().toLowerCase();
  const lowerName = file.name.toLowerCase();
  const validExt =
    lowerName.endsWith(".jpg") ||
    lowerName.endsWith(".jpeg") ||
    lowerName.endsWith(".png") ||
    lowerName.endsWith(".webp");
  if (!ALLOWED_IMAGE_MIMES.has(mime) && !(mime === "" && validExt)) {
    return "Choose a JPG, PNG, or WebP image.";
  }
  if (file.size <= 0) {
    return `The selected ${displayLabel.toLowerCase()} is empty.`;
  }
  if (file.size > maxBytes) {
    return `${displayLabel} is too large (${formatFileSize(file.size)}). Maximum allowed size is ${maxMb} MB.`;
  }
  return null;
}

export function validateHeroPosterFile(
  file: File,
  target: "desktop" | "mobile" = "desktop"
): string | null {
  return validateHeroImageFile(
    file,
    target,
    target === "mobile" ? "Mobile poster" : "Desktop poster"
  );
}

export function isValidHeroVideoUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed === DEFAULT_HERO_VIDEO_PATH) return true;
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

export function isValidHeroImageUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed === DEFAULT_HERO_DESKTOP_IMAGE_PATH) return true;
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

export const isValidHeroPosterUrl = isValidHeroImageUrl;

function hasUnsafeLinkChar(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f || value[i] === "\\") {
      return true;
    }
  }
  return false;
}

export function isValidHeroButtonLink(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (hasUnsafeLinkChar(trimmed)) return false;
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

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function clamp(num: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, num));
}

/**
 * Shared dark readability gradient used by both the live storefront Hero and the Admin preview.
 * At default strength 55%, desktop matches ~rgba(0,0,0,0.65) -> 0.35 (40%) -> transparent (70%).
 */
export function buildHeroOverlayBackground(
  strengthPercent: number,
  isMobile: boolean
): string {
  const s = clamp(Number.isFinite(strengthPercent) ? strengthPercent : 55, 0, 80);
  if (s === 0) return "none";
  const a = s / 100;

  if (isMobile) {
    const top = clamp(a * 0.5, 0, 0.65);
    const mid = clamp(a * 0.8, 0, 0.78);
    const bottom = clamp(a * 1.32, 0, 0.92);
    return `linear-gradient(to bottom, rgba(0,0,0,${top.toFixed(3)}) 0%, rgba(0,0,0,${mid.toFixed(3)}) 48%, rgba(0,0,0,${bottom.toFixed(3)}) 100%)`;
  }

  const left = clamp(a * 1.18, 0, 0.92);
  const mid = clamp(a * 0.64, 0, 0.72);
  const bottom = clamp(a * 0.45, 0, 0.6);
  return `linear-gradient(to right, rgba(0,0,0,${left.toFixed(3)}) 0%, rgba(0,0,0,${mid.toFixed(3)}) 40%, rgba(0,0,0,0) 70%), linear-gradient(to top, rgba(0,0,0,${bottom.toFixed(3)}) 0%, rgba(0,0,0,0) 35%)`;
}

/**
 * Resolves CSS object-position from focus setting.
 * When mobile reuses the panoramic desktop image with default "right" focus, use "85% center".
 */
export function resolveHeroObjectPosition(
  focus: HeroFocus,
  options: { isMobile?: boolean; reusingDesktopImage?: boolean } = {}
): string {
  if (options.isMobile && options.reusingDesktopImage && focus === "right") {
    return "85% center";
  }
  if (focus === "left") return "left center";
  if (focus === "right") return "right center";
  return "center center";
}

export function getOrientationWarning(
  width: number,
  height: number,
  target: "desktop" | "mobile",
  kind: "video" | "image"
): string | null {
  if (!width || !height) return null;
  if (target === "desktop" && height > width) {
    return `This ${kind} is portrait (${width}×${height}px). Landscape media (e.g. 2172×724 or 1920×1080) usually fits Desktop / PC better.`;
  }
  if (target === "mobile" && width > height * 1.05) {
    return `This ${kind} is landscape (${width}×${height}px). Portrait media (9:16 or 4:5) usually fits Mobile / Phone better.`;
  }
  return null;
}

export function readMediaDimensionsFromFile(
  file: File,
  kind: "video" | "image"
): Promise<{ width: number; height: number } | null> {
  if (typeof document === "undefined" || typeof URL === "undefined") {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    let done = false;
    const finish = (dims: { width: number; height: number } | null) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      URL.revokeObjectURL(objectUrl);
      resolve(dims);
    };
    const timer = window.setTimeout(() => finish(null), 4000);

    if (kind === "image") {
      const img = new Image();
      img.onload = () => finish({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => finish(null);
      img.src = objectUrl;
    } else {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.muted = true;
      video.onloadedmetadata = () =>
        finish({ width: video.videoWidth, height: video.videoHeight });
      video.onerror = () => finish(null);
      video.src = objectUrl;
    }
  });
}

/**
 * Generates a JPEG poster image from the first frame of a local MP4/WebM File.
 * Returns null if the browser codec cannot decode or capture a frame.
 */
export function captureFirstFramePoster(videoFile: File): Promise<File | null> {
  if (typeof document === "undefined" || typeof URL === "undefined") {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(videoFile);
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";

    let finished = false;
    const finish = (result: File | null) => {
      if (finished) return;
      finished = true;
      window.clearTimeout(timer);
      video.onloadeddata = null;
      video.onseeked = null;
      video.onerror = null;
      video.pause();
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(objectUrl);
      resolve(result);
    };

    const timer = window.setTimeout(() => finish(null), 5000);

    const drawFrame = () => {
      if (video.videoWidth <= 0 || video.videoHeight <= 0) {
        finish(null);
        return;
      }
      try {
        const maxWidth = 1280;
        const scale = Math.min(1, maxWidth / video.videoWidth);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
        canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            if (!blob || blob.size === 0) {
              finish(null);
              return;
            }
            finish(new File([blob], "hero-poster.jpg", { type: "image/jpeg" }));
          },
          "image/jpeg",
          0.82
        );
      } catch {
        finish(null);
      }
    };

    video.onerror = () => finish(null);
    video.onloadeddata = () => {
      const targetTime =
        Number.isFinite(video.duration) && video.duration > 0.2
          ? Math.min(0.1, video.duration * 0.05)
          : 0;
      if (targetTime > 0) {
        video.onseeked = () => drawFrame();
        try {
          video.currentTime = targetTime;
        } catch {
          drawFrame();
        }
      } else {
        drawFrame();
      }
    };

    video.src = objectUrl;
  });
}
