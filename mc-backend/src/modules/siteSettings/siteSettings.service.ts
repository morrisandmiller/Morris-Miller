import type { SiteSettings } from "@prisma/client";
import { DEFAULT_SITE_SETTINGS } from "../../lib/constants";
import { HttpError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import { recordAuditLog, type AuditActor } from "../audit/audit.service";
import {
  deleteUploadedMedia,
  getStorageMode,
  type StorageMode
} from "../uploads/uploads.service";
import {
  extractFilenameFromPublicId,
  type UpdateSiteSettingsInput
} from "./siteSettings.schemas";

export interface PublicSiteSettingsDto {
  hero_video_url: string;
  hero_video_poster_url: string | null;
  hero_headline: string;
  hero_button_text: string;
  hero_button_link: string;
  updated_at: string;
}

export interface AdminSiteSettingsDto extends PublicSiteSettingsDto {
  hero_video_public_id: string | null;
  hero_video_poster_public_id: string | null;
  updated_by: string | null;
  storage_mode: StorageMode;
  default_video_url: string;
}

function serializePublic(row: SiteSettings): PublicSiteSettingsDto {
  return {
    hero_video_url: row.heroVideoUrl?.trim() || DEFAULT_SITE_SETTINGS.heroVideoUrl,
    hero_video_poster_url: row.heroVideoPosterUrl?.trim() || null,
    hero_headline: row.heroHeadline?.trim() || DEFAULT_SITE_SETTINGS.heroHeadline,
    hero_button_text: row.heroButtonText?.trim() || DEFAULT_SITE_SETTINGS.heroButtonText,
    hero_button_link: row.heroButtonLink?.trim() || DEFAULT_SITE_SETTINGS.heroButtonLink,
    updated_at: row.updatedAt.toISOString()
  };
}

function serializeAdmin(row: SiteSettings): AdminSiteSettingsDto {
  return {
    ...serializePublic(row),
    hero_video_public_id: row.heroVideoPublicId ?? null,
    hero_video_poster_public_id: row.heroVideoPosterPublicId ?? null,
    updated_by: row.updatedBy ?? null,
    storage_mode: getStorageMode(),
    default_video_url: DEFAULT_SITE_SETTINGS.heroVideoUrl
  };
}

async function ensureSiteSettingsRow(): Promise<SiteSettings> {
  return prisma.siteSettings.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      heroVideoUrl: DEFAULT_SITE_SETTINGS.heroVideoUrl,
      heroVideoPosterUrl: DEFAULT_SITE_SETTINGS.heroVideoPosterUrl,
      heroVideoPosterPublicId: DEFAULT_SITE_SETTINGS.heroVideoPosterPublicId,
      heroVideoPublicId: DEFAULT_SITE_SETTINGS.heroVideoPublicId,
      heroHeadline: DEFAULT_SITE_SETTINGS.heroHeadline,
      heroButtonText: DEFAULT_SITE_SETTINGS.heroButtonText,
      heroButtonLink: DEFAULT_SITE_SETTINGS.heroButtonLink,
      updatedBy: null
    },
    update: {}
  });
}

function doesUrlMatchPublicId(url: string, publicId: string): boolean {
  const fileName = extractFilenameFromPublicId(publicId);
  if (!fileName) return false;
  try {
    if (url.startsWith("/uploads/")) {
      return url.endsWith(`/${fileName}`);
    }
    const parsed = new URL(url);
    return parsed.pathname.endsWith(`/${fileName}`);
  } catch {
    return false;
  }
}

export async function getPublicSiteSettings(): Promise<PublicSiteSettingsDto> {
  const row = await ensureSiteSettingsRow();
  return serializePublic(row);
}

export async function getAdminSiteSettings(): Promise<AdminSiteSettingsDto> {
  const row = await ensureSiteSettingsRow();
  return serializeAdmin(row);
}

export async function updateSiteSettings(
  input: UpdateSiteSettingsInput,
  actor: AuditActor
): Promise<AdminSiteSettingsDto> {
  const previous = await ensureSiteSettingsRow();

  const nextVideoUrl = input.hero_video_url ?? previous.heroVideoUrl ?? DEFAULT_SITE_SETTINGS.heroVideoUrl;

  let nextVideoPublicId: string | null = previous.heroVideoPublicId ?? null;
  if (input.hero_video_url !== undefined) {
    if (input.hero_video_public_id) {
      if (!doesUrlMatchPublicId(nextVideoUrl, input.hero_video_public_id)) {
        throw new HttpError(
          400,
          "Uploaded video identifier does not match the video URL."
        );
      }
      nextVideoPublicId = input.hero_video_public_id;
    } else if (nextVideoUrl !== previous.heroVideoUrl) {
      // Switched to a direct external https URL or built-in default
      nextVideoPublicId = null;
    } else if (input.hero_video_public_id === null) {
      nextVideoPublicId = null;
    }
  } else if (input.hero_video_public_id !== undefined) {
    if (
      input.hero_video_public_id &&
      !doesUrlMatchPublicId(nextVideoUrl, input.hero_video_public_id)
    ) {
      throw new HttpError(
        400,
        "Uploaded video identifier does not match the video URL."
      );
    }
    nextVideoPublicId = input.hero_video_public_id;
  }

  let nextPosterUrl: string | null = previous.heroVideoPosterUrl ?? null;
  let nextPosterPublicId: string | null = previous.heroVideoPosterPublicId ?? null;
  if (input.hero_video_poster_url !== undefined) {
    nextPosterUrl = input.hero_video_poster_url?.trim() || null;
    if (!nextPosterUrl) {
      nextPosterPublicId = null;
    } else if (input.hero_video_poster_public_id) {
      if (!doesUrlMatchPublicId(nextPosterUrl, input.hero_video_poster_public_id)) {
        throw new HttpError(
          400,
          "Uploaded poster identifier does not match the poster URL."
        );
      }
      nextPosterPublicId = input.hero_video_poster_public_id;
    } else if (nextPosterUrl !== previous.heroVideoPosterUrl) {
      nextPosterPublicId = null;
    } else if (input.hero_video_poster_public_id === null) {
      nextPosterPublicId = null;
    }
  } else if (input.hero_video_poster_public_id !== undefined) {
    if (
      input.hero_video_poster_public_id &&
      (!nextPosterUrl || !doesUrlMatchPublicId(nextPosterUrl, input.hero_video_poster_public_id))
    ) {
      throw new HttpError(
        400,
        "Uploaded poster identifier does not match the poster URL."
      );
    }
    nextPosterPublicId = input.hero_video_poster_public_id;
  }

  const nextHeadline = input.hero_headline ?? previous.heroHeadline;
  const nextButtonText = input.hero_button_text ?? previous.heroButtonText;
  const nextButtonLink = input.hero_button_link ?? previous.heroButtonLink;

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.siteSettings.update({
      where: { id: "default" },
      data: {
        heroVideoUrl: nextVideoUrl,
        heroVideoPublicId: nextVideoPublicId,
        heroVideoPosterUrl: nextPosterUrl,
        heroVideoPosterPublicId: nextPosterPublicId,
        heroHeadline: nextHeadline,
        heroButtonText: nextButtonText,
        heroButtonLink: nextButtonLink,
        updatedBy: actor.name
      }
    });

    await recordAuditLog(
      tx,
      actor,
      "Updated home page hero",
      "settings",
      "site-settings",
      `Headline: "${nextHeadline.replace(/\n/g, " ")}" · Video: ${
        nextVideoUrl === DEFAULT_SITE_SETTINGS.heroVideoUrl ? "default" : nextVideoUrl
      }`
    );

    return row;
  });

  // Clean up replaced files after DB commit so a failed save never deletes the live asset.
  if (
    previous.heroVideoPublicId &&
    previous.heroVideoPublicId !== updated.heroVideoPublicId
  ) {
    await deleteUploadedMedia(previous.heroVideoPublicId);
  }
  if (
    previous.heroVideoPosterPublicId &&
    previous.heroVideoPosterPublicId !== updated.heroVideoPosterPublicId
  ) {
    await deleteUploadedMedia(previous.heroVideoPosterPublicId);
  }

  return serializeAdmin(updated);
}

export async function resetSiteSettings(actor: AuditActor): Promise<AdminSiteSettingsDto> {
  const previous = await ensureSiteSettingsRow();

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.siteSettings.update({
      where: { id: "default" },
      data: {
        heroVideoUrl: DEFAULT_SITE_SETTINGS.heroVideoUrl,
        heroVideoPublicId: null,
        heroVideoPosterUrl: null,
        heroVideoPosterPublicId: null,
        heroHeadline: DEFAULT_SITE_SETTINGS.heroHeadline,
        heroButtonText: DEFAULT_SITE_SETTINGS.heroButtonText,
        heroButtonLink: DEFAULT_SITE_SETTINGS.heroButtonLink,
        updatedBy: actor.name
      }
    });

    await recordAuditLog(
      tx,
      actor,
      "Reset home page hero to default",
      "settings",
      "site-settings",
      "Restored built-in hero video, headline, and button"
    );

    return row;
  });

  // Delete previously uploaded custom assets (deleteUploadedMedia never touches /assets/hero-loop.mp4)
  if (previous.heroVideoPublicId) {
    await deleteUploadedMedia(previous.heroVideoPublicId);
  }
  if (previous.heroVideoPosterPublicId) {
    await deleteUploadedMedia(previous.heroVideoPosterPublicId);
  }

  return serializeAdmin(updated);
}

export async function cleanupOrphanHeroUpload(publicId: string): Promise<{ deleted: boolean }> {
  const current = await ensureSiteSettingsRow();
  if (
    publicId === current.heroVideoPublicId ||
    publicId === current.heroVideoPosterPublicId
  ) {
    throw new HttpError(409, "Cannot delete an asset currently in use by the home page hero.");
  }
  const deleted = await deleteUploadedMedia(publicId);
  return { deleted };
}
