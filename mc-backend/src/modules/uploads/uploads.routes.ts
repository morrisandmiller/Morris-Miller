import { Router } from "express";
import { parseSchema } from "../../lib/validate";
import { requireAuth } from "../../middleware/auth";
import { requireAdmin } from "../../middleware/requireAdmin";
import {
  getMediaUploadMode,
  UploadMediaSchema,
  uploadMedia
} from "./uploads.service";

export const uploadsRouter = Router();

uploadsRouter.use(requireAuth, requireAdmin);

uploadsRouter.post("/signature", (_req, res) => {
  res.json(getMediaUploadMode());
});

uploadsRouter.post("/", async (req, res) => {
  const input = parseSchema(UploadMediaSchema, req.body);
  const result = await uploadMedia(input.dataUrl, input.resourceType);
  res.status(201).json(result);
});
