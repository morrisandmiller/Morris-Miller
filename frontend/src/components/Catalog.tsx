import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ALL_PRODUCT_SIZES, CATEGORY_LINKS } from "../data/garments";
import type { ProductReviewRanking, ProductSize } from "../types";
import { useProducts } from "../context/ProductsContext";
import { useSettings } from "../context/SettingsContext";
import { useStore } from "../context/StoreContext";
import {
  filterAndSortProducts,
  type SortOption,
  type WaistFilter
} from "../lib/format";
import {
  listProductReviewRanking,
  REVIEW_CHANGE_EVENT
} from "../lib/db";
import { GarmentCard } from "./GarmentCard";

const HOME_FEATURED_LIMIT = 16;

export function Catalog() {
  const { publishedProducts, loading, error, refreshProducts } = useProducts();
  const { settings } = useSettings();
  const { headerSearchQuery, setHeaderSearchQuery } = useStore();
  const [selectedWaist, setSelectedWaist] = useState<WaistFilter>("All");
  const [inStockOnly, setInStockOnly] = useState<boolean>(true);
  const [localSearch, setLocalSearch] = useState<string>("");
  const [sortBy, setSortBy] = useState<SortOption>("featured");
  const [reviewRanking, setReviewRanking] = useState<ProductReviewRanking[]>([]);

  const filteredProducts = useMemo(
    () =>
      filterAndSortProducts({
        products: publishedProducts,
        category: "All",
        waist: selectedWaist,
        inStockOnly,
        lowStockThreshold: settings.lowStockThreshold,
        queries: [localSearch, headerSearchQuery],
        sortBy
      }),
    [
      publishedProducts,
      selectedWaist,
      inStockOnly,
      settings.lowStockThreshold,
      localSearch,
      headerSearchQuery,
      sortBy
    ]
  );

  const displayedProducts = useMemo(
    () => {
      const ranking = new Map(
        reviewRanking.map((item, index) => [
          item.productId,
          { ...item, index }
        ])
      );
      return [...filteredProducts]
        .sort((a, b) => {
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
        })
        .slice(0, HOME_FEATURED_LIMIT);
    },
    [filteredProducts, reviewRanking]
  );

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

  const waistLabel = selectedWaist === "All" ? "" : ` • Waist ${selectedWaist}"`;
  const summaryText = `Showing ${displayedProducts.length} ${
    displayedProducts.length === 1 ? "garment" : "garments"
  } in all categories${waistLabel}${inStockOnly ? " (In Stock Only)" : " (All Stock)"}`;

  const resetAllFilters = () => {
    setSelectedWaist("All");
    setInStockOnly(true);
    setLocalSearch("");
    setHeaderSearchQuery("");
  };

  return (
    <section id="catalog" className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10 py-12 sm:py-16">
      {/* Broadsheet Section Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-ruleLine">
        <div>
          <h2 className="font-serif text-3xl sm:text-4xl font-normal text-ink mt-1">
            Available Cargos &amp; Utility Trousers
          </h2>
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

      {/* Filter Tabs, Waist Filter & Sort Controls */}
      <div className="py-5 border-b border-ruleLine flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Category Filter Tabs ("All Available" stays on /, others navigate to category pages) */}
        <div id="category-tabs" className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-category="All"
            className="cat-tab active px-3.5 py-2 rounded bg-ink text-newsprint text-xs font-medium cursor-pointer"
          >
            All Available
          </button>
          {CATEGORY_LINKS.map((cat) => (
            <Link
              key={cat.slug}
              to={cat.path}
              data-category={cat.category}
              className="cat-tab px-3.5 py-2 rounded border border-ruleLine text-ink text-xs hover:border-ink cursor-pointer"
            >
              {cat.label}
            </Link>
          ))}
        </div>

        {/* Waist Size Filter + Search + Sort */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <label htmlFor="waist-filter" className="text-xs text-inkMuted">
              Waist:
            </label>
            <select
              id="waist-filter"
              value={selectedWaist}
              onChange={(e) => setSelectedWaist(e.target.value as WaistFilter)}
              className="px-2.5 py-2 rounded bg-newsprint border border-ruleLine text-xs text-ink focus:outline-none focus:border-ink cursor-pointer"
            >
              <option value="All">All Sizes</option>
              {ALL_PRODUCT_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}"
                </option>
              ))}
              {(["S", "M", "L", "XL"] as ProductSize[]).map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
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
          Loading ready-to-ship garments…
        </div>
      ) : error && publishedProducts.length === 0 ? (
        <div className="mt-8 py-14 px-6 text-center border border-ruleLine rounded bg-newsprintWarm/50 space-y-3">
          <p className="font-serif text-2xl text-ink">Unable to load catalog</p>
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
            {displayedProducts.map((item) => (
              <GarmentCard key={item.id} item={item} />
            ))}
          </div>

          {filteredProducts.length > HOME_FEATURED_LIMIT && (
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3 text-xs">
              <span className="text-inkMuted">
                Showing top {HOME_FEATURED_LIMIT} of {filteredProducts.length} pieces. Browse full collections:
              </span>
              {CATEGORY_LINKS.map((cat) => (
                <Link
                  key={cat.slug}
                  to={cat.path}
                  className="px-3.5 py-1.5 rounded border border-ruleLine hover:border-ink text-ink font-medium"
                >
                  {cat.label} &rarr;
                </Link>
              ))}
            </div>
          )}

          {/* Empty Filter State */}
          <div
            id="empty-state"
            className={`${
              displayedProducts.length === 0 ? "" : "hidden "
            }mt-8 py-14 px-6 text-center border border-ruleLine rounded bg-newsprintWarm/50 space-y-3`}
          >
            <p className="font-serif text-2xl text-ink">No garments match your current filter</p>
            <p className="text-xs text-inkMuted">
              Reset your waist size or search query to view all ready-to-dispatch pieces.
            </p>
            <button
              id="reset-filters-btn"
              type="button"
              onClick={resetAllFilters}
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
