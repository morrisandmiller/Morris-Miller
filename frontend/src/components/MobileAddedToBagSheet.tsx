import { useEffect, useId, useRef, type RefObject } from "react";
import { formatINR } from "../lib/format";
import type { ProductSize } from "../types";

interface MobileAddedToBagSheetProps {
  open: boolean;
  title: string;
  image: string;
  size: ProductSize;
  price: number;
  color?: string;
  quantity?: number;
  cartCount: number;
  onDismiss: () => void;
  onCheckout: () => void;
  returnFocusRef: RefObject<HTMLButtonElement | null>;
}

export function MobileAddedToBagSheet({
  open,
  title,
  image,
  size,
  price,
  color,
  quantity = 1,
  cartCount,
  onDismiss,
  onCheckout,
  returnFocusRef
}: MobileAddedToBagSheetProps) {
  const titleId = useId();
  const dismissButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) dismissButtonRef.current?.focus();
  }, [open]);
  const dismiss = () => {
    returnFocusRef.current?.focus();
    onDismiss();
  };

  const checkout = () => {
    returnFocusRef.current?.focus();
    onCheckout();
  };

  return (
    <div
      aria-hidden={!open}
      onClick={dismiss}
      className={`mobile-added-sheet-backdrop md:hidden${open ? " is-open" : ""}`}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
        className={`mobile-added-sheet${open ? " is-open" : ""}`}
      >
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#041E3A] text-lg text-white" aria-hidden="true">✓</span>
          <h2 id={titleId} className="flex-1 font-serif text-xl text-[#041E3A]">Added to Cart</h2>
          <button ref={dismissButtonRef} type="button" aria-label="Dismiss added to cart message" onClick={dismiss} className="flex h-10 w-10 items-center justify-center rounded-full text-2xl text-[#041E3A] hover:bg-slate-100">&times;</button>
        </div>
        <div className="mt-4 flex gap-3 border-y border-slate-200 py-4">
          <img src={image} alt={title} className="h-20 w-16 shrink-0 rounded object-cover" />
          <div className="min-w-0 self-center">
            <p className="line-clamp-2 font-serif text-base text-[#041E3A]">{title}</p>
            <p className="mt-1 text-xs text-slate-600">{color ? `Colour: ${color} · ` : ""}Size: {size}{quantity > 1 ? ` · Qty: ${quantity}` : ""}</p>
            <p className="mt-1 text-xs font-semibold text-[#041E3A]">{formatINR(price)}</p>
          </div>
        </div>
        <button type="button" onClick={checkout} className="mt-4 min-h-12 w-full rounded bg-[#041E3A] px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#0b2d50]">
          Checkout ({cartCount})
        </button>
      </section>
    </div>
  );
}
