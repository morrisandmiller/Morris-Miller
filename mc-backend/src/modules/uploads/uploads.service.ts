import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { z } from "zod";
import { signAwsRequest } from "../../lib/awsSigV4";
import { env } from "../../lib/env";
import { HttpError } from "../../lib/errors";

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
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const EXT_MAP: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp"
};

export const UPLOADS_DIR = path.resolve(process.cwd(), "uploads");

function isR2Configured(): boolean {
  return Boolean(
    env.R2_ACCOUNT_ID &&
      env.R2_ACCESS_KEY_ID &&
      env.R2_SECRET_ACCESS_KEY &&
      env.R2_BUCKET_NAME &&
      env.R2_PUBLIC_BASE_URL
  );
}

function isS3Configured(): boolean {
  return Boolean(
    env.S3_BUCKET &&
      env.S3_REGION &&
      env.AWS_ACCESS_KEY_ID &&
      env.AWS_SECRET_ACCESS_KEY
  );
}

export function getMediaUploadMode() {
  if (isR2Configured()) {
    return {
      mode: "r2" as const,
      uploadEndpoint: "/api/admin/uploads"
    };
  }
  if (isS3Configured()) {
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

export async function uploadMedia(
  dataUrl: string,
  resourceType: "image" | "video" = "image"
): Promise<{ url: string }> {
  const match =
    resourceType === "video"
      ? VIDEO_DATA_URL_RE.exec(dataUrl.trim())
      : IMAGE_DATA_URL_RE.exec(dataUrl.trim());
  if (!match) {
    throw new HttpError(
      400,
      resourceType === "video"
        ? "Only MP4 or WEBM base64 videos are supported."
        : "Only JPG, PNG, or WEBP base64 images are supported."
    );
  }

  const mime = match[1].toLowerCase();
  const base64 = match[2];
  const buffer = Buffer.from(base64, "base64");
  const maxBytes = resourceType === "video" ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (buffer.length === 0 || buffer.length > maxBytes) {
    throw new HttpError(
      400,
      resourceType === "video"
        ? "Video must be between 1 byte and 100 MB."
        : "Image must be between 1 byte and 5 MB."
    );
  }

  const ext =
    resourceType === "video"
      ? mime === "video/webm"
        ? "webm"
        : "mp4"
      : EXT_MAP[mime] || "jpg";
  const fileName = `${crypto.randomUUID()}.${ext}`;

  if (isR2Configured()) {
    const key = `${resourceType === "video" ? "videos" : "products"}/${fileName}`;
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
        "content-type": mime,
        "cache-control": "public, max-age=31536000, immutable"
      }
    });

    const response = await fetch(objectUrl, {
      method: "PUT",
      headers,
      body: new Uint8Array(buffer)
    });

    if (!response.ok) {
      throw new HttpError(502, `Cloudflare R2 ${resourceType} upload failed.`);
    }

    return {
      url: `${env.R2_PUBLIC_BASE_URL.replace(/\/+$/, "")}/${key}`
    };
  }

  if (isS3Configured()) {
    const key = `${resourceType === "video" ? "videos" : "products"}/${fileName}`;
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
        "content-type": mime,
        "cache-control": "public, max-age=31536000, immutable"
      }
    });

    const response = await fetch(objectUrl, {
      method: "PUT",
      headers,
      body: new Uint8Array(buffer)
    });

    if (!response.ok) {
      throw new HttpError(502, `S3 ${resourceType} upload failed.`);
    }
    return { url: objectUrl };
  }

  await fs.mkdir(UPLOADS_DIR, { recursive: true });
  await fs.writeFile(path.join(UPLOADS_DIR, fileName), buffer);

  return { url: `/uploads/${fileName}` };
}

export async function uploadProductImage(dataUrl: string): Promise<{ url: string }> {
  return uploadMedia(dataUrl, "image");
}
