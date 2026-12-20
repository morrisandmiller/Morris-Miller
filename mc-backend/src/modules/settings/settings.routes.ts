import { Router } from "express";
import { getPublicSettings } from "./settings.service";

export const settingsRouter = Router();

settingsRouter.get("/", async (_req, res) => {
  const settings = await getPublicSettings();
  res.json(settings);
});
