import { Router } from "express";
import { parseSchema } from "../../lib/validate";
import { optionalAuth } from "../../middleware/auth";
import { visitRateLimiter } from "../../middleware/rateLimit";
import { RecordVisitSchema } from "./stats.schemas";
import { getLiveStats, recordSiteVisit } from "./stats.service";

export const statsRouter = Router();

statsRouter.get("/", async (_req, res) => {
  res.json(await getLiveStats());
});

statsRouter.post("/visit", visitRateLimiter, optionalAuth, async (req, res) => {
  const input = parseSchema(RecordVisitSchema, req.body);
  const stats = await recordSiteVisit(input, req.user);
  res.json(stats);
});
