import { Link } from "react-router-dom";
import { GarmentCard } from "../components/GarmentCard";
import { useProducts } from "../context/ProductsContext";
import { useStore } from "../context/StoreContext";

export function FavoritesPage() {
  const { favoriteIds } = useStore();
  const { publishedProducts } = useProducts();
  const favorites = publishedProducts.filter((product) => favoriteIds.includes(product.id));

  return (
    <section className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-14">
      <div className="mb-8 border-b border-ruleLine pb-5">
        <p className="text-[11px] uppercase tracking-[0.18em] text-inkMuted">Your collection</p>
        <h1 className="mt-2 font-serif text-3xl sm:text-4xl text-ink">Favorites</h1>
        <p className="mt-2 text-sm text-inkMuted">
          {favorites.length === 1 ? "1 saved piece" : `${favorites.length} saved pieces`}
        </p>
      </div>

      {favorites.length ? (
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5">
          {favorites.map((item) => <GarmentCard key={item.id} item={item} />)}
        </div>
      ) : (
        <div className="rounded border border-ruleLine bg-newsprintWarm/50 px-5 py-12 text-center">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" className="mx-auto h-8 w-8 text-inkMuted">
            <path strokeLinecap="round" strokeLinejoin="round" d="M20.8 8.6c0 5.2-8.8 11-8.8 11s-8.8-5.8-8.8-11A4.6 4.6 0 0112 6a4.6 4.6 0 018.8 2.6z" />
          </svg>
          <p className="mt-3 font-serif text-xl text-ink">No favorites saved yet</p>
          <p className="mt-1 text-sm text-inkMuted">Tap the heart on a product to keep it here.</p>
          <Link to="/men" className="mt-5 inline-flex rounded bg-rust px-5 py-2.5 text-xs font-medium uppercase tracking-wider text-white hover:bg-rustHover">
            Explore products
          </Link>
        </div>
      )}
    </section>
  );
}
