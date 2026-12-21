import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { z } from "zod";
import { signAwsRequest } from "../../lib/awsSigV4";
import { DEFAULT_SITE_SETTINGS } from "../../lib/constants";
import { env } from "../../lib/env";
import { HttpError } from "../../lib/errors";
import { logger } from "../../lib/logger";

export const UploadMediaSchema = z.object({
  dataUrl: z.string().min(1, "Image data is required."),
  resourceType: z.enum(["image", "video"]).default("image"),
  filename: z.string().trim().max(120).optional()
});

export const UploadImageSchema = UploadMediaSchema;

const IMAGE_DATA_URL_RE =
  /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i;
const VIDEO_DATA_URL_RE =
  /^data:(video\/(?:mp4|webm));base64,([A-Za-z0-9+/=]+)$/i;

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 25 * 1024 * 1024;
export const MAX_DESKTOP_VIDEO_BYTES = 25 * 1024 * 1024;
export const MAX_MOBILE_VIDEO_BYTES = 15 * 1024 * 1024;
export const MAX_DESKTOP_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_MOBILE_IMAGE_BYTES = 3 * 1024 * 1024;

export const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp"
]);
export const ALLOWED_VIDEO_MIMES = new Set(["video/mp4", "video/webm"]);

const EXT_MAP: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "video/mp4": "mp4",
  "video/webm": "webm"
};

export const UPLOADS_DIR = path.resolve(process.cwd(), "uploads");

export type StorageMode = "r2" | "s3" | "local";

export interface UploadMediaResult {
  url: string;
  publicId: string;
  storageMode: StorageMode;
  size: number;
  mimeType: string;
}

export function isR2Configured(): boolean {
  return Boolean(
    env.R2_ACCOUNT_ID &&
      env.R2_ACCESS_KEY_ID &&
      env.R2_SECRET_ACCESS_KEY &&
      env.R2_BUCKET_NAME &&
      env.R2_PUBLIC_BASE_URL
  );
}

export function isS3Configured(): boolean {
  return Boolean(
    env.S3_BUCKET &&
      env.S3_REGION &&
      env.AWS_ACCESS_KEY_ID &&
      env.AWS_SECRET_ACCESS_KEY
  );
}

export function getStorageMode(): StorageMode {
  if (isR2Configured()) return "r2";
  if (isS3Configured()) return "s3";
  return "local";
}

export function getMediaUploadMode() {
  const mode = getStorageMode();
  if (mode === "r2") {
    return {
      mode: "r2" as const,
      uploadEndpoint: "/api/admin/uploads"
    };
  }
  if (mode === "s3") {
    return {
      mode: "s3" as const,
      bucket: env.S3_BUCKET,
      region: env.S3_REGION,
      uploadEndpoint: "/api/admin/uploads"
    };
  }
  return {
    mode: "local" as const,
    uploadEndpoint: "/api/admin/uploads"
  };
}

function detectImageMime(buffer: Buffer): "image/jpeg" | "image/png" | "image/webp" | null {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

function detectVideoMime(buffer: Buffer): "video/mp4" | "video/webm" | null {
  // ISO BMFF MP4 container: bytes 4..7 == 'ftyp', reject QuickTime 'qt  '
  if (buffer.length >= 12 && buffer.toString("ascii", 4, 8) === "ftyp") {
    const majorBrand = buffer.toString("ascii", 8, 12);
    if (majorBrand === "qt  ") {
      return null;
    }
    return "video/mp4";
  }
  // EBML header used by WebM; reject Matroska (.mkv)
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    const head = buffer.subarray(0, Math.min(buffer.length, 64)).toString("ascii").toLowerCase();
    if (head.includes("matroska") && !head.includes("webm")) {
      return null;
    }
    return "video/webm";
  }
  return null;
}

function normalizeDeclaredMime(raw: string | undefined): string {
  return (raw || "").split(";")[0].trim().toLowerCase();
}

export async function uploadRawMedia(
  buffer: Buffer,
  declaredMimeRaw: string | undefined,
  resourceType: "image" | "video",
  prefix?: "hero" | "products" | "videos",
  options?: { maxBytes?: number; limitLabel?: string }
): Promise<UploadMediaResult> {
  const defaultMaxBytes = resourceType === "video" ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  const maxBytes = options?.maxBytes ?? defaultMaxBytes;
  const limitMb = Math.round(maxBytes / (1024 * 1024));
  const label = options?.limitLabel ?? (resourceType === "video" ? "Video" : "Image");
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new HttpError(
      400,
      resourceType === "video"
        ? `${label} file is empty. Choose a valid MP4 or WebM file.`
        : `${label} file is empty. Choose a valid JPG, PNG, or WebP file.`
    );
  }
  if (buffer.length > maxBytes) {
    throw new HttpError(
      400,
      `${label} is too large. Maximum allowed size is ${limitMb} MB.`
    );
  }

  const declaredMime = normalizeDeclaredMime(declaredMimeRaw);
  const allowedMimes = resourceType === "video" ? ALLOWED_VIDEO_MIMES : ALLOWED_IMAGE_MIMES;
  if (declaredMime && declaredMime !== "application/octet-stream" && !allowedMimes.has(declaredMime)) {
    throw new HttpError(
      400,
      resourceType === "video"
        ? "Only MP4 and WebM videos are supported."
        : "Only JPG, PNG, and WebP images are supported."
    );
  }

  const sniffedMime =
    resourceType === "video" ? detectVideoMime(buffer) : detectImageMime(buffer);
  if (!sniffedMime) {
    throw new HttpError(
      400,
      resourceType === "video"
        ? "Invalid video file. Upload a valid MP4 or WebM video."
        : "Invalid image file. Upload a valid JPG, PNG, or WebP image."
    );
  }

  const canonicalDeclared = declaredMime === "image/jpg" ? "image/jpeg" : declaredMime;
  if (
    canonicalDeclared &&
    canonicalDeclared !== "application/octet-stream" &&
    canonicalDeclared !== sniffedMime
  ) {
    throw new HttpError(
      400,
      resourceType === "video"
        ? "File content does not match the declared MP4 or WebM format."
        : "File content does not match the declared image format."
    );
  }

  const ext = EXT_MAP[sniffedMime];
  const id = crypto.randomUUID();
  const folder = prefix ?? (resourceType === "video" ? "videos" : "products");
  const baseFileName = prefix === "hero" ? `hero-${id}.${ext}` : `${id}.${ext}`;
  const key = `${folder}/${id}.${ext}`;

  if (isR2Configured()) {
    const endpoint = `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
    const objectUrl = `${endpoint}/${env.R2_BUCKET_NAME}/${key}`;
    const headers = signAwsRequest({
      method: "PUT",
      url: objectUrl,
      service: "s3",
      region: "auto",
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
      body: buffer,
      headers: {
        "content-type": sniffedMime,
        "cache-control": "public, max-age=31536000, immutable"
      }
    });

    const response = await fetch(objectUrl, {
      method: "PUT",
      headers,
      body: new Uint8Array(buffer)
    });

    if (!response.ok) {
      logger.error({ status: response.status, key }, "Cloudflare R2 upload failed");
      throw new HttpError(502, `Cloudflare R2 ${resourceType} upload failed.`);
    }

    return {
      url: `${env.R2_PUBLIC_BASE_URL.replace(/\/+$/, "")}/${key}`,
      publicId: `r2:${key}`,
      storageMode: "r2",
      size: buffer.length,
      mimeType: sniffedMime
    };
  }

  if (isS3Configured()) {
    const objectUrl = `https://${env.S3_BUCKET}.s3.${env.S3_REGION}.amazonaws.com/${key}`;
    const headers = signAwsRequest({
      method: "PUT",
      url: objectUrl,
      service: "s3",
      region: env.S3_REGION,
      accessKeyId: env.AWS_ACCESS_KEY_ID,
      secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
      sessionToken: env.AWS_SESSION_TOKEN || undefined,
      body: buffer,
      headers: {
        "content-type": sniffedMime,
        "cache-control": "public, max-age=31536000, immutable"
      }
    });

    const response = await fetch(objectUrl, {
      method: "PUT",
      headers,
      body: new Uint8Array(buffer)
    });

    if (!response.ok) {
      logger.error({ status: response.status, key }, "S3 upload failed");
      throw new HttpError(502, `S3 ${resourceType} upload failed.`);
    }

    return {
      url: objectUrl,
      publicId: `s3:${key}`,
      storageMode: "s3",
      size: buffer.length,
      mimeType: sniffedMime
    };
  }

  await fs.mkdir(UPLOADS_DIR, { recursive: true });
  await fs.writeFile(path.join(UPLOADS_DIR, baseFileName), buffer);

  return {
    url: `/uploads/${baseFileName}`,
    publicId: `local:${baseFileName}`,
    storageMode: "local",
    size: buffer.length,
    mimeType: sniffedMime
  };
}

export async function uploadMedia(
  dataUrl: string,
  resourceType: "image" | "video" = "image",
  prefix?: "hero" | "products" | "videos"
): Promise<{ url: string; publicId: string }> {
  const match =
    resourceType === "video"
      ? VIDEO_DATA_URL_RE.exec(dataUrl.trim())
      : IMAGE_DATA_URL_RE.exec(dataUrl.trim());
  if (!match) {
    throw new HttpError(
      400,
      resourceType === "video"
        ? "Only MP4 or WebM videos are supported."
        : "Only JPG, PNG, or WebP images are supported."
    );
  }

  const mime = match[1].toLowerCase();
  const buffer = Buffer.from(match[2], "base64");
  const result = await uploadRawMedia(buffer, mime, resourceType, prefix);
  return { url: result.url, publicId: result.publicId };
}

export async function uploadProductImage(dataUrl: string): Promise<{ url: string }> {
  const result = await uploadMedia(dataUrl, "image");
  return { url: result.url };
}

const SAFE_OBJECT_KEY_RE = /^(hero|videos|products)\/[a-zA-Z0-9._-]+$/;
const SAFE_LOCAL_NAME_RE = /^[a-zA-Z0-9._-]+$/;

/**
 * Deletes an uploaded object previously returned as `publicId` by uploadMedia/uploadRawMedia.
 * Never deletes built-in default assets (e.g. /assets/hero-loop.mp4).
 */
export async function deleteUploadedMedia(
  publicId: string | null | undefined
): Promise<boolean> {
  if (!publicId) return false;
  const trimmed = publicId.trim();
  if (
    !trimmed ||
    trimmed === DEFAULT_SITE_SETTINGS.heroVideoUrl ||
    trimmed === DEFAULT_SITE_SETTINGS.heroDesktopImageUrl ||
    trimmed.startsWith("/assets/") ||
    trimmed.includes("hero-loop.mp4") ||
    trimmed.includes("hero-desktop.webp")
  ) {
    return false;
  }

  if (trimmed.startsWith("r2:")) {
    const key = trimmed.slice(3);
    if (!SAFE_OBJECT_KEY_RE.test(key) || key.includes("..")) {
      logger.warn({ publicId: trimmed }, "Refused to delete invalid R2 object key");
      return false;
    }
    if (!isR2Configured()) {
      logger.warn({ publicId: trimmed }, "R2 not configured; skipping old object deletion");
      return false;
    }
    try {
      const endpoint = `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
      const objectUrl = `${endpoint}/${env.R2_BUCKET_NAME}/${key}`;
      const headers = signAwsRequest({
        method: "DELETE",
        url: objectUrl,
        service: "s3",
        region: "auto",
        accessKeyId: env.R2_ACCESS_KEY_ID,
        secretAccessKey: env.R2_SECRET_ACCESS_KEY,
        body: ""
      });
      const response = await fetch(objectUrl, { method: "DELETE", headers });
      if (response.ok || response.status === 204 || response.status === 404) {
        return true;
      }
      logger.warn({ status: response.status, key }, "Failed to delete old R2 object");
      return false;
    } catch (err) {
      logger.warn({ err, key }, "Error deleting old R2 object");
      return false;
    }
  }

  if (trimmed.startsWith("s3:")) {
    const key = trimmed.slice(3);
    if (!SAFE_OBJECT_KEY_RE.test(key) || key.includes("..")) {
      logger.warn({ publicId: trimmed }, "Refused to delete invalid S3 object key");
      return false;
    }
    if (!isS3Configured()) {
      logger.warn({ publicId: trimmed }, "S3 not configured; skipping old object deletion");
      return false;
    }
    try {
      const objectUrl = `https://${env.S3_BUCKET}.s3.${env.S3_REGION}.amazonaws.com/${key}`;
      const headers = signAwsRequest({
        method: "DELETE",
        url: objectUrl,
        service: "s3",
        region: env.S3_REGION,
        accessKeyId: env.AWS_ACCESS_KEY_ID,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
        sessionToken: env.AWS_SESSION_TOKEN || undefined,
        body: ""
      });
      const response = await fetch(objectUrl, { method: "DELETE", headers });
      if (response.ok || response.status === 204 || response.status === 404) {
        return true;
      }
      logger.warn({ status: response.status, key }, "Failed to delete old S3 object");
      return false;
    } catch (err) {
      logger.warn({ err, key }, "Error deleting old S3 object");
      return false;
    }
  }

  if (trimmed.startsWith("local:")) {
    const fileName = trimmed.slice(6);
    if (
      !SAFE_LOCAL_NAME_RE.test(fileName) ||
      fileName.includes("..") ||
      path.basename(fileName) !== fileName
    ) {
      logger.warn({ publicId: trimmed }, "Refused to delete invalid local filename");
      return false;
    }
    const resolved = path.resolve(UPLOADS_DIR, fileName);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
      logger.warn({ publicId: trimmed }, "Blocked path traversal on local delete");
      return false;
    }
    try {
      await fs.unlink(resolved);
      return true;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === "ENOENT") return true;
      logger.warn({ err, fileName }, "Error deleting old local file");
      return false;
    }
  }

  return false;
}
