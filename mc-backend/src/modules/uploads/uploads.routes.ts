import { Router } from "express";
import { parseSchema } from "../../lib/validate";
import { requireAuth } from "../../middleware/auth";
import { requirePermission, requireStaff } from "../../middleware/requireAdmin";
import {
  getMediaUploadMode,
  UploadMediaSchema,
  uploadMedia
} from "./uploads.service";

export const uploadsRouter = Router();

uploadsRouter.use(requireAuth, requireStaff);

uploadsRouter.post("/signature", requirePermission("products", "events"), (_req, res) => {
  res.json(getMediaUploadMode());
});

uploadsRouter.post("/", requirePermission("products", "events"), async (req, res) => {
  const input = parseSchema(UploadMediaSchema, req.body);
  const result = await uploadMedia(input.dataUrl, input.resourceType);
  res.status(201).json(result);
});
