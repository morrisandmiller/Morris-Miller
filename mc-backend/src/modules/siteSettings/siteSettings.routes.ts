import { Router, type Request, type Response } from "express";
import { HttpError } from "../../lib/errors";
import { parseSchema } from "../../lib/validate";
import { requireAuth } from "../../middleware/auth";
import { requireAdmin } from "../../middleware/requireAdmin";
import { uploadRawMedia } from "../uploads/uploads.service";
import {
  DeleteHeroUploadSchema,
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

  const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  const result = await uploadRawMedia(buffer, declaredMime, resourceTypeParam, "hero");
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
  const actor = { id: req.user!.id, name: req.user!.name };
  res.json(await resetSiteSettings(actor));
});

adminSiteSettingsRouter.delete("/upload", async (req, res) => {
  const input = parseSchema(DeleteHeroUploadSchema, req.body);
  res.json(await cleanupOrphanHeroUpload(input.publicId));
});
