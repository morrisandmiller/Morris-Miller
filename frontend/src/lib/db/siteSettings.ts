import type { AdminSiteSettings, SiteSettings } from "../../types";
import {
  API_BASE,
  ApiError,
  apiFetch,
  getAccessToken,
  refreshAuthSession,
  resolveApiAssetUrl
} from "../api";
import { MEDIA_URLS } from "../media";

export const MAX_HERO_VIDEO_BYTES = 25 * 1024 * 1024;
export const MAX_HERO_POSTER_BYTES = 5 * 1024 * 1024;
const DEFAULT_HERO_VIDEO_PATH = "/assets/hero-loop.mp4";
const LOCAL_HERO_VIDEO_RE = /^\/uploads\/hero-[a-f0-9-]+\.(mp4|webm)$/i;
const LOCAL_HERO_IMAGE_RE = /^\/uploads\/hero-[a-f0-9-]+\.(jpg|png|webp)$/i;
const ALLOWED_VIDEO_MIMES = new Set(["video/mp4", "video/webm"]);
const ALLOWED_IMAGE_MIMES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const CACHE_TTL_MS = 30_000;

export const SITE_SETTINGS_CHANGE_EVENT = "mc-site-settings-change";

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  hero_video_url: MEDIA_URLS.heroVideo,
  hero_video_poster_url: null,
  hero_headline: "Tailored with\nprecision.",
  hero_button_text: "Shop Now",
  hero_button_link: "/men",
  updated_at: ""
};

let cachedSettings: { data: SiteSettings; fetchedAt: number } | null = null;
let inflightRequest: Promise<SiteSettings> | null = null;

function normalizeSiteSettings(raw: Partial<SiteSettings> | null | undefined): SiteSettings {
  const rawVideoUrl = (raw?.hero_video_url || "").trim();
  const isDefaultSeedPath = !rawVideoUrl || rawVideoUrl === DEFAULT_HERO_VIDEO_PATH;
  const resolvedVideoUrl = isDefaultSeedPath
    ? DEFAULT_SITE_SETTINGS.hero_video_url
    : resolveApiAssetUrl(rawVideoUrl);

  const rawPosterUrl = (raw?.hero_video_poster_url || "").trim();
  const resolvedPosterUrl = rawPosterUrl ? resolveApiAssetUrl(rawPosterUrl) : null;

  return {
    hero_video_url: resolvedVideoUrl,
    hero_video_poster_url: resolvedPosterUrl,
    hero_headline: (raw?.hero_headline || "").trim() || DEFAULT_SITE_SETTINGS.hero_headline,
    hero_button_text: (raw?.hero_button_text || "").trim() || DEFAULT_SITE_SETTINGS.hero_button_text,
    hero_button_link: (raw?.hero_button_link || "").trim() || DEFAULT_SITE_SETTINGS.hero_button_link,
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

export async function getSiteSettings(options: { force?: boolean } = {}): Promise<SiteSettings> {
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

function sendRawUpload(
  file: Blob,
  mimeType: string,
  resourceType: "video" | "image",
  token: string | null,
  onProgress?: (percent: number) => void
): Promise<{ status: number; bodyText: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(
      "POST",
      `${API_BASE}/api/admin/site-settings/upload?resourceType=${resourceType}`
    );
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
  onProgress?: (percent: number) => void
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

  let res = await sendRawUpload(file, mimeType, resourceType, token, onProgress);
  if (res.status === 401) {
    const refreshed = await refreshAuthSession();
    if (refreshed) {
      token = getAccessToken();
      res = await sendRawUpload(file, mimeType, resourceType, token, onProgress);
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
    throw new ApiError(res.status, message, typeof parsed?.code === "string" ? parsed.code : undefined);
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

export async function resetSiteSettings(): Promise<AdminSiteSettings> {
  const updated = await apiFetch<AdminSiteSettings>("/api/admin/site-settings/reset", {
    method: "POST",
    auth: true
  });
  cachedSettings = { data: normalizeSiteSettings(updated), fetchedAt: Date.now() };
  notifySiteSettingsChange();
  return updated;
}

export function validateHeroVideoFile(file: File): string | null {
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
  if (file.size > MAX_HERO_VIDEO_BYTES) {
    return `Video is too large (${formatFileSize(file.size)}). Maximum allowed size is 25 MB.`;
  }
  return null;
}

export function validateHeroPosterFile(file: File): string | null {
  const mime = file.type.trim().toLowerCase();
  const lowerName = file.name.toLowerCase();
  const validExt =
    lowerName.endsWith(".jpg") ||
    lowerName.endsWith(".jpeg") ||
    lowerName.endsWith(".png") ||
    lowerName.endsWith(".webp");
  if (!ALLOWED_IMAGE_MIMES.has(mime) && !(mime === "" && validExt)) {
    return "Choose a JPG, PNG, or WebP poster image.";
  }
  if (file.size <= 0) {
    return "The selected poster image is empty.";
  }
  if (file.size > MAX_HERO_POSTER_BYTES) {
    return `Poster image is too large (${formatFileSize(file.size)}). Maximum allowed size is 5 MB.`;
  }
  return null;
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
