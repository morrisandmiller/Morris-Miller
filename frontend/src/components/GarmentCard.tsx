import { useEffect, useRef, useState } from "react";
import { useSettings } from "../context/SettingsContext";
import { useStore } from "../context/StoreContext";
import {
  getProductSizesAvailability,
  getProductStatus,
  getProductStockLabel
} from "../lib/db";
import { formatINR, getDefaultSize, getStockBadgeStyle } from "../lib/format";
import { shareProduct } from "../lib/shareProduct";
import { MobileAddedToBagSheet } from "./MobileAddedToBagSheet";
import type { Product } from "../types";

const CARD_FALLBACK_IMAGE =
  "https://placehold.co/600x800/EAE3D2/1C1A17?text=MARTIN+CORTIS";

interface GarmentCardProps {
  item: Product;
  previewOnly?: boolean;
}

export function GarmentCard({ item, previewOnly = false }: GarmentCardProps) {
  const { cardChosenSize, setCardSize, addToBag, openProductModal, openBagDrawer, totalUnits, isFavorite, toggleFavorite } = useStore();
  const { settings } = useSettings();
  const [shareCopied, setShareCopied] = useState(false);
  const [mobileAddedOpen, setMobileAddedOpen] = useState(false);
  const [mobileAddFeedback, setMobileAddFeedback] = useState(false);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const feedbackTimer = useRef<number | null>(null);

  const status = getProductStatus(item, settings.lowStockThreshold);
  const stockLabel = getProductStockLabel(item, settings.lowStockThreshold);
  const sizesAvail = getProductSizesAvailability(item);

  const isSoldOut = status === "sold_out";
  const activeSz =
    cardChosenSize[item.id] && sizesAvail[cardChosenSize[item.id]]
      ? cardChosenSize[item.id]
      : getDefaultSize(item);

  useEffect(() => () => {
    if (feedbackTimer.current !== null) window.clearTimeout(feedbackTimer.current);
  }, []);

  const addFromMobile = () => {
    addToBag(item, activeSz, 1, { openDrawer: false });
    setMobileAddedOpen(true);
    setMobileAddFeedback(true);
    if (feedbackTimer.current !== null) window.clearTimeout(feedbackTimer.current);
    feedbackTimer.current = window.setTimeout(() => {
      setMobileAddFeedback(false);
      feedbackTimer.current = null;
    }, 1800);
  };

  const dismissMobileAdded = () => setMobileAddedOpen(false);

  const openBagFromMobileSheet = () => {
    setMobileAddedOpen(false);
    openBagDrawer();
  };

  return (
    <>
    <article
      className="garment-card relative flex flex-col justify-between bg-newsprint border border-ruleLine rounded overflow-hidden"
    >
      <div>
        {/* 3:4 Editorial Photo */}
        <div
          data-open-item={item.id}
          onClick={() => {
            if (!previewOnly) openProductModal(item.id);
          }}
          className="relative aspect-[3/4] bg-newsprintWarm overflow-hidden cursor-pointer border-b border-ruleLine"
        >
          <img
            src={item.image || CARD_FALLBACK_IMAGE}
            alt={item.title}
            loading="lazy"
            onError={(e) => {
              if (e.currentTarget.src !== CARD_FALLBACK_IMAGE) {
                e.currentTarget.src = CARD_FALLBACK_IMAGE;
              }
            }}
            className={`garment-img w-full h-full object-cover sepia-[.08] ${
              isSoldOut ? "opacity-60 grayscale-[35%]" : ""
            }`}
          />
          <span
            className={`absolute top-3 left-3 px-2.5 py-1 rounded text-[10px] tracking-wider font-semibold ${getStockBadgeStyle(
              status
            )}`}
          >
            {stockLabel}
          </span>
          {!previewOnly && (
            <div className="absolute top-3 right-3 flex gap-2">
              <button
                type="button"
                aria-label={shareCopied ? "Product link copied" : `Share ${item.title}`}
                title={shareCopied ? "Link copied" : "Share product"}
                onClick={(event) => {
                  event.stopPropagation();
                  void shareProduct(item).then((result) => {
                    if (result !== "copied") return;
                    setShareCopied(true);
                    window.setTimeout(() => setShareCopied(false), 1800);
                  });
                }}
                className="w-9 h-9 rounded-full bg-newsprint/95 border border-ruleLine text-ink shadow flex items-center justify-center hover:bg-newsprintDeep hover:text-rust focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rust"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="w-4 h-4">
                  <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
                  <path strokeLinecap="round" d="m8.7 10.5 6.6-4m-6.6 7 6.6 4" />
                </svg>
              </button>
              <button
                type="button"
                aria-label={isFavorite(item.id) ? `Remove ${item.title} from favorites` : `Add ${item.title} to favorites`}
                aria-pressed={isFavorite(item.id)}
                onClick={(event) => {
                  event.stopPropagation();
                  toggleFavorite(item.id);
                }}
                className={`w-9 h-9 rounded-full bg-newsprint/95 border border-ruleLine shadow flex items-center justify-center hover:bg-newsprintDeep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rust ${isFavorite(item.id) ? "text-rust" : "text-ink hover:text-rust"}`}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" fill={isFavorite(item.id) ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.7" className="w-4 h-4">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M20.8 8.6c0 5.2-8.8 11-8.8 11s-8.8-5.8-8.8-11A4.6 4.6 0 0112 6a4.6 4.6 0 018.8 2.6z" />
                </svg>
              </button>
            </div>
          )}
        </div>

        {/* Title, Price & Fabric Specs */}
        <div className="p-4 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <h3
              data-open-item={item.id}
              onClick={() => {
                if (!previewOnly) openProductModal(item.id);
              }}
              className="font-serif text-xl leading-snug text-ink hover:text-rust transition-colors cursor-pointer"
            >
              {item.title}
            </h3>
            <span className="flex items-baseline gap-2 text-sm font-semibold text-ink shrink-0">
              <span>{formatINR(item.price)}</span>
              {item.compareAtPrice && item.compareAtPrice > item.price && (
                <span className="text-[11px] font-normal text-inkMuted line-through">
                  {formatINR(item.compareAtPrice)}
                </span>
              )}
            </span>
          </div>
          <p className="text-[11px] text-inkMuted">
            {item.specs}
            {item.shippingCost !== undefined && (
              <span className="text-rust font-medium">
                {item.specs ? " • " : ""}
                {item.shippingCost === 0
                  ? "Free shipping"
                  : `+${formatINR(item.shippingCost)} shipping`}
              </span>
            )}
          </p>
        </div>
      </div>

      {/* Waist Size Selector & Instant Add Button */}
      <div className="px-4 pb-4 pt-2.5 border-t border-ruleLine/70 flex flex-wrap items-center justify-between gap-2">
      <div className="flex max-w-full items-center gap-1 overflow-x-auto" aria-label="Select product size">
        {item.sizes.map((sz) => {
            const avail = sizesAvail[sz];
            const isSelected = activeSz === sz && avail;
            if (!avail) {
              return (
                <span
                  key={sz}
                  className="px-2 py-1 rounded text-[11px] border border-ruleLine/70 text-inkMuted/45 line-through select-none"
                >
                  {sz}
                </span>
              );
            }
            return (
              <button
                key={sz}
                type="button"
                data-card-size={`${item.id}:${sz}`}
                onClick={() => {
                  if (!previewOnly) setCardSize(item.id, sz);
                }}
                className={`px-2 py-1 rounded text-[11px] border transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-ink text-newsprint border-ink font-medium"
                    : "bg-newsprint border-ruleLine text-ink hover:border-ink"
                }`}
              >
                {sz}
              </button>
            );
          })}
        </div>

        {isSoldOut ? (
          <button
            type="button"
            disabled
            className="px-2.5 py-1.5 rounded bg-newsprintDeep text-inkMuted text-[11px] font-medium cursor-not-allowed"
          >
            Sold Out
          </button>
        ) : (
          <button
            type="button"
            data-quick-add={item.id}
            onClick={() => {
              if (previewOnly) return;
              if (window.matchMedia("(max-width: 767px)").matches) {
                addFromMobile();
                return;
              }
              addToBag(item, activeSz, 1);
            }}
            ref={addButtonRef}
            className="px-3 py-1.5 rounded bg-rust hover:bg-rustHover text-newsprint text-[11px] font-medium transition-colors cursor-pointer shrink-0"
          >
            {mobileAddFeedback ? "✓ Added" : "+ Add"}
          </button>
        )}
      </div>
    </article>
    <MobileAddedToBagSheet
      open={mobileAddedOpen}
      title={item.title}
      image={item.image || CARD_FALLBACK_IMAGE}
      size={activeSz}
      price={item.price}
      cartCount={totalUnits}
      onDismiss={dismissMobileAdded}
      onCheckout={openBagFromMobileSheet}
      returnFocusRef={addButtonRef}
    />
    </>
  );
}
