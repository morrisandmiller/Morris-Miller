import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  CATEGORY_LINKS,
  CATEGORY_META,
  ALL_PRODUCT_SIZES,
  type CategorySlug
} from "../data/garments";
import type { ProductReviewRanking, ProductSize } from "../types";
import { useProducts } from "../context/ProductsContext";
import { useSettings } from "../context/SettingsContext";
import { useStore } from "../context/StoreContext";
import {
  filterAndSortProducts,
  type SortOption,
  type WaistFilter
} from "../lib/format";
import { GarmentCard } from "../components/GarmentCard";
import {
  listProductReviewRanking,
  REVIEW_CHANGE_EVENT
} from "../lib/db";
import { NotFoundPage } from "./NotFoundPage";

const PAGE_SIZE = 8;

export function CategoryPage() {
  const { pathname, search } = useLocation();
  const slug = pathname.replace(/^\//, "") as CategorySlug;
  const meta = CATEGORY_META[slug];

  const { publishedProducts, loading, error, refreshProducts } = useProducts();
  const { settings } = useSettings();
  const { headerSearchQuery, setHeaderSearchQuery, openProductModal } = useStore();
  const [selectedWaist, setSelectedWaist] = useState<WaistFilter>("All");
  const [inStockOnly, setInStockOnly] = useState<boolean>(true);
  const [localSearch, setLocalSearch] = useState<string>("");
  const [sortBy, setSortBy] = useState<SortOption>("featured");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [loadingMore, setLoadingMore] = useState(false);
  const [reviewRanking, setReviewRanking] = useState<ProductReviewRanking[]>([]);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  // Reset per-page filters when navigating between category slugs
  useEffect(() => {
    setSelectedWaist("All");
    setInStockOnly(true);
    setLocalSearch("");
    setSortBy("featured");
  }, [slug]);

  useEffect(() => {
    if (meta) {
      document.title = meta.pageTitle;
    }
  }, [meta]);

  useEffect(() => {
    const productSlug = new URLSearchParams(search).get("product");
    if (!productSlug || loading || !meta) return;
    const product = publishedProducts.find(
      (item) => item.slug === productSlug && item.category === meta.category
    );
    if (product) openProductModal(product.id);
  }, [search, loading, meta, publishedProducts, openProductModal]);

  const filteredProducts = useMemo(() => {
    if (!meta) return [];
    return filterAndSortProducts({
      products: publishedProducts,
      category: meta.category,
      waist: selectedWaist,
      inStockOnly,
      lowStockThreshold: settings.lowStockThreshold,
      queries: [localSearch, headerSearchQuery],
      sortBy
    });
  }, [
    meta,
    publishedProducts,
    selectedWaist,
    inStockOnly,
    settings.lowStockThreshold,
    localSearch,
    headerSearchQuery,
    sortBy
  ]);

  const rankedProducts = useMemo(() => {
    if (sortBy !== "featured") return filteredProducts;

    const ranking = new Map(
      reviewRanking.map((item, index) => [
        item.productId,
        { ...item, index }
      ])
    );

    return [...filteredProducts].sort((a, b) => {
      const aRank = ranking.get(a.id);
      const bRank = ranking.get(b.id);
      if (aRank && bRank) {
        return (
          bRank.reviewCount - aRank.reviewCount ||
          bRank.averageRating - aRank.averageRating ||
          aRank.index - bRank.index
        );
      }
      if (aRank) return -1;
      if (bRank) return 1;
      return 0;
    });
  }, [filteredProducts, reviewRanking, sortBy]);

  const loadReviewRanking = useCallback(async () => {
    try {
      setReviewRanking(await listProductReviewRanking());
    } catch {
      setReviewRanking([]);
    }
  }, []);

  useEffect(() => {
    void loadReviewRanking();
    const interval = window.setInterval(() => {
      void loadReviewRanking();
    }, 30_000);
    window.addEventListener(REVIEW_CHANGE_EVENT, loadReviewRanking);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener(REVIEW_CHANGE_EVENT, loadReviewRanking);
    };
  }, [loadReviewRanking]);

  const visibleProducts = rankedProducts.slice(0, visibleCount);
  const hasMore = visibleCount < rankedProducts.length;

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
    setLoadingMore(false);
  }, [
    slug,
    selectedWaist,
    inStockOnly,
    localSearch,
    headerSearchQuery,
    sortBy
  ]);

  useEffect(() => {
    const target = loadMoreRef.current;
    if (!target || !hasMore || loadingMore) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setLoadingMore(true);
        }
      },
      { rootMargin: "300px 0px" }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, loadingMore]);

  useEffect(() => {
    if (!loadingMore) return;
    const timer = window.setTimeout(() => {
      setVisibleCount((current) =>
        Math.min(current + PAGE_SIZE, rankedProducts.length)
      );
      setLoadingMore(false);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [loadingMore, rankedProducts.length]);

  if (!meta) {
    return <NotFoundPage />;
  }

  const sizeLabel = selectedWaist === "All" ? "" : ` • Size ${selectedWaist}`;
  const summaryText = `Showing ${visibleProducts.length} of ${rankedProducts.length} ${
    rankedProducts.length === 1 ? "garment" : "garments"
  } in ${meta.label}${sizeLabel}${inStockOnly ? " (In Stock Only)" : " (All Stock)"}`;

  const resetCategoryFilters = () => {
    setSelectedWaist("All");
    setInStockOnly(true);
    setLocalSearch("");
    setHeaderSearchQuery("");
  };

  return (
    <section id="catalog" className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10 py-12 sm:py-16">
      {/* Slim Breadcrumb Row */}
      <nav aria-label="Breadcrumb" className="mb-3 text-[11px] uppercase tracking-[0.18em] text-inkMuted">
        <Link to="/" className="hover:text-ink transition-colors">
          Home
        </Link>{" "}
        / <span>{meta.label}</span>
      </nav>

      {/* Broadsheet Section Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-ruleLine">
        <div>
          <span className="text-[11px] uppercase tracking-[0.2em] text-rust font-semibold">
            EDITION NO. 14 &bull; {meta.eyebrow}
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal text-ink mt-1">
            {meta.title}
          </h1>
          <p className="text-xs text-inkMuted mt-1">{meta.subtitle}</p>
          <p id="results-summary" className="text-xs text-inkMuted mt-1">
            {summaryText}
          </p>
        </div>

        {/* Availability Switch: In Stock Only vs Show All */}
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded border border-ruleLine bg-newsprintWarm/80 cursor-pointer select-none">
            <input
              id="in-stock-only-toggle"
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => setInStockOnly(e.target.checked)}
              className="w-4 h-4 accent-[#B54A1C] rounded cursor-pointer"
            />
            <span className="text-xs font-medium text-ink">In Stock Only</span>
          </label>

          <button
            id="show-all-inventory-btn"
            type="button"
            onClick={() => setInStockOnly(false)}
            className="text-xs underline underline-offset-4 text-inkMuted hover:text-ink cursor-pointer"
          >
            Show All (incl. Sold Out)
          </button>
        </div>
      </div>

      {/* Category Navigation Links, Size Filter & Sort Controls */}
      <div className="py-5 border-b border-ruleLine flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div id="category-tabs" className="flex flex-wrap items-center gap-2">
          <Link
            to="/"
            className="cat-tab px-3.5 py-2 rounded border border-ruleLine text-ink text-xs hover:border-ink cursor-pointer"
          >
            All
          </Link>
          {CATEGORY_LINKS.map((cat) => {
            const isActive = cat.slug === slug;
            return (
              <Link
                key={cat.slug}
                to={cat.path}
                className={
                  isActive
                    ? "cat-tab active px-3.5 py-2 rounded bg-ink text-newsprint text-xs font-medium cursor-pointer"
                    : "cat-tab px-3.5 py-2 rounded border border-ruleLine text-ink text-xs hover:border-ink cursor-pointer"
                }
              >
                {cat.label}
              </Link>
            );
          })}
        </div>

        {/* Size Filter + Search + Sort */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <label htmlFor="waist-filter" className="text-xs text-inkMuted">
              Size:
            </label>
            <select
              id="waist-filter"
              value={selectedWaist}
              onChange={(e) => setSelectedWaist(e.target.value as WaistFilter)}
              className="px-2.5 py-2 rounded bg-newsprint border border-ruleLine text-xs text-ink focus:outline-none focus:border-ink cursor-pointer"
            >
              <option value="All">All Sizes</option>
              {ALL_PRODUCT_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
              {(["S", "M", "L", "XL"] as ProductSize[]).map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </div>

          <input
            id="catalog-search-input"
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Filter color or fabric..."
            aria-label="Filter garments"
            className="w-44 sm:w-52 px-3 py-2 rounded bg-newsprint border border-ruleLine text-xs text-ink placeholder:text-inkMuted focus:outline-none focus:border-ink"
          />

          <select
            id="sort-select"
            aria-label="Sort garments"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="px-3 py-2 rounded bg-newsprint border border-ruleLine text-xs text-ink focus:outline-none focus:border-ink cursor-pointer"
          >
            <option value="featured">Sort: Featured</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      {loading && publishedProducts.length === 0 ? (
        <div className="mt-8 py-14 text-center text-xs text-inkMuted">
          Loading collection…
        </div>
      ) : error && publishedProducts.length === 0 ? (
        <div className="mt-8 py-14 px-6 text-center border border-ruleLine rounded bg-newsprintWarm/50 space-y-3">
          <p className="font-serif text-2xl text-ink">Unable to load collection</p>
          <p className="text-xs text-inkMuted">{error}</p>
          <button
            type="button"
            onClick={() => void refreshProducts()}
            className="px-4 py-2 rounded bg-rust text-newsprint text-xs font-medium cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          {/* Garment Grid */}
          <div
            id="products-grid"
            className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-9"
          >
            {visibleProducts.map((item) => (
              <GarmentCard key={item.id} item={item} />
            ))}
          </div>

          {hasMore && (
            <div
              ref={loadMoreRef}
              className="mt-10 flex min-h-16 items-center justify-center"
              aria-live="polite"
            >
              {loadingMore && (
                <div className="flex items-center gap-3 text-xs text-inkMuted">
                  <span
                    aria-hidden="true"
                    className="h-5 w-5 animate-spin rounded-full border-2 border-ruleLine border-t-rust"
                  />
                  Loading more garments…
                </div>
              )}
            </div>
          )}

          {/* Empty Filter State */}
          <div
            id="empty-state"
            className={`${
              filteredProducts.length === 0 ? "" : "hidden "
            }mt-8 py-14 px-6 text-center border border-ruleLine rounded bg-newsprintWarm/50 space-y-3`}
          >
            <p className="font-serif text-2xl text-ink">No garments match your current filter</p>
            <p className="text-xs text-inkMuted">
              Reset your waist size or search query to view all ready-to-dispatch pieces.
            </p>
            <button
              id="reset-filters-btn"
              type="button"
              onClick={resetCategoryFilters}
              className="px-4 py-2 rounded bg-rust text-newsprint text-xs font-medium cursor-pointer"
            >
              Reset All Filters
            </button>
          </div>
        </>
      )}
    </section>
  );
}
