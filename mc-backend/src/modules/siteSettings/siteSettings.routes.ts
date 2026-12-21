import { Router, type Request, type Response } from "express";
import { HttpError } from "../../lib/errors";
import { parseSchema } from "../../lib/validate";
import { requireAuth } from "../../middleware/auth";
import { requireAdmin } from "../../middleware/requireAdmin";
import {
  MAX_DESKTOP_IMAGE_BYTES,
  MAX_DESKTOP_VIDEO_BYTES,
  MAX_MOBILE_IMAGE_BYTES,
  MAX_MOBILE_VIDEO_BYTES,
  uploadRawMedia
} from "../uploads/uploads.service";
import {
  DeleteHeroUploadSchema,
  ResetSiteSettingsSchema,
  UpdateSiteSettingsSchema
} from "./siteSettings.schemas";
import {
  cleanupOrphanHeroUpload,
  getAdminSiteSettings,
  getPublicSiteSettings,
  resetSiteSettings,
  updateSiteSettings
} from "./siteSettings.service";

export const siteSettingsRouter = Router();

siteSettingsRouter.get("/", async (_req, res) => {
  const settings = await getPublicSiteSettings();
  res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
  res.json(settings);
});

export async function uploadHeroMediaHandler(
  req: Request,
  res: Response
): Promise<void> {
  const resourceTypeParam = String(req.query.resourceType || "video").toLowerCase();
  if (resourceTypeParam !== "video" && resourceTypeParam !== "image") {
    throw new HttpError(400, "resourceType must be 'video' or 'image'.");
  }

  const targetParam = String(req.query.target || "desktop").toLowerCase();
  if (targetParam !== "desktop" && targetParam !== "mobile") {
    throw new HttpError(400, "target must be 'desktop' or 'mobile'.");
  }

  const slotParam = String(req.query.slot || resourceTypeParam).toLowerCase();
  if (slotParam !== "video" && slotParam !== "image" && slotParam !== "poster") {
    throw new HttpError(400, "slot must be 'video', 'image', or 'poster'.");
  }

  const declaredMime =
    typeof req.headers["content-type"] === "string"
      ? req.headers["content-type"].split(";")[0].trim().toLowerCase()
      : undefined;

  if (resourceTypeParam === "video") {
    if (
      declaredMime &&
      declaredMime !== "application/octet-stream" &&
      declaredMime !== "video/mp4" &&
      declaredMime !== "video/webm"
    ) {
      throw new HttpError(400, "Only MP4 and WebM videos are supported.");
    }
  } else if (
    declaredMime &&
    declaredMime !== "application/octet-stream" &&
    declaredMime !== "image/jpeg" &&
    declaredMime !== "image/jpg" &&
    declaredMime !== "image/png" &&
    declaredMime !== "image/webp"
  ) {
    throw new HttpError(400, "Only JPG, PNG, and WebP images are supported.");
  }

  const maxBytes =
    resourceTypeParam === "video"
      ? targetParam === "mobile"
        ? MAX_MOBILE_VIDEO_BYTES
        : MAX_DESKTOP_VIDEO_BYTES
      : targetParam === "mobile"
        ? MAX_MOBILE_IMAGE_BYTES
        : MAX_DESKTOP_IMAGE_BYTES;

  const limitLabel =
    slotParam === "poster"
      ? `${targetParam === "mobile" ? "Mobile" : "Desktop"} poster`
      : resourceTypeParam === "video"
        ? `${targetParam === "mobile" ? "Mobile" : "Desktop"} video`
        : `${targetParam === "mobile" ? "Mobile" : "Desktop"} image`;

  const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  const result = await uploadRawMedia(buffer, declaredMime, resourceTypeParam, "hero", {
    maxBytes,
    limitLabel
  });
  res.status(201).json(result);
}

export const adminSiteSettingsRouter = Router();

adminSiteSettingsRouter.use(requireAuth, requireAdmin);

adminSiteSettingsRouter.get("/", async (_req, res) => {
  res.json(await getAdminSiteSettings());
});

adminSiteSettingsRouter.patch("/", async (req, res) => {
  const input = parseSchema(UpdateSiteSettingsSchema, req.body);
  const actor = { id: req.user!.id, name: req.user!.name };
  res.json(await updateSiteSettings(input, actor));
});

adminSiteSettingsRouter.post("/reset", async (req, res) => {
  const parsed = parseSchema(ResetSiteSettingsSchema, req.body ?? undefined);
  const actor = { id: req.user!.id, name: req.user!.name };
  res.json(await resetSiteSettings(actor, parsed?.scope ?? "all"));
});

adminSiteSettingsRouter.delete("/upload", async (req, res) => {
  const input = parseSchema(DeleteHeroUploadSchema, req.body);
  res.json(await cleanupOrphanHeroUpload(input.publicId));
});
