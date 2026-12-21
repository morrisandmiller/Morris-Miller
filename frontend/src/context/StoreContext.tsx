import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from "react";
import { getProductStatus, STORAGE_KEYS } from "../lib/db";
import { getDefaultSize } from "../lib/format";
import type { Product, ProductSize } from "../types";
import { useProducts } from "./ProductsContext";
import { useSettings } from "./SettingsContext";

export interface BagItem {
  id: string;
  title: string;
  price: number;
  size: ProductSize;
  qty: number;
  image: string;
}

interface StoreContextValue {
  // Shared header search query across pages
  headerSearchQuery: string;
  setHeaderSearchQuery: (query: string) => void;

  // Per-card chosen waist sizes
  cardChosenSize: Record<string, ProductSize>;
  setCardSize: (id: string, size: ProductSize) => void;

  // Header UI state
  isSearchOpen: boolean;
  toggleSearchBar: () => void;
  isMobileMenuOpen: boolean;
  toggleMobileMenu: () => void;
  closeMobileMenu: () => void;

  // Product modal state
  activeModalItem: Product | null;
  isProductModalOpen: boolean;
  modalChosenSize: ProductSize;
  setModalChosenSize: (size: ProductSize) => void;
  modalQty: number;
  decModalQty: () => void;
  incModalQty: () => void;
  openProductModal: (id: string) => void;
  closeProductModal: () => void;

  // Bag state
  bag: BagItem[];
  isBagOpen: boolean;
  totalUnits: number;
  subtotal: number;
  openBagDrawer: () => void;
  closeBagDrawer: () => void;
  addToBag: (item: Product, size: ProductSize, qty: number, options?: { openDrawer?: boolean }) => void;
  decrementBagItem: (index: number) => void;
  incrementBagItem: (index: number) => void;
  removeBagItem: (index: number) => void;
  clearBag: () => void;
  closeAllOverlays: () => void;

  // Saved products
  favoriteIds: string[];
  isFavorite: (id: string) => boolean;
  toggleFavorite: (id: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const INITIAL_BAG: BagItem[] = [];

function readInitialBag(): BagItem[] {
  try {
    if (typeof window === "undefined") return INITIAL_BAG;
    const raw = window.localStorage.getItem(STORAGE_KEYS.BAG);
    if (raw === null) return INITIAL_BAG;
    const parsed = JSON.parse(raw) as BagItem[];
    return Array.isArray(parsed) ? parsed : INITIAL_BAG;
  } catch {
    return INITIAL_BAG;
  }
}

function readInitialFavorites(): string[] {
  try {
    if (typeof window === "undefined") return [];
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEYS.FAVORITES) || "[]") as unknown;
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function persistBag(items: BagItem[]): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEYS.BAG, JSON.stringify(items));
    }
  } catch {
    // Ignore storage errors cleanly
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const { publishedProducts } = useProducts();
  const { settings } = useSettings();

  const [headerSearchQuery, setHeaderSearchQuery] = useState<string>("");
  const [cardChosenSize, setCardChosenSize] = useState<Record<string, ProductSize>>({});

  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);

  const [activeModalId, setActiveModalId] = useState<string | null>(null);
  const [isProductModalOpen, setIsProductModalOpen] = useState<boolean>(false);
  const [modalChosenSize, setModalChosenSize] = useState<ProductSize>("32");
  const [modalQty, setModalQty] = useState<number>(1);

  const [bag, setBag] = useState<BagItem[]>(() => readInitialBag());
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => readInitialFavorites());
  const [isBagOpen, setIsBagOpen] = useState<boolean>(false);

  const activeModalItem = useMemo(
    () =>
      activeModalId
        ? publishedProducts.find((p) => p.id === activeModalId) || null
        : null,
    [activeModalId, publishedProducts]
  );

  // Persist bag to localStorage whenever it changes
  useEffect(() => {
    persistBag(bag);
  }, [bag]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(favoriteIds));
    } catch {
      // Keep favorites available for this page even if storage is unavailable.
    }
  }, [favoriteIds]);

  // Cross-tab sync for bag
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.BAG) {
        setBag(readInitialBag());
      }
      if (e.key === STORAGE_KEYS.FAVORITES) {
        setFavoriteIds(readInitialFavorites());
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const setCardSize = useCallback((id: string, size: ProductSize) => {
    setCardChosenSize((prev) => ({ ...prev, [id]: size }));
  }, []);

  const toggleSearchBar = useCallback(() => {
    setIsSearchOpen((prev) => !prev);
  }, []);

  const toggleMobileMenu = useCallback(() => {
    setIsMobileMenuOpen((prev) => !prev);
  }, []);

  const closeMobileMenu = useCallback(() => {
    setIsMobileMenuOpen(false);
  }, []);

  const openProductModal = useCallback(
    (id: string) => {
      const item = publishedProducts.find((g) => g.id === id);
      if (!item) return;

      setActiveModalId(item.id);
      setModalQty(1);
      setModalChosenSize(cardChosenSize[item.id] || getDefaultSize(item));
      setIsProductModalOpen(true);
    },
    [cardChosenSize, publishedProducts]
  );

  const closeProductModal = useCallback(() => {
    setIsProductModalOpen(false);
  }, []);

  const decModalQty = useCallback(() => {
    setModalQty((q) => (q > 1 ? q - 1 : q));
  }, []);

  const incModalQty = useCallback(() => {
    setModalQty((q) => (q < 8 ? q + 1 : q));
  }, []);

  const openBagDrawer = useCallback(() => {
    setIsBagOpen(true);
  }, []);

  const closeBagDrawer = useCallback(() => {
    setIsBagOpen(false);
  }, []);

  const closeAllOverlays = useCallback(() => {
    setIsProductModalOpen(false);
    setIsBagOpen(false);
    setIsMobileMenuOpen(false);
    document.body.style.overflow = "";
  }, []);

  const addToBag = useCallback(
    (item: Product, size: ProductSize, qty: number, options?: { openDrawer?: boolean }) => {
      if (getProductStatus(item, settings.lowStockThreshold) === "sold_out") return;
      setBag((prev) => {
        const idx = prev.findIndex((entry) => entry.id === item.id && entry.size === size);
        if (idx !== -1) {
          return prev.map((entry, i) =>
            i === idx ? { ...entry, qty: entry.qty + qty } : entry
          );
        }
        return [
          ...prev,
          {
            id: item.id,
            title: item.title,
            price: item.price,
            size,
            qty,
            image: item.image
          }
        ];
      });
      if (options?.openDrawer !== false) setIsBagOpen(true);
    },
    [settings.lowStockThreshold]
  );

  const decrementBagItem = useCallback((index: number) => {
    setBag((prev) =>
      prev.flatMap((entry, i) => {
        if (i !== index) return [entry];
        if (entry.qty > 1) return [{ ...entry, qty: entry.qty - 1 }];
        return [];
      })
    );
  }, []);

  const incrementBagItem = useCallback((index: number) => {
    setBag((prev) =>
      prev.map((entry, i) =>
        i === index ? { ...entry, qty: entry.qty + 1 } : entry
      )
    );
  }, []);

  const removeBagItem = useCallback((index: number) => {
    setBag((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const clearBag = useCallback(() => {
    setBag([]);
  }, []);

  const isFavorite = useCallback((id: string) => favoriteIds.includes(id), [favoriteIds]);

  const toggleFavorite = useCallback((id: string) => {
    setFavoriteIds((current) =>
      current.includes(id) ? current.filter((favoriteId) => favoriteId !== id) : [...current, id]
    );
  }, []);

  const totalUnits = useMemo(
    () => bag.reduce((acc, item) => acc + item.qty, 0),
    [bag]
  );

  const subtotal = useMemo(
    () => bag.reduce((acc, item) => acc + item.price * item.qty, 0),
    [bag]
  );

  // Body scroll lock for Product Modal and Bag Drawer
  useEffect(() => {
    document.body.style.overflow = isProductModalOpen || isBagOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [isProductModalOpen, isBagOpen]);

  // Escape key closes modal and bag drawer
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsProductModalOpen(false);
        setIsBagOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  const value: StoreContextValue = {
    headerSearchQuery,
    setHeaderSearchQuery,
    cardChosenSize,
    setCardSize,
    isSearchOpen,
    toggleSearchBar,
    isMobileMenuOpen,
    toggleMobileMenu,
    closeMobileMenu,
    activeModalItem,
    isProductModalOpen,
    modalChosenSize,
    setModalChosenSize,
    modalQty,
    decModalQty,
    incModalQty,
    openProductModal,
    closeProductModal,
    bag,
    isBagOpen,
    totalUnits,
    subtotal,
    openBagDrawer,
    closeBagDrawer,
    addToBag,
    decrementBagItem,
    incrementBagItem,
    removeBagItem,
    clearBag,
    closeAllOverlays,
    favoriteIds,
    isFavorite,
    toggleFavorite
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error("useStore must be used within a StoreProvider");
  }
  return ctx;
}
