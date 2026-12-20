import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import { useLiveStats } from "../context/LiveStatsContext";
import { useSettings } from "../context/SettingsContext";
import { useStore } from "../context/StoreContext";
import {
  createReview,
  getProductSizesAvailability,
  getProductStatus,
  getProductStockLabel,
  listReviews
} from "../lib/db";
import {
  formatDateIN,
  formatINR,
  getCategoryLabel,
  getStockBadgeStyle
} from "../lib/format";
import type { Review } from "../types";
import { StarRating } from "./ui/StarRating";

const MODAL_FALLBACK_IMAGE =
  "https://placehold.co/800x1066/EAE3D2/1C1A17?text=MARTIN+CORTIS";

export function ProductModal() {
  const [selectedImage, setSelectedImage] = useState("");
  const { user } = useAuth();
  const { refreshLiveStats } = useLiveStats();
  const { settings } = useSettings();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewSummary, setReviewSummary] = useState({ totalReviews: 0, averageRating: 0 });
  const [reviewRatingFilter, setReviewRatingFilter] = useState<number | "all">("all");
  const [reviewFormOpen, setReviewFormOpen] = useState(false);
  const [revName, setRevName] = useState(user?.name || "");
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState("");
  const [revError, setRevError] = useState<string | null>(null);
  const [revSaving, setRevSaving] = useState(false);
  const {
    activeModalItem,
    isProductModalOpen,
    modalChosenSize,
    setModalChosenSize,
    modalQty,
    decModalQty,
    incModalQty,
    closeProductModal,
    addToBag
  } = useStore();

  const status = activeModalItem
    ? getProductStatus(activeModalItem, settings.lowStockThreshold)
    : "in_stock";
  const stockLabel = activeModalItem
    ? getProductStockLabel(activeModalItem, settings.lowStockThreshold)
    : "In Stock";
  const sizesAvail = activeModalItem
    ? getProductSizesAvailability(activeModalItem)
    : null;
  const soldOut = status === "sold_out";
  const images = activeModalItem
    ? [activeModalItem.image, ...(activeModalItem.gallery || [])].filter(Boolean)
    : [];
  const filteredReviews =
    reviewRatingFilter === "all"
      ? reviews
      : reviews.filter((review) => review.rating === reviewRatingFilter);
  useEffect(() => {
    setSelectedImage(activeModalItem?.image || "");
    setReviewFormOpen(false);
    setReviewRatingFilter("all");
    setRevError(null);
    if (!activeModalItem?.id || !isProductModalOpen) return;

    let active = true;
    listReviews({ productId: activeModalItem.id, limit: "all" })
      .then((res) => {
        if (!active) return;
        setReviews(res.reviews);
        setReviewSummary(res.summary);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [activeModalItem?.id, activeModalItem?.image, isProductModalOpen]);

  useEffect(() => {
    if (user?.name && !revName) {
      setRevName(user.name);
    }
  }, [user?.name, revName]);

  const handleModalReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeModalItem) return;
    setRevError(null);
    const author = revName.trim() || user?.name?.trim() || "";
    if (author.length < 2) {
      setRevError("Enter your name (min 2 chars).");
      return;
    }
    if (revComment.trim().length < 5) {
      setRevError("Write at least 5 characters.");
      return;
    }

    setRevSaving(true);
    try {
      const created = await createReview(
        {
          productId: activeModalItem.id,
          authorName: author,
          rating: revRating,
          comment: revComment.trim()
        },
        Boolean(user)
      );
      setReviews((prev) => [created, ...prev]);
      setReviewSummary((prev) => {
        const nextTotal = prev.totalReviews + 1;
        const nextAvg =
          Math.round(((prev.averageRating * prev.totalReviews + created.rating) / nextTotal) * 10) /
          10;
        return { totalReviews: nextTotal, averageRating: nextAvg };
      });
      setRevComment("");
      setReviewFormOpen(false);
      await refreshLiveStats();
    } catch (err) {
      setRevError(err instanceof Error ? err.message : "Could not save review.");
    } finally {
      setRevSaving(false);
    }
  };

  return (
    <div
      id="product-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          closeProductModal();
        }
      }}
      className={`overlay-backdrop${
        isProductModalOpen ? " is-open" : ""
      } fixed inset-0 z-50 bg-ink/55 flex items-center justify-center p-4 sm:p-6`}
    >
      <div className="relative w-full max-w-3xl bg-newsprint rounded border border-ruleLine shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto">
        <button
          id="close-product-modal"
          type="button"
          aria-label="Close garment details"
          onClick={closeProductModal}
          className="absolute top-3.5 right-3.5 z-10 w-9 h-9 rounded bg-newsprint border border-ruleLine text-ink flex items-center justify-center text-lg hover:bg-ink hover:text-newsprint transition-colors cursor-pointer"
        >
          &times;
        </button>

        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* Left Photo */}
          <div className="md:col-span-6 bg-newsprintWarm aspect-[3/4] md:aspect-auto border-b md:border-b-0 md:border-r border-ruleLine">
            <img
              id="modal-img"
              src={selectedImage || activeModalItem?.image}
              alt={activeModalItem?.title || ""}
              onError={(e) => {
                if (e.currentTarget.src !== MODAL_FALLBACK_IMAGE) {
                  e.currentTarget.src = MODAL_FALLBACK_IMAGE;
                }
              }}
              className="w-full h-full object-cover"
            />
            {images.length > 1 && <div className="flex gap-2 overflow-x-auto border-t border-ruleLine bg-newsprint p-2">{images.map((image, index) => <button key={`${image}-${index}`} type="button" onClick={() => setSelectedImage(image)} className={`h-16 w-12 shrink-0 overflow-hidden rounded border ${selectedImage === image ? "border-ink" : "border-ruleLine"}`} aria-label={`View product image ${index + 1}`}><img src={image} alt="" className="h-full w-full object-cover" /></button>)}</div>}
          </div>

          {/* Right Details */}
          <div className="md:col-span-6 p-6 sm:p-7 flex flex-col justify-between space-y-5">
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2 pr-8">
                <span id="modal-category" className="text-[11px] uppercase tracking-wider text-inkMuted">
                  {activeModalItem
                    ? `${getCategoryLabel(activeModalItem.category)} • ${activeModalItem.color}`
                    : "Mens"}
                </span>
                <span
                  id="modal-stock-badge"
                  className={
                    activeModalItem
                      ? `px-2.5 py-0.5 rounded text-[10px] font-semibold ${getStockBadgeStyle(
                          status
                        )}`
                      : "px-2.5 py-0.5 rounded text-[11px] font-medium"
                  }
                >
                  {stockLabel}
                </span>
              </div>

              <div>
                <h3 id="modal-title" className="font-serif text-2xl sm:text-3xl text-ink leading-tight">
                  {activeModalItem ? activeModalItem.title : "Garment Name"}
                </h3>
                <p id="modal-price" className="text-lg font-semibold text-ink mt-1">
                  <span>{activeModalItem ? formatINR(activeModalItem.price) : "₹2,899"}</span>
                  {activeModalItem?.compareAtPrice &&
                    activeModalItem.compareAtPrice > activeModalItem.price && (
                      <span className="ml-2 text-sm font-normal text-inkMuted line-through">
                        {formatINR(activeModalItem.compareAtPrice)}
                      </span>
                    )}
                  {activeModalItem?.shippingCost !== undefined && (
                    <span className="ml-2 text-xs font-normal text-inkMuted">
                      {activeModalItem.shippingCost === 0
                        ? "• Free shipping"
                        : `• +${formatINR(activeModalItem.shippingCost)} shipping`}
                    </span>
                  )}
                </p>
              </div>

              <div
                id="modal-specs"
                className="text-xs text-ink bg-newsprintWarm px-3 py-2 rounded border border-ruleLine font-medium"
              >
                {activeModalItem ? activeModalItem.specs : "8-Pocket Stretch Ripstop • 280 GSM"}
              </div>

              <p id="modal-desc" className="text-xs sm:text-sm text-inkMuted leading-relaxed">
                {activeModalItem ? activeModalItem.description : "Garment description."}
              </p>

              {/* Waist Size Selector */}
              <div className="pt-1">
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-medium text-ink">Select Size</span>
                  <span className="text-inkMuted">{activeModalItem?.category === "accessories" ? "Choose your fit" : "Waist in inches"}</span>
                </div>
                <div id="modal-size-grid" className="grid grid-cols-5 gap-2">
                  {activeModalItem &&
                    sizesAvail &&
                    activeModalItem.sizes.map((sz) => {
                      const avail = sizesAvail[sz];
                      const isSel = modalChosenSize === sz && avail;
                      if (!avail) {
                        return (
                          <button
                            key={sz}
                            type="button"
                            disabled
                            className="py-2 rounded border border-ruleLine text-xs text-inkMuted/45 line-through cursor-not-allowed"
                          >
                            {sz}
                          </button>
                        );
                      }
                      return (
                        <button
                          key={sz}
                          type="button"
                          data-modal-sz={sz}
                          onClick={() => setModalChosenSize(sz)}
                          className={`py-2 rounded border text-xs font-medium transition-colors cursor-pointer ${
                            isSel
                              ? "bg-ink text-newsprint border-ink"
                              : "bg-newsprint border-ruleLine text-ink hover:border-ink"
                          }`}
                        >
                          {sz}
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* Quantity */}
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-medium text-ink">Quantity</span>
                <div className="inline-flex items-center border border-ruleLine rounded bg-newsprint">
                  <button
                    id="modal-qty-dec"
                    type="button"
                    onClick={decModalQty}
                    className="px-3 py-1.5 text-sm hover:bg-newsprintWarm cursor-pointer"
                  >
                    &minus;
                  </button>
                  <span id="modal-qty-val" className="px-3 py-1.5 text-xs font-mono">
                    {modalQty}
                  </span>
                  <button
                    id="modal-qty-inc"
                    type="button"
                    onClick={incModalQty}
                    className="px-3 py-1.5 text-sm hover:bg-newsprintWarm cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            <button
              id="modal-add-btn"
              type="button"
              disabled={Boolean(soldOut)}
              onClick={() => {
                if (!activeModalItem || soldOut) return;
                addToBag(activeModalItem, modalChosenSize, modalQty);
                closeProductModal();
              }}
              className="w-full py-3.5 px-5 rounded bg-rust hover:bg-rustHover text-newsprint text-xs uppercase tracking-[0.15em] font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {soldOut ? "Currently Sold Out" : "Add to Bag"}
            </button>
          </div>
        </div>

        {/* Product Live Reviews */}
        <div className="border-t border-ruleLine bg-newsprintWarm/40 px-6 py-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink">
                Reviews
              </span>
              {reviewSummary.totalReviews > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-inkMuted">
                  <StarRating value={reviewSummary.averageRating} />
                  <span>
                    {reviewSummary.averageRating.toFixed(1)} ({reviewSummary.totalReviews})
                  </span>
                </span>
              ) : (
                <span className="text-xs text-inkMuted">No reviews yet</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setReviewFormOpen((v) => !v)}
              className="text-xs font-medium text-rust underline cursor-pointer"
            >
              {reviewFormOpen ? "Cancel" : "Write a review"}
            </button>
          </div>

          {reviewFormOpen && (
            <form onSubmit={handleModalReviewSubmit} className="bg-newsprint border border-ruleLine rounded p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <input
                  value={revName}
                  onChange={(e) => setRevName(e.target.value)}
                  placeholder="Your name"
                  className="flex-1 px-2.5 py-1.5 rounded border border-ruleLine text-xs bg-newsprintWarm/30 focus:outline-none focus:border-ink"
                />
                <StarRating value={revRating} onChange={setRevRating} />
              </div>
              <textarea
                rows={2}
                value={revComment}
                onChange={(e) => setRevComment(e.target.value)}
                placeholder="Share fit, fabric, and sizing feedback..."
                className="w-full px-2.5 py-1.5 rounded border border-ruleLine text-xs bg-newsprintWarm/30 focus:outline-none focus:border-ink"
              />
              {revError && <p className="text-[11px] text-[#8A3912]">{revError}</p>}
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={revSaving}
                  className="px-3.5 py-1.5 rounded bg-ink text-newsprint text-[11px] uppercase tracking-wider font-medium cursor-pointer disabled:opacity-50"
                >
                  {revSaving ? "Posting…" : "Post Review"}
                </button>
              </div>
            </form>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-inkMuted">Filter by rating:</span>
            {(["all", 5, 4, 3, 2, 1] as const).map((rating) => (
              <button
                key={rating}
                type="button"
                aria-pressed={reviewRatingFilter === rating}
                onClick={() => setReviewRatingFilter(rating)}
                className={`px-2.5 py-1 rounded border text-[11px] transition-colors cursor-pointer ${
                  reviewRatingFilter === rating
                    ? "border-ink bg-ink text-newsprint"
                    : "border-ruleLine text-ink hover:border-ink"
                }`}
              >
                {rating === "all" ? "All" : `${rating} star${rating === 1 ? "" : "s"}`}
              </button>
            ))}
          </div>

          {filteredReviews.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {filteredReviews.map((rev) => (
                <div
                  key={rev.id}
                  className="bg-newsprint border border-ruleLine rounded p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <StarRating value={rev.rating} />
                    {rev.verified && (
                      <span className="text-[10px] font-semibold text-[#1E4620]">
                        Verified Buyer
                      </span>
                    )}
                  </div>
                  <p className="text-ink leading-snug">“{rev.comment}”</p>
                  <p className="text-[10px] text-inkMuted">
                    {rev.authorName} · {formatDateIN(rev.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-4 text-center text-xs text-inkMuted">
              {reviews.length === 0
                ? "No reviews for this product yet."
                : `No ${reviewRatingFilter}-star reviews found.`}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
