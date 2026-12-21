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
  type HeroResetScope,
  type UpdateSiteSettingsInput
} from "./siteSettings.schemas";

export type HeroMediaType = "video" | "image";
export type HeroFocus = "left" | "center" | "right";

export interface PublicSiteSettingsDto {
  // Legacy fallback fields
  hero_video_url: string;
  hero_video_poster_url: string | null;
  // Desktop / PC
  hero_desktop_media_type: HeroMediaType;
  hero_desktop_video_url: string;
  hero_desktop_image_url: string | null;
  hero_desktop_poster_url: string | null;
  hero_desktop_focus: HeroFocus;
  // Mobile / Phone
  hero_mobile_use_desktop: boolean;
  hero_mobile_media_type: HeroMediaType;
  hero_mobile_video_url: string | null;
  hero_mobile_image_url: string | null;
  hero_mobile_poster_url: string | null;
  hero_mobile_focus: HeroFocus;
  // Overlay, copy, timestamp
  hero_overlay_strength: number;
  hero_headline: string;
  hero_button_text: string;
  hero_button_link: string;
  updated_at: string;
}

export interface AdminSiteSettingsDto extends PublicSiteSettingsDto {
  hero_video_public_id: string | null;
  hero_video_poster_public_id: string | null;
  hero_desktop_video_public_id: string | null;
  hero_desktop_image_public_id: string | null;
  hero_desktop_poster_public_id: string | null;
  hero_mobile_video_public_id: string | null;
  hero_mobile_image_public_id: string | null;
  hero_mobile_poster_public_id: string | null;
  updated_by: string | null;
  storage_mode: StorageMode;
  default_video_url: string;
  default_desktop_image_url: string;
}

function normalizeMediaType(value: string | null | undefined): HeroMediaType {
  return value === "image" ? "image" : "video";
}

function normalizeFocus(
  value: string | null | undefined,
  fallback: HeroFocus
): HeroFocus {
  if (value === "left" || value === "center" || value === "right") return value;
  return fallback;
}

function clampOverlay(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_SITE_SETTINGS.heroOverlayStrength;
  }
  return Math.max(0, Math.min(80, Math.round(value)));
}

function serializePublic(row: SiteSettings): PublicSiteSettingsDto {
  const legacyVideo = row.heroVideoUrl?.trim() || DEFAULT_SITE_SETTINGS.heroVideoUrl;
  const legacyPoster = row.heroVideoPosterUrl?.trim() || null;

  return {
    hero_video_url: legacyVideo,
    hero_video_poster_url: legacyPoster,
    hero_desktop_media_type: normalizeMediaType(row.heroDesktopMediaType),
    hero_desktop_video_url: row.heroDesktopVideoUrl?.trim() || legacyVideo,
    hero_desktop_image_url:
      row.heroDesktopImageUrl?.trim() || null,
    hero_desktop_poster_url: row.heroDesktopPosterUrl?.trim() || legacyPoster,
    hero_desktop_focus: normalizeFocus(row.heroDesktopFocus, "right"),
    hero_mobile_use_desktop: row.heroMobileUseDesktop ?? true,
    hero_mobile_media_type: normalizeMediaType(row.heroMobileMediaType),
    hero_mobile_video_url: row.heroMobileVideoUrl?.trim() || null,
    hero_mobile_image_url: row.heroMobileImageUrl?.trim() || null,
    hero_mobile_poster_url: row.heroMobilePosterUrl?.trim() || null,
    hero_mobile_focus: normalizeFocus(row.heroMobileFocus, "center"),
    hero_overlay_strength: clampOverlay(row.heroOverlayStrength),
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
    hero_desktop_video_public_id:
      row.heroDesktopVideoPublicId ?? row.heroVideoPublicId ?? null,
    hero_desktop_image_public_id: row.heroDesktopImagePublicId ?? null,
    hero_desktop_poster_public_id:
      row.heroDesktopPosterPublicId ?? row.heroVideoPosterPublicId ?? null,
    hero_mobile_video_public_id: row.heroMobileVideoPublicId ?? null,
    hero_mobile_image_public_id: row.heroMobileImagePublicId ?? null,
    hero_mobile_poster_public_id: row.heroMobilePosterPublicId ?? null,
    updated_by: row.updatedBy ?? null,
    storage_mode: getStorageMode(),
    default_video_url: DEFAULT_SITE_SETTINGS.heroVideoUrl,
    default_desktop_image_url: DEFAULT_SITE_SETTINGS.heroDesktopImageUrl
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
      heroDesktopMediaType: DEFAULT_SITE_SETTINGS.heroDesktopMediaType,
      heroDesktopVideoUrl: DEFAULT_SITE_SETTINGS.heroDesktopVideoUrl,
      heroDesktopVideoPublicId: DEFAULT_SITE_SETTINGS.heroDesktopVideoPublicId,
      heroDesktopImageUrl: DEFAULT_SITE_SETTINGS.heroDesktopImageUrl,
      heroDesktopImagePublicId: DEFAULT_SITE_SETTINGS.heroDesktopImagePublicId,
      heroDesktopPosterUrl: DEFAULT_SITE_SETTINGS.heroDesktopPosterUrl,
      heroDesktopPosterPublicId: DEFAULT_SITE_SETTINGS.heroDesktopPosterPublicId,
      heroDesktopFocus: DEFAULT_SITE_SETTINGS.heroDesktopFocus,
      heroMobileMediaType: DEFAULT_SITE_SETTINGS.heroMobileMediaType,
      heroMobileVideoUrl: DEFAULT_SITE_SETTINGS.heroMobileVideoUrl,
      heroMobileVideoPublicId: DEFAULT_SITE_SETTINGS.heroMobileVideoPublicId,
      heroMobileImageUrl: DEFAULT_SITE_SETTINGS.heroMobileImageUrl,
      heroMobileImagePublicId: DEFAULT_SITE_SETTINGS.heroMobileImagePublicId,
      heroMobilePosterUrl: DEFAULT_SITE_SETTINGS.heroMobilePosterUrl,
      heroMobilePosterPublicId: DEFAULT_SITE_SETTINGS.heroMobilePosterPublicId,
      heroMobileFocus: DEFAULT_SITE_SETTINGS.heroMobileFocus,
      heroMobileUseDesktop: DEFAULT_SITE_SETTINGS.heroMobileUseDesktop,
      heroOverlayStrength: DEFAULT_SITE_SETTINGS.heroOverlayStrength,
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

function resolvePair(options: {
  label: string;
  prevUrl: string | null;
  prevPublicId: string | null;
  inputUrl: string | null | undefined;
  inputPublicId: string | null | undefined;
  fallbackUrl?: string | null;
}): { url: string | null; publicId: string | null } {
  const { label, prevUrl, prevPublicId, inputUrl, inputPublicId, fallbackUrl = null } = options;

  let nextUrl = prevUrl;
  let nextPublicId = prevPublicId;

  if (inputUrl !== undefined) {
    const trimmed = inputUrl?.trim() || "";
    nextUrl = trimmed || fallbackUrl;
    if (!nextUrl) {
      nextPublicId = null;
    } else if (inputPublicId) {
      if (!doesUrlMatchPublicId(nextUrl, inputPublicId)) {
        throw new HttpError(400, `Uploaded ${label} identifier does not match the ${label} URL.`);
      }
      nextPublicId = inputPublicId;
    } else if (nextUrl !== prevUrl) {
      nextPublicId = null;
    } else if (inputPublicId === null) {
      nextPublicId = null;
    }
  } else if (inputPublicId !== undefined) {
    if (inputPublicId && (!nextUrl || !doesUrlMatchPublicId(nextUrl, inputPublicId))) {
      throw new HttpError(400, `Uploaded ${label} identifier does not match the ${label} URL.`);
    }
    nextPublicId = inputPublicId;
  }

  return { url: nextUrl, publicId: nextPublicId };
}

function collectPublicIds(row: SiteSettings): Set<string> {
  const ids = [
    row.heroVideoPublicId,
    row.heroVideoPosterPublicId,
    row.heroDesktopVideoPublicId,
    row.heroDesktopImagePublicId,
    row.heroDesktopPosterPublicId,
    row.heroMobileVideoPublicId,
    row.heroMobileImagePublicId,
    row.heroMobilePosterPublicId
  ];
  return new Set(ids.filter((id): id is string => Boolean(id && id.trim())));
}

async function deleteUnusedPublicIds(previous: SiteSettings, updated: SiteSettings): Promise<void> {
  const previousIds = collectPublicIds(previous);
  const stillInUse = collectPublicIds(updated);
  for (const pid of previousIds) {
    if (!stillInUse.has(pid)) {
      await deleteUploadedMedia(pid);
    }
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

  // Desktop video (accepts new desktop fields or legacy hero_video_* fields)
  const desktopVideo = resolvePair({
    label: "desktop video",
    prevUrl: previous.heroDesktopVideoUrl ?? previous.heroVideoUrl ?? DEFAULT_SITE_SETTINGS.heroVideoUrl,
    prevPublicId: previous.heroDesktopVideoPublicId ?? previous.heroVideoPublicId ?? null,
    inputUrl:
      input.hero_desktop_video_url !== undefined
        ? input.hero_desktop_video_url
        : input.hero_video_url,
    inputPublicId:
      input.hero_desktop_video_public_id !== undefined
        ? input.hero_desktop_video_public_id
        : input.hero_video_public_id,
    fallbackUrl: DEFAULT_SITE_SETTINGS.heroVideoUrl
  });

  // Desktop image
  const desktopImage = resolvePair({
    label: "desktop image",
    prevUrl: previous.heroDesktopImageUrl ?? null,
    prevPublicId: previous.heroDesktopImagePublicId ?? null,
    inputUrl: input.hero_desktop_image_url,
    inputPublicId: input.hero_desktop_image_public_id,
    fallbackUrl: null
  });

  // Desktop poster (accepts new desktop poster or legacy hero_video_poster_* fields)
  const desktopPoster = resolvePair({
    label: "desktop poster",
    prevUrl: previous.heroDesktopPosterUrl ?? previous.heroVideoPosterUrl ?? null,
    prevPublicId: previous.heroDesktopPosterPublicId ?? previous.heroVideoPosterPublicId ?? null,
    inputUrl:
      input.hero_desktop_poster_url !== undefined
        ? input.hero_desktop_poster_url
        : input.hero_video_poster_url,
    inputPublicId:
      input.hero_desktop_poster_public_id !== undefined
        ? input.hero_desktop_poster_public_id
        : input.hero_video_poster_public_id,
    fallbackUrl: null
  });

  // Mobile video
  const mobileVideo = resolvePair({
    label: "mobile video",
    prevUrl: previous.heroMobileVideoUrl ?? null,
    prevPublicId: previous.heroMobileVideoPublicId ?? null,
    inputUrl: input.hero_mobile_video_url,
    inputPublicId: input.hero_mobile_video_public_id,
    fallbackUrl: null
  });

  // Mobile image
  const mobileImage = resolvePair({
    label: "mobile image",
    prevUrl: previous.heroMobileImageUrl ?? null,
    prevPublicId: previous.heroMobileImagePublicId ?? null,
    inputUrl: input.hero_mobile_image_url,
    inputPublicId: input.hero_mobile_image_public_id,
    fallbackUrl: null
  });

  // Mobile poster
  const mobilePoster = resolvePair({
    label: "mobile poster",
    prevUrl: previous.heroMobilePosterUrl ?? null,
    prevPublicId: previous.heroMobilePosterPublicId ?? null,
    inputUrl: input.hero_mobile_poster_url,
    inputPublicId: input.hero_mobile_poster_public_id,
    fallbackUrl: null
  });

  const nextDesktopType =
    input.hero_desktop_media_type ?? normalizeMediaType(previous.heroDesktopMediaType);
  const nextDesktopFocus =
    input.hero_desktop_focus ?? normalizeFocus(previous.heroDesktopFocus, "right");

  const nextMobileUseDesktop =
    input.hero_mobile_use_desktop ?? previous.heroMobileUseDesktop ?? true;
  const nextMobileType =
    input.hero_mobile_media_type ?? normalizeMediaType(previous.heroMobileMediaType);
  const nextMobileFocus =
    input.hero_mobile_focus ?? normalizeFocus(previous.heroMobileFocus, "center");

  const nextOverlayStrength =
    input.hero_overlay_strength !== undefined
      ? clampOverlay(input.hero_overlay_strength)
      : clampOverlay(previous.heroOverlayStrength);

  const nextHeadline = input.hero_headline ?? previous.heroHeadline;
  const nextButtonText = input.hero_button_text ?? previous.heroButtonText;
  const nextButtonLink = input.hero_button_link ?? previous.heroButtonLink;

  // Validate active media slots have valid URLs when explicitly saved
  if (nextDesktopType === "image" && !desktopImage.url) {
    throw new HttpError(400, "Choose a desktop hero image or enter a valid image URL.");
  }
  if (nextDesktopType === "video" && !desktopVideo.url) {
    throw new HttpError(400, "Choose a desktop hero video or enter a valid https .mp4/.webm URL.");
  }
  if (!nextMobileUseDesktop) {
    if (nextMobileType === "image" && !mobileImage.url) {
      throw new HttpError(
        400,
        "Choose a mobile hero image, or enable 'Use the desktop media on mobile too'."
      );
    }
    if (nextMobileType === "video" && !mobileVideo.url) {
      throw new HttpError(
        400,
        "Choose a mobile hero video, or enable 'Use the desktop media on mobile too'."
      );
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.siteSettings.update({
      where: { id: "default" },
      data: {
        // Keep legacy fields synced with desktop video/poster
        heroVideoUrl: desktopVideo.url || DEFAULT_SITE_SETTINGS.heroVideoUrl,
        heroVideoPublicId: desktopVideo.publicId,
        heroVideoPosterUrl: desktopPoster.url,
        heroVideoPosterPublicId: desktopPoster.publicId,
        // Desktop
        heroDesktopMediaType: nextDesktopType,
        heroDesktopVideoUrl: desktopVideo.url || DEFAULT_SITE_SETTINGS.heroVideoUrl,
        heroDesktopVideoPublicId: desktopVideo.publicId,
        heroDesktopImageUrl: desktopImage.url,
        heroDesktopImagePublicId: desktopImage.publicId,
        heroDesktopPosterUrl: desktopPoster.url,
        heroDesktopPosterPublicId: desktopPoster.publicId,
        heroDesktopFocus: nextDesktopFocus,
        // Mobile
        heroMobileUseDesktop: nextMobileUseDesktop,
        heroMobileMediaType: nextMobileType,
        heroMobileVideoUrl: mobileVideo.url,
        heroMobileVideoPublicId: mobileVideo.publicId,
        heroMobileImageUrl: mobileImage.url,
        heroMobileImagePublicId: mobileImage.publicId,
        heroMobilePosterUrl: mobilePoster.url,
        heroMobilePosterPublicId: mobilePoster.publicId,
        heroMobileFocus: nextMobileFocus,
        // Overlay & copy
        heroOverlayStrength: nextOverlayStrength,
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
      `Desktop: ${nextDesktopType} (${nextDesktopFocus}) · Mobile: ${
        nextMobileUseDesktop ? "same as desktop" : `${nextMobileType} (${nextMobileFocus})`
      } · Overlay: ${nextOverlayStrength}%`
    );

    return row;
  });

  await deleteUnusedPublicIds(previous, updated);
  return serializeAdmin(updated);
}

export async function resetSiteSettings(
  actor: AuditActor,
  scope: HeroResetScope = "all"
): Promise<AdminSiteSettingsDto> {
  const previous = await ensureSiteSettingsRow();

  const data =
    scope === "desktop"
      ? {
          heroVideoUrl: DEFAULT_SITE_SETTINGS.heroVideoUrl,
          heroVideoPublicId: null,
          heroVideoPosterUrl: null,
          heroVideoPosterPublicId: null,
          heroDesktopMediaType: DEFAULT_SITE_SETTINGS.heroDesktopMediaType,
          heroDesktopVideoUrl: DEFAULT_SITE_SETTINGS.heroDesktopVideoUrl,
          heroDesktopVideoPublicId: null,
          heroDesktopImageUrl: DEFAULT_SITE_SETTINGS.heroDesktopImageUrl,
          heroDesktopImagePublicId: null,
          heroDesktopPosterUrl: null,
          heroDesktopPosterPublicId: null,
          heroDesktopFocus: DEFAULT_SITE_SETTINGS.heroDesktopFocus,
          updatedBy: actor.name
        }
      : scope === "mobile"
        ? {
            heroMobileUseDesktop: true,
            heroMobileMediaType: DEFAULT_SITE_SETTINGS.heroMobileMediaType,
            heroMobileVideoUrl: null,
            heroMobileVideoPublicId: null,
            heroMobileImageUrl: null,
            heroMobileImagePublicId: null,
            heroMobilePosterUrl: null,
            heroMobilePosterPublicId: null,
            heroMobileFocus: DEFAULT_SITE_SETTINGS.heroMobileFocus,
            updatedBy: actor.name
          }
        : {
            heroVideoUrl: DEFAULT_SITE_SETTINGS.heroVideoUrl,
            heroVideoPublicId: null,
            heroVideoPosterUrl: null,
            heroVideoPosterPublicId: null,
            heroDesktopMediaType: DEFAULT_SITE_SETTINGS.heroDesktopMediaType,
            heroDesktopVideoUrl: DEFAULT_SITE_SETTINGS.heroDesktopVideoUrl,
            heroDesktopVideoPublicId: null,
            heroDesktopImageUrl: DEFAULT_SITE_SETTINGS.heroDesktopImageUrl,
            heroDesktopImagePublicId: null,
            heroDesktopPosterUrl: null,
            heroDesktopPosterPublicId: null,
            heroDesktopFocus: DEFAULT_SITE_SETTINGS.heroDesktopFocus,
            heroMobileUseDesktop: true,
            heroMobileMediaType: DEFAULT_SITE_SETTINGS.heroMobileMediaType,
            heroMobileVideoUrl: null,
            heroMobileVideoPublicId: null,
            heroMobileImageUrl: null,
            heroMobileImagePublicId: null,
            heroMobilePosterUrl: null,
            heroMobilePosterPublicId: null,
            heroMobileFocus: DEFAULT_SITE_SETTINGS.heroMobileFocus,
            heroOverlayStrength: DEFAULT_SITE_SETTINGS.heroOverlayStrength,
            heroHeadline: DEFAULT_SITE_SETTINGS.heroHeadline,
            heroButtonText: DEFAULT_SITE_SETTINGS.heroButtonText,
            heroButtonLink: DEFAULT_SITE_SETTINGS.heroButtonLink,
            updatedBy: actor.name
          };

  const actionLabel =
    scope === "desktop"
      ? "Reset desktop home page hero to default"
      : scope === "mobile"
        ? "Reset mobile home page hero to default"
        : "Reset home page hero to default";

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.siteSettings.update({
      where: { id: "default" },
      data
    });

    await recordAuditLog(
      tx,
      actor,
      actionLabel,
      "settings",
      "site-settings",
      scope === "mobile"
        ? "Mobile hero set to reuse desktop media"
        : "Restored built-in default media"
    );

    return row;
  });

  await deleteUnusedPublicIds(previous, updated);
  return serializeAdmin(updated);
}

export async function cleanupOrphanHeroUpload(publicId: string): Promise<{ deleted: boolean }> {
  const current = await ensureSiteSettingsRow();
  if (collectPublicIds(current).has(publicId)) {
    throw new HttpError(409, "Cannot delete an asset currently in use by the home page hero.");
  }
  const deleted = await deleteUploadedMedia(publicId);
  return { deleted };
}
