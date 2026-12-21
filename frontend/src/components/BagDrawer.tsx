import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useProducts } from "../context/ProductsContext";
import { useSettings } from "../context/SettingsContext";
import { useStore } from "../context/StoreContext";
import { computeOrderShipping, formatINR } from "../lib/format";

export function BagDrawer() {
  const { user } = useAuth();
  const { publishedProducts } = useProducts();
  const { settings } = useSettings();
  const navigate = useNavigate();
  const {
    bag,
    isBagOpen,
    subtotal,
    closeBagDrawer,
    decrementBagItem,
    incrementBagItem,
    removeBagItem
  } = useStore();

  const threshold = settings.freeShippingThreshold;
  const { shipping, hasCustomShipping } = computeOrderShipping(
    bag,
    publishedProducts,
    subtotal,
    threshold,
    settings.shippingFee
  );

  const handleCheckout = () => {
    if (bag.length === 0) return;
    closeBagDrawer();
    if (!user) {
      navigate("/login", { state: { from: { pathname: "/checkout" } } });
      return;
    }
    navigate("/checkout");
  };

  return (
    <div
      id="bag-drawer"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bag-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          closeBagDrawer();
        }
      }}
      className={`overlay-backdrop${
        isBagOpen ? " is-open" : ""
      } fixed inset-0 z-50 bg-ink/55 flex justify-end`}
    >
      <div className="slide-drawer w-full max-w-md bg-newsprint h-full border-l border-ruleLine shadow-2xl flex flex-col justify-between">
        {/* Header */}
        <div className="px-6 py-5 border-b border-ruleLine flex items-center justify-between bg-newsprintWarm/60">
          <div>
            <h3 id="bag-title" className="font-serif text-2xl text-ink">
              Your Cart
            </h3>
            <p className="text-xs text-inkMuted">24-hour weekday dispatch &bull; 7-day exchange</p>
          </div>
          <button
            id="close-bag-btn"
            type="button"
            onClick={closeBagDrawer}
            className="px-3 py-1.5 rounded border border-ruleLine text-xs text-ink hover:bg-newsprintWarm cursor-pointer"
          >
            Close &times;
          </button>
        </div>

        {/* Free Shipping Progress */}
        <div
          id="shipping-bar-wrap"
          className="px-6 py-2.5 bg-newsprintDeep/60 border-b border-ruleLine text-xs text-ink"
        >
          {bag.length > 0 && hasCustomShipping ? (
            shipping === 0 ? (
              <>
                This order qualifies for <span className="font-semibold text-rust">Free Shipping</span>.
              </>
            ) : (
              <>
                Shipping for this selection: <span className="font-semibold">{formatINR(shipping)}</span>
              </>
            )
          ) : subtotal >= threshold ? (
            <>
              You have unlocked <span className="font-semibold text-rust">Free 24-Hour Express Shipping</span>.
            </>
          ) : subtotal > 0 ? (
            <>
              Add <span className="font-semibold">{formatINR(threshold - subtotal)}</span> more for Free Express Shipping.
            </>
          ) : (
            `Complimentary express shipping on orders above ${formatINR(threshold)}.`
          )}
        </div>

        {/* Items List */}
        <div id="bag-items-list" className="flex-1 overflow-y-auto px-6 py-3 divide-y divide-ruleLine">
          {bag.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <p className="font-serif text-2xl text-inkMuted">Your cart is empty</p>
              <p className="text-xs text-inkMuted">
                Select a size on any in-stock product to add it.
              </p>
            </div>
          ) : (
            bag.map((entry, idx) => (
              <div key={`${entry.id}:${entry.size}`} className="py-4 flex items-center gap-3.5">
                <img
                  src={entry.image}
                  alt={entry.title}
                  className="w-16 h-20 object-cover rounded border border-ruleLine bg-newsprintWarm shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <h4 className="font-serif text-lg text-ink truncate">{entry.title}</h4>
                  <p className="text-xs text-inkMuted">Size: {entry.size}</p>
                  <div className="mt-2 flex items-center gap-3">
                    <div className="inline-flex items-center border border-ruleLine rounded text-xs bg-newsprint">
                      <button
                        type="button"
                        data-bag-dec={idx}
                        onClick={() => decrementBagItem(idx)}
                        className="px-2 py-0.5 hover:bg-newsprintWarm cursor-pointer"
                      >
                        &minus;
                      </button>
                      <span className="px-2 font-mono">{entry.qty}</span>
                      <button
                        type="button"
                        data-bag-inc={idx}
                        onClick={() => incrementBagItem(idx)}
                        className="px-2 py-0.5 hover:bg-newsprintWarm cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      data-bag-rem={idx}
                      onClick={() => removeBagItem(idx)}
                      className="text-xs underline text-inkMuted hover:text-ink cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
                <span className="text-sm font-semibold text-ink">
                  {formatINR(entry.price * entry.qty)}
                </span>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-ruleLine bg-newsprintWarm space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wider text-inkMuted">Subtotal</span>
            <span id="bag-subtotal" className="font-serif text-2xl text-ink">
              {formatINR(subtotal)}
            </span>
          </div>
          <button
            id="bag-checkout-btn"
            type="button"
            disabled={bag.length === 0}
            onClick={handleCheckout}
            className="w-full py-3.5 rounded bg-rust hover:bg-rustHover text-newsprint text-xs uppercase tracking-[0.15em] font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Proceed to Dispatch
          </button>
        </div>
      </div>
    </div>
  );
}
