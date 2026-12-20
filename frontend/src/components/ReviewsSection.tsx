import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import { useLiveStats } from "../context/LiveStatsContext";
import { useProducts } from "../context/ProductsContext";
import { createReview, listReviews } from "../lib/db";
import { formatDateIN } from "../lib/format";
import type { Review } from "../types";
import { StarRating } from "./ui/StarRating";

export function ReviewsSection() {
  const { user } = useAuth();
  const { products } = useProducts();
  const { refreshLiveStats } = useLiveStats();

  const [reviews, setReviews] = useState<Review[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const [productId, setProductId] = useState("");
  const [authorName, setAuthorName] = useState(user?.name || "");
  const [location, setLocation] = useState("");
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (user?.name && !authorName) {
      setAuthorName(user.name);
    }
  }, [user?.name, authorName]);

  const loadReviews = useCallback(async () => {
    try {
      const data = await listReviews({ limit: 3, sort: "rating" });
      setReviews(data.reviews);
    } catch {
      // keep existing state on transient error
    } finally {
      setLoadingReviews(false);
    }
  }, []);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const resolvedName = authorName.trim() || user?.name?.trim() || "";
    if (resolvedName.length < 2) {
      setFormError("Please enter your name (at least 2 characters).");
      return;
    }
    if (comment.trim().length < 5) {
      setFormError("Please share at least 5 characters in your review.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createReview(
        {
          productId: productId || null,
          authorName: resolvedName,
          location: location.trim(),
          rating,
          title: title.trim(),
          comment: comment.trim()
        },
        Boolean(user)
      );
      setReviews((prev) =>
        [created, ...prev]
          .sort(
            (a, b) =>
              b.rating - a.rating ||
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          )
          .slice(0, 3)
      );
      setTitle("");
      setComment("");
      setProductId("");
      setFormSuccess("Thank you — your review is now live.");
      setShowForm(false);
      await refreshLiveStats();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Could not submit your review."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const publishedProducts = products.filter((p) => p.published);

  return (
    <section id="reviews" className="border-t border-ruleLine bg-newsprintWarm/45">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10 py-14 sm:py-16 space-y-8">
        {/* Header & CTA */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="font-serif text-3xl sm:text-4xl text-ink mt-2">
              Customer Reviews
            </h2>
            <p className="text-xs sm:text-sm text-inkMuted mt-1">
              Verified customer feedback from our store.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowForm((prev) => !prev);
              setFormError(null);
              setFormSuccess(null);
            }}
            className="self-start md:self-auto px-5 py-2.5 rounded bg-ink text-newsprint hover:bg-rust text-xs uppercase tracking-[0.14em] font-medium transition-colors cursor-pointer"
          >
            {showForm ? "Close Review Form" : "Write a Review"}
          </button>
        </div>

        {formSuccess && (
          <div className="rounded border border-[#B7CEB2] bg-[#E6EFE4] px-4 py-3 text-xs text-[#1E4620]">
            {formSuccess}
          </div>
        )}

        {/* Review Submission Form */}
        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="bg-newsprint border border-ruleLine rounded p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-serif text-xl text-ink">Share Your Review</h3>
                <p className="text-xs text-inkMuted">
                  {user
                    ? `Posting as ${user.name}${user.email ? ` (${user.email})` : ""}`
                    : "Post a review as a visitor, or sign in to receive a Verified Buyer badge on ordered items."}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-inkMuted">Your rating:</span>
                <StarRating value={rating} onChange={setRating} size="md" />
              </div>
            </div>

            {formError && (
              <div className="rounded border border-[#DFC09C] bg-[#F7EAD9] px-3 py-2 text-xs text-[#8A3912]">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block text-xs text-ink">
                <span className="font-medium block mb-1">Your Name *</span>
                <input
                  required
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder="Rohan Kulkarni"
                  className="w-full px-3 py-2 rounded border border-ruleLine bg-newsprintWarm/40 text-xs focus:outline-none focus:border-ink"
                />
              </label>

              <label className="block text-xs text-ink">
                <span className="font-medium block mb-1">City (optional)</span>
                <input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Mumbai"
                  className="w-full px-3 py-2 rounded border border-ruleLine bg-newsprintWarm/40 text-xs focus:outline-none focus:border-ink"
                />
              </label>

              <label className="block text-xs text-ink">
                <span className="font-medium block mb-1">Garment (optional)</span>
                <select
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-ruleLine bg-newsprintWarm/40 text-xs focus:outline-none focus:border-ink"
                >
                  <option value="">Overall Store Experience</option>
                  {publishedProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block text-xs text-ink">
              <span className="font-medium block mb-1">Headline (optional)</span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Great fit and pocket layout"
                maxLength={100}
                className="w-full px-3 py-2 rounded border border-ruleLine bg-newsprintWarm/40 text-xs focus:outline-none focus:border-ink"
              />
            </label>

            <label className="block text-xs text-ink">
              <span className="font-medium block mb-1">Your Review *</span>
              <textarea
                required
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share how the fabric, fit, or delivery held up..."
                maxLength={1000}
                className="w-full px-3 py-2 rounded border border-ruleLine bg-newsprintWarm/40 text-xs focus:outline-none focus:border-ink"
              />
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 rounded border border-ruleLine text-xs text-ink hover:bg-newsprintWarm cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded bg-rust hover:bg-rustHover text-newsprint text-xs uppercase tracking-[0.12em] font-medium cursor-pointer disabled:opacity-50"
              >
                {submitting ? "Publishing…" : "Publish Review"}
              </button>
            </div>
          </form>
        )}

        {/* Live Reviews List */}
        {loadingReviews ? (
          <div className="py-10 text-center text-xs text-inkMuted">
            Loading live reviews…
          </div>
        ) : reviews.length === 0 ? (
          <div className="bg-newsprint border border-ruleLine rounded p-8 text-center space-y-2">
            <p className="font-serif text-xl text-ink">No customer reviews yet</p>
            <p className="text-xs text-inkMuted">
              Be the first member or visitor to share a review above.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {reviews.map((rev) => (
              <article
                key={rev.id}
                className="bg-newsprint border border-ruleLine rounded p-5 flex flex-col justify-between space-y-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <StarRating value={rev.rating} />
                    {rev.verified && (
                      <span className="px-2 py-0.5 rounded bg-[#E6EFE4] text-[#1E4620] border border-[#B7CEB2] text-[10px] font-semibold uppercase tracking-wider">
                        Verified Buyer
                      </span>
                    )}
                  </div>
                  {rev.title && (
                    <h3 className="font-serif text-lg text-ink leading-snug">
                      {rev.title}
                    </h3>
                  )}
                  <p className="text-xs sm:text-sm text-inkMuted leading-relaxed">
                    “{rev.comment}”
                  </p>
                </div>

                <div className="pt-3 border-t border-ruleLine/70 flex items-center justify-between gap-2 text-[11px] text-inkMuted">
                  <div>
                    <span className="font-medium text-ink">{rev.authorName}</span>
                    {rev.location ? ` • ${rev.location}` : ""}
                    {rev.productTitle && (
                      <span className="block text-[10px] text-rust mt-0.5">
                        {rev.productTitle}
                      </span>
                    )}
                  </div>
                  <span className="shrink-0">{formatDateIN(rev.createdAt)}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
