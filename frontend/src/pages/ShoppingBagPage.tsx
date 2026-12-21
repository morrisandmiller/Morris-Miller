import { Link, useNavigate } from "react-router-dom";
import { useStore } from "../context/StoreContext";
import { formatINR } from "../lib/format";

export function ShoppingBagPage() {
  const navigate = useNavigate();
  const { bag, totalUnits, subtotal, incrementBagItem, decrementBagItem, removeBagItem } = useStore();

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-14">
      <div className="md:hidden mb-8 text-center">
        <button
          type="button"
          disabled={bag.length === 0}
          onClick={() => navigate("/checkout")}
          className="w-full min-h-12 bg-[#041E3A] px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#0b2d50] disabled:cursor-not-allowed disabled:opacity-45"
        >
          Proceed to Checkout
        </button>
        <Link to="/" className="mt-3 inline-block text-xs text-ink underline underline-offset-4">
          Continue Shopping
        </Link>
        <h1 className="mt-6 border-b border-ruleLine pb-4 text-left font-serif text-2xl text-ink">
          SHOPPING CART ({totalUnits})
        </h1>
      </div>

      <div className="hidden md:block mb-8 border-b border-ruleLine pb-5">
        <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-rust">YOUR SELECTION</span>
        <h1 className="mt-1 font-serif text-4xl text-ink">Shopping Cart ({totalUnits})</h1>
      </div>

      {bag.length === 0 ? (
        <div className="rounded border border-ruleLine bg-newsprint p-8 text-center">
          <p className="font-serif text-2xl text-ink">Your shopping cart is empty</p>
          <Link to="/" className="mt-4 inline-block text-xs text-ink underline underline-offset-4">Continue Shopping</Link>
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="divide-y divide-ruleLine border-y border-ruleLine">
            {bag.map((entry, index) => (
              <article key={`${entry.id}:${entry.size}`} className="flex gap-4 py-5">
                <img src={entry.image} alt={entry.title} className="h-28 w-20 shrink-0 rounded border border-ruleLine bg-newsprintWarm object-cover" />
                <div className="min-w-0 flex-1">
                  <h2 className="font-serif text-lg leading-snug text-ink">{entry.title}</h2>
                  <p className="mt-1 text-xs text-inkMuted">Waist {entry.size}&quot;</p>
                  <div className="mt-3 flex items-center gap-3">
                    <div className="inline-flex items-center rounded border border-ruleLine text-sm">
                      <button type="button" aria-label={`Decrease ${entry.title} quantity`} onClick={() => decrementBagItem(index)} className="min-h-9 min-w-9 text-ink">−</button>
                      <span className="min-w-7 text-center text-xs text-ink">{entry.qty}</span>
                      <button type="button" aria-label={`Increase ${entry.title} quantity`} onClick={() => incrementBagItem(index)} className="min-h-9 min-w-9 text-ink">+</button>
                    </div>
                    <button type="button" onClick={() => removeBagItem(index)} className="text-xs text-inkMuted underline underline-offset-2">Remove</button>
                  </div>
                </div>
                <span className="shrink-0 text-sm font-semibold text-ink">{formatINR(entry.price * entry.qty)}</span>
              </article>
            ))}
          </div>

          <aside className="h-fit rounded border border-ruleLine bg-newsprintWarm p-5">
            <div className="flex justify-between text-sm text-ink">
              <span>Subtotal</span><span className="font-semibold">{formatINR(subtotal)}</span>
            </div>
            <p className="mt-2 text-xs text-inkMuted">Shipping and any applicable discounts are calculated at checkout.</p>
            <button type="button" onClick={() => navigate("/checkout")} className="mt-5 hidden min-h-12 w-full bg-[#041E3A] px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#0b2d50] md:block">
              Proceed to Checkout
            </button>
          </aside>
        </div>
      )}
    </section>
  );
}
