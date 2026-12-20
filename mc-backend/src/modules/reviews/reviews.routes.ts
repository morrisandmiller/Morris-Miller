import { Router } from "express";
import { parseSchema } from "../../lib/validate";
import { optionalAuth } from "../../middleware/auth";
import { reviewRateLimiter } from "../../middleware/rateLimit";
import { CreateReviewSchema } from "./reviews.schemas";
import {
  createReview,
  listProductReviewRanking,
  listPublishedReviews
} from "./reviews.service";

export const reviewsRouter = Router();

reviewsRouter.get("/", async (req, res) => {
  const productId =
    typeof req.query.productId === "string" && req.query.productId.trim()
      ? req.query.productId.trim()
      : undefined;
  const rawLimit = Number(req.query.limit);
  const limit =
    req.query.limit === "all"
      ? "all"
      : Number.isFinite(rawLimit)
        ? rawLimit
        : 30;
  const sortBy = req.query.sort === "rating" ? "rating" : "newest";
  res.json(await listPublishedReviews({ productId, limit, sortBy }));
});

reviewsRouter.get("/ranking", async (_req, res) => {
  res.json(await listProductReviewRanking());
});

reviewsRouter.post("/", reviewRateLimiter, optionalAuth, async (req, res) => {
  const input = parseSchema(CreateReviewSchema, req.body);
  const created = await createReview(input, req.user);
  res.status(201).json(created);
});
