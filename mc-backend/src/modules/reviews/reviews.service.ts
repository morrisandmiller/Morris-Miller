import type { Review } from "@prisma/client";
import { HttpError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import type { AuthenticatedUser } from "../../middleware/auth";
import type { CreateReviewInput } from "./reviews.schemas";

export interface ReviewDto {
  id: string;
  productId?: string;
  productTitle?: string;
  userId?: string;
  authorName: string;
  location: string;
  rating: number;
  title: string;
  comment: string;
  verified: boolean;
  published: boolean;
  createdAt: string;
}

export interface ReviewsListDto {
  reviews: ReviewDto[];
  summary: {
    totalReviews: number;
    averageRating: number;
  };
}

export interface ProductReviewRankingDto {
  productId: string;
  reviewCount: number;
  averageRating: number;
}

export function serializeReview(
  row: Review & { product?: { title: string } | null }
): ReviewDto {
  return {
    id: row.id,
    ...(row.productId ? { productId: row.productId } : {}),
    ...(row.product?.title ? { productTitle: row.product.title } : {}),
    ...(row.userId ? { userId: row.userId } : {}),
    authorName: row.authorName,
    location: row.location,
    rating: row.rating,
    title: row.title,
    comment: row.comment,
    verified: row.verified,
    published: row.published,
    createdAt: row.createdAt.toISOString()
  };
}

export async function listPublishedReviews(options?: {
  productId?: string;
  limit?: number | "all";
  sortBy?: "newest" | "rating";
}): Promise<ReviewsListDto> {
  const where = {
    published: true,
    ...(options?.productId ? { productId: options.productId } : {})
  };
  const limit =
    options?.limit === "all"
      ? "all"
      : Math.min(Math.max(1, options?.limit ?? 30), 100);
  const orderBy =
    options?.sortBy === "rating"
      ? [{ rating: "desc" as const }, { createdAt: "desc" as const }]
      : { createdAt: "desc" as const };

  const rows = await prisma.review.findMany({
    where,
    include: { product: { select: { title: true } } },
    orderBy,
    take: limit === "all" ? undefined : limit
  });
  const agg = await prisma.review.aggregate({
    where,
    _count: { _all: true },
    _avg: { rating: true }
  });

  const totalReviews = agg._count._all;
  const averageRating =
    totalReviews > 0 && agg._avg.rating !== null
      ? Math.round(agg._avg.rating * 10) / 10
      : 0;

  return {
    reviews: rows.map(serializeReview),
    summary: {
      totalReviews,
      averageRating
    }
  };
}

export async function listProductReviewRanking(): Promise<ProductReviewRankingDto[]> {
  const rows = await prisma.review.groupBy({
    by: ["productId"],
    where: {
      published: true,
      productId: { not: null }
    },
    _count: { _all: true },
    _avg: { rating: true }
  });

  return rows
    .filter((row) => row.productId !== null)
    .map((row) => ({
      productId: row.productId as string,
      reviewCount: row._count._all,
      averageRating:
        row._avg.rating === null
          ? 0
          : Math.round(row._avg.rating * 10) / 10
    }))
    .sort(
      (a, b) =>
        b.reviewCount - a.reviewCount ||
        b.averageRating - a.averageRating ||
        a.productId.localeCompare(b.productId)
    );
}

export async function createReview(
  input: CreateReviewInput,
  user?: AuthenticatedUser
): Promise<ReviewDto> {
  const normalizedProductId = input.productId?.trim() || null;

  if (normalizedProductId) {
    const product = await prisma.product.findFirst({
      where: { id: normalizedProductId, published: true },
      select: { id: true }
    });
    if (!product) {
      throw new HttpError(404, "Product not found.");
    }
  }

  const resolvedAuthor = (input.authorName?.trim() || user?.name?.trim() || "").slice(0, 80);
  if (resolvedAuthor.length < 2) {
    throw new HttpError(400, "Please enter your name (at least 2 characters).", "VALIDATION_ERROR");
  }

  let verified = false;
  if (user) {
    const matchingOrder = await prisma.order.findFirst({
      where: {
        userId: user.id,
        status: { not: "cancelled" },
        ...(normalizedProductId
          ? { items: { some: { productId: normalizedProductId } } }
          : {})
      },
      select: { id: true }
    });
    verified = Boolean(matchingOrder);
  }

  const created = await prisma.review.create({
    data: {
      productId: normalizedProductId,
      userId: user?.id ?? null,
      authorName: resolvedAuthor,
      location: input.location.trim(),
      rating: input.rating,
      title: input.title.trim(),
      comment: input.comment.trim(),
      verified,
      published: true
    },
    include: { product: { select: { title: true } } }
  });

  return serializeReview(created);
}
