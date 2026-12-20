import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from "react";
import {
  DB_CHANGE_EVENT,
  listProducts,
  readProductsSync,
  STORAGE_KEYS
} from "../lib/db";
import type { Product } from "../types";

interface ProductsContextValue {
  products: Product[];
  publishedProducts: Product[];
  loading: boolean;
  error: string | null;
  refreshProducts: () => Promise<void>;
}

const ProductsContext = createContext<ProductsContextValue | null>(null);

export function ProductsProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[]>(() => readProductsSync());
  const [loading, setLoading] = useState<boolean>(() => readProductsSync().length === 0);
  const [error, setError] = useState<string | null>(null);

  const refreshProducts = useCallback(async () => {
    setLoading(true);
    try {
      const items = await listProducts();
      setProducts(items);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load catalog from server."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    listProducts()
      .then((items) => {
        if (!active) return;
        setProducts(items);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Could not load catalog from server."
        );
        setLoading(false);
      });

    const handleStorage = (e: StorageEvent) => {
      if (
        e.key === STORAGE_KEYS.PRODUCTS ||
        e.key === STORAGE_KEYS.SEEDED ||
        e.key === null
      ) {
        setProducts(readProductsSync());
      }
    };

    const handleLocalChange = (e: Event) => {
      const detail = (e as CustomEvent<{ key?: string }>).detail;
      if (detail?.key === STORAGE_KEYS.PRODUCTS || detail?.key === STORAGE_KEYS.SEEDED) {
        setProducts(readProductsSync());
      }
    };

    window.addEventListener("storage", handleStorage);
    window.addEventListener(DB_CHANGE_EVENT, handleLocalChange);
    return () => {
      active = false;
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(DB_CHANGE_EVENT, handleLocalChange);
    };
  }, []);

  const publishedProducts = useMemo(
    () => products.filter((p) => p.published),
    [products]
  );

  return (
    <ProductsContext.Provider
      value={{ products, publishedProducts, loading, error, refreshProducts }}
    >
      {children}
    </ProductsContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useProducts(): ProductsContextValue {
  const ctx = useContext(ProductsContext);
  if (!ctx) {
    throw new Error("useProducts must be used within a ProductsProvider");
  }
  return ctx;
}
