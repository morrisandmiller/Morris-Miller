import { useSettings } from "../context/SettingsContext";
import { useStore } from "../context/StoreContext";
import {
  getProductSizesAvailability,
  getProductStatus,
  getProductStockLabel
} from "../lib/db";
import { formatINR, getDefaultSize, getStockBadgeStyle } from "../lib/format";
import { onSnowCapClickCapture } from "../lib/snow";
import type { Product } from "../types";
import { SnowCap } from "./SnowCap";

const CARD_FALLBACK_IMAGE =
  "https://placehold.co/600x800/EAE3D2/1C1A17?text=MARTIN+CORTIS";

interface GarmentCardProps {
  item: Product;
  previewOnly?: boolean;
}

export function GarmentCard({ item, previewOnly = false }: GarmentCardProps) {
  const { cardChosenSize, setCardSize, addToBag, openProductModal } = useStore();
  const { settings } = useSettings();

  const status = getProductStatus(item, settings.lowStockThreshold);
  const stockLabel = getProductStockLabel(item, settings.lowStockThreshold);
  const sizesAvail = getProductSizesAvailability(item);

  const isSoldOut = status === "sold_out";
  const activeSz =
    cardChosenSize[item.id] && sizesAvail[cardChosenSize[item.id]]
      ? cardChosenSize[item.id]
      : getDefaultSize(item);

  return (
    <article
      className="garment-card relative flex flex-col justify-between bg-newsprint border border-ruleLine rounded overflow-hidden"
      onClickCapture={previewOnly ? undefined : onSnowCapClickCapture}
    >
      {!previewOnly && <SnowCap />}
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
              if (!previewOnly) addToBag(item, activeSz, 1);
            }}
            className="px-3 py-1.5 rounded bg-rust hover:bg-rustHover text-newsprint text-[11px] font-medium transition-colors cursor-pointer shrink-0"
          >
            + Add
          </button>
        )}
      </div>
    </article>
  );
}
