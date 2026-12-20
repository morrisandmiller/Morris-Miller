import type {
  ProductReviewRanking,
  Review,
  ReviewsResponse
} from "../../types";
import { apiFetch } from "../api";

export async function listReviews(options?: {
  productId?: string;
  limit?: number | "all";
  sort?: "newest" | "rating";
}): Promise<ReviewsResponse> {
  const params = new URLSearchParams();
  if (options?.productId) params.set("productId", options.productId);
  if (options?.limit) params.set("limit", String(options.limit));
  if (options?.sort) params.set("sort", options.sort);
  const qs = params.toString();
  return apiFetch<ReviewsResponse>(`/api/reviews${qs ? `?${qs}` : ""}`);
}

export const REVIEW_CHANGE_EVENT = "mc-review-change";

export function notifyReviewChange(): void {
  window.dispatchEvent(new Event(REVIEW_CHANGE_EVENT));
}

export async function listProductReviewRanking(): Promise<ProductReviewRanking[]> {
  return apiFetch<ProductReviewRanking[]>("/api/reviews/ranking");
}

export async function createReview(
  input: {
    productId?: string | null;
    authorName?: string;
    location?: string;
    rating: number;
    title?: string;
    comment: string;
  },
  isAuthenticated: boolean
): Promise<Review> {
  const created = await apiFetch<Review>("/api/reviews", {
    method: "POST",
    auth: isAuthenticated,
    body: JSON.stringify(input)
  });
  notifyReviewChange();
  return created;
}

export async function listAllReviewsAdmin(): Promise<Review[]> {
  return apiFetch<Review[]>("/api/admin/reviews", { auth: true });
}

export async function setReviewPublishedAdmin(
  id: string,
  published: boolean
): Promise<Review> {
  const updated = await apiFetch<Review>(
    `/api/admin/reviews/${encodeURIComponent(id)}/publish`,
    {
      method: "PATCH",
      auth: true,
      body: JSON.stringify({ published })
    }
  );
  notifyReviewChange();
  return updated;
}

export async function deleteReviewAdmin(id: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/api/admin/reviews/${encodeURIComponent(id)}`, {
    method: "DELETE",
    auth: true
  });
  notifyReviewChange();
}
