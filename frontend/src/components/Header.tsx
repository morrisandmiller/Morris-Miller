import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useStore } from "../context/StoreContext";
import { BrandLogo } from "./BrandLogo";

export function Header() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const {
    totalUnits,
    favoriteIds,
    headerSearchQuery,
    setHeaderSearchQuery,
    isSearchOpen,
    toggleSearchBar,
    isMobileMenuOpen,
    toggleMobileMenu,
    closeMobileMenu,
    openBagDrawer
  } = useStore();

  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    try {
      return window.localStorage.getItem("mc-theme") === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  });
  const searchInputRef = useRef<HTMLInputElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    try {
      window.localStorage.setItem("mc-theme", theme);
    } catch {
      // Keep the chosen theme for this page even if storage is unavailable.
    }
    return () => root.removeAttribute("data-theme");
  }, [theme]);

  useEffect(() => {
    if (isSearchOpen) {
      searchInputRef.current?.focus();
    }
  }, [isSearchOpen]);

  // Close user dropdown on route change
  useEffect(() => {
    setIsUserMenuOpen(false);
  }, [location.pathname]);

  // Close user dropdown on Escape or click outside
  useEffect(() => {
    if (!isUserMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsUserMenuOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [isUserMenuOpen]);

  const handleOurStoryClick = () => {
    closeMobileMenu();
    if (location.pathname === "/") {
      document.getElementById("our-story")?.scrollIntoView({ behavior: "smooth" });
    }
  };

  const handleLogoClick = () => {
    closeMobileMenu();
    if (location.pathname === "/") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleTrackOrder = () => {
    closeMobileMenu();
    navigate(user ? "/account/orders" : "/track");
  };

  const isAuthPage =
    location.pathname === "/login" || location.pathname === "/signup";
  const accountLinkState = !user && !isAuthPage ? { from: location } : undefined;

  return (
    <>
    <header className="sticky top-0 z-40 bg-white border-b border-[#EAEAEA]">
      <div className="relative max-w-[1400px] mx-auto px-3 min-[380px]:px-4 sm:px-6 lg:px-10 h-[72px] grid grid-cols-[auto_1fr_auto] min-[380px]:grid-cols-[1fr_auto_1fr] max-md:grid-cols-1 max-md:justify-items-center items-center">
        {/* Left Navigation Links (Desktop) */}
        <nav aria-label="Primary Navigation" className="hidden lg:flex items-center gap-6 text-[13px] text-[#1D1D1D] min-w-0">
          <NavLink
            to="/men"
            className={({ isActive }) =>
              `nav-link hover:text-rust transition-colors cursor-pointer${
                isActive ? " text-rust" : ""
              }`
            }
          >
            Mens
          </NavLink>
          <NavLink
            to="/women"
            className={({ isActive }) =>
              `nav-link hover:text-rust transition-colors cursor-pointer${
                isActive ? " text-rust" : ""
              }`
            }
          >
            Women
          </NavLink>
          <NavLink
            to="/accessories"
            className={({ isActive }) =>
              `nav-link hover:text-rust transition-colors cursor-pointer${
                isActive ? " text-rust" : ""
              }`
            }
          >
            Accessories
          </NavLink>
          <Link
            to="/#our-story"
            onClick={handleOurStoryClick}
            className="hover:text-rust transition-colors"
          >
            Our story
          </Link>
        </nav>

        {/* Mobile Menu Button (Left on Mobile/Tablet) */}
        <div className="hidden md:flex lg:hidden items-center min-w-0">
          <button
            id="mobile-menu-btn"
            type="button"
            aria-label="Open menu"
            onClick={toggleMobileMenu}
            className="p-2 rounded border border-ruleLine text-ink hover:bg-newsprintWarm"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.6" viewBox="0 0 24 24">
              <path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
        </div>

        {/* Center Brand Logo */}
        <div className="flex justify-center max-md:absolute max-md:left-1/2 max-md:-translate-x-1/2">
          <Link
            to="/"
            onClick={handleLogoClick}
            className="inline-flex items-center group shrink-0"
            aria-label="Morris & Miller Home"
          >
            <BrandLogo />
          </Link>
        </div>

        {/* Right Utility Icons: Track Order, Search, Admin (admins), Account, Cart */}
        <div className="hidden md:flex items-center justify-end gap-0 sm:gap-3 min-w-0">
          <ThemeToggle
            theme={theme}
            onToggle={() => setTheme((current) => current === "light" ? "dark" : "light")}
            className="hidden lg:inline-flex border border-ruleLine bg-newsprint whitespace-nowrap text-xs"
            showLabel
          />
          <button
            id="open-order-btn"
            type="button"
            aria-label="Track order"
            onClick={handleTrackOrder}
            className="hidden md:inline-flex items-center px-2 py-2 text-[13px] text-ink hover:text-rust transition-colors cursor-pointer whitespace-nowrap"
          >
            Track Order
          </button>

          {user && user.role !== "customer" && (
            <Link
              to="/admin"
              className="hidden md:inline-flex items-center px-2 py-1.5 rounded border border-ruleLine text-[12px] font-medium text-ink hover:border-ink hover:text-rust transition-colors whitespace-nowrap"
            >
              Admin
            </Link>
          )}

          <button
            id="toggle-search-btn"
            type="button"
            aria-label="Search garments"
            onClick={toggleSearchBar}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center p-2.5 sm:p-2 rounded text-ink hover:text-rust transition-colors cursor-pointer"
          >
            <svg className="w-[19px] h-[19px]" fill="none" stroke="currentColor" strokeWidth="1.6" viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="7" />
              <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
            </svg>
          </button>

          <Link
            to="/favorites"
            aria-label={`Favorites, ${favoriteIds.length} saved`}
            title="Favorites"
            className="relative min-w-[40px] min-h-[40px] inline-flex items-center justify-center p-2 rounded text-ink hover:text-rust transition-colors"
          >
            <svg aria-hidden="true" className="w-[19px] h-[19px]" fill={location.pathname === "/favorites" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M20.8 8.6c0 5.2-8.8 11-8.8 11s-8.8-5.8-8.8-11A4.6 4.6 0 0112 6a4.6 4.6 0 018.8 2.6z" />
            </svg>
            {favoriteIds.length > 0 && <span className="absolute top-0.5 right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-rust text-newsprint text-[10px] font-semibold flex items-center justify-center">{favoriteIds.length > 9 ? "9+" : favoriteIds.length}</span>}
          </Link>

          {user ? (
            <div ref={userMenuRef} className="relative">
              <button
                id="open-account-btn"
                type="button"
                aria-label="Customer account"
                aria-expanded={isUserMenuOpen}
                aria-haspopup="menu"
                onClick={() => setIsUserMenuOpen((prev) => !prev)}
                className="relative min-w-[40px] min-h-[40px] inline-flex items-center justify-center p-2.5 sm:p-2 rounded text-ink hover:text-rust transition-colors cursor-pointer"
              >
                <svg className="w-[19px] h-[19px]" fill="none" stroke="currentColor" strokeWidth="1.6" viewBox="0 0 24 24">
                  <circle cx="12" cy="8" r="3.5" />
                  <path strokeLinecap="round" d="M5 19.5c1.5-3.5 4.2-5 7-5s5.5 1.5 7 5" />
                </svg>
                <span
                  aria-hidden="true"
                  className="absolute top-2 right-2 w-2 h-2 rounded-full bg-rust ring-2 ring-white"
                />
              </button>

              {isUserMenuOpen && (
                <div
                  role="menu"
                  aria-label="Account menu"
                  className="absolute right-0 mt-2 w-48 bg-newsprint border border-ruleLine rounded shadow-lg py-1.5 z-50 text-xs"
                >
                  <div className="px-3.5 py-2 border-b border-ruleLine/70">
                    <p className="font-medium text-ink truncate">{user.name}</p>
                    <p className="text-[11px] text-inkMuted truncate">{user.email || `+91 ${user.mobile}`}</p>
                  </div>
                  <Link
                    role="menuitem"
                    to="/account/orders"
                    onClick={() => setIsUserMenuOpen(false)}
                    className="block px-3.5 py-2 text-ink hover:bg-newsprintWarm hover:text-rust transition-colors"
                  >
                    My Orders
                  </Link>
                  <Link
                    role="menuitem"
                    to="/account/profile"
                    onClick={() => setIsUserMenuOpen(false)}
                    className="block px-3.5 py-2 text-ink hover:bg-newsprintWarm hover:text-rust transition-colors"
                  >
                    My Profile
                  </Link>
                  {user.role !== "customer" && (
                    <Link
                      role="menuitem"
                      to="/admin"
                      onClick={() => setIsUserMenuOpen(false)}
                      className="block px-3.5 py-2 text-rust font-medium hover:bg-newsprintWarm transition-colors"
                    >
                      Admin Panel
                    </Link>
                  )}
                  <button
                    role="menuitem"
                    type="button"
                    onClick={() => {
                      setIsUserMenuOpen(false);
                      logout();
                      navigate("/", { replace: true });
                    }}
                    className="block w-full text-left px-3.5 py-2 border-t border-ruleLine/70 mt-1 text-inkMuted hover:text-ink hover:bg-newsprintWarm cursor-pointer"
                  >
                    Log out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link
              id="open-account-btn"
              to="/login"
              state={accountLinkState}
              aria-label="Customer account"
              className="relative min-w-[40px] min-h-[40px] inline-flex items-center justify-center p-2.5 sm:p-2 rounded text-ink hover:text-rust transition-colors cursor-pointer"
            >
              <svg className="w-[19px] h-[19px]" fill="none" stroke="currentColor" strokeWidth="1.6" viewBox="0 0 24 24">
                <circle cx="12" cy="8" r="3.5" />
                <path strokeLinecap="round" d="M5 19.5c1.5-3.5 4.2-5 7-5s5.5 1.5 7 5" />
              </svg>
            </Link>
          )}

          <button
            id="open-bag-btn"
            type="button"
            aria-label="Open shopping cart"
            onClick={openBagDrawer}
            className="relative min-w-[40px] min-h-[40px] inline-flex items-center justify-center p-2.5 sm:p-2 rounded text-ink hover:text-rust transition-colors cursor-pointer"
          >
            <svg className="w-[19px] h-[19px]" fill="none" stroke="currentColor" strokeWidth="1.6" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 4h2l2.2 11.2h11.4L21 8H6" />
              <circle cx="9" cy="19" r="1.25" />
              <circle cx="17" cy="19" r="1.25" />
            </svg>
            <span
              id="header-bag-count"
              className="absolute top-0.5 right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-rust text-newsprint text-[10px] font-semibold flex items-center justify-center"
            >
              {totalUnits}
            </span>
          </button>
        </div>
      </div>

      {/* Expandable Search Bar */}
      <div
        id="header-search-bar"
        className={`${isSearchOpen ? "" : "hidden "}border-t border-ruleLine bg-newsprintWarm px-4 sm:px-6 lg:px-10 py-3`}
      >
        <div className="max-w-4xl mx-auto flex items-center gap-3">
          <input
            ref={searchInputRef}
            id="header-search-input"
            type="text"
            value={headerSearchQuery}
            onChange={(e) => setHeaderSearchQuery(e.target.value)}
            placeholder="Search products..."
            className="flex-1 px-3.5 py-2 rounded bg-newsprint border border-ruleLine text-sm text-ink placeholder:text-inkMuted focus:outline-none focus:border-ink"
          />
          <button
            id="cancel-search-btn"
            type="button"
            onClick={() => {
              setHeaderSearchQuery("");
              if (isSearchOpen) toggleSearchBar();
            }}
            className="px-3 py-2 text-xs uppercase tracking-wider text-inkMuted hover:text-ink cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Navigation */}
      <div
        id="mobile-menu"
        className={`${isMobileMenuOpen ? "" : "hidden "}max-md:hidden lg:hidden border-t border-ruleLine bg-newsprint px-4 py-3 space-y-1`}
      >
        <ThemeToggle
          theme={theme}
          onToggle={() => setTheme((current) => current === "light" ? "dark" : "light")}
          className="flex w-full justify-between border-b border-ruleLine py-2.5 text-sm"
          showLabel
        />
        <NavLink
          to="/men"
          onClick={closeMobileMenu}
          className={({ isActive }) =>
            `mobile-nav-btn block w-full text-left py-2.5 text-sm border-b border-ruleLine/60${
              isActive ? " text-rust" : ""
            }`
          }
        >
          Mens
        </NavLink>
        <NavLink
          to="/women"
          onClick={closeMobileMenu}
          className={({ isActive }) =>
            `mobile-nav-btn block w-full text-left py-2.5 text-sm border-b border-ruleLine/60${
              isActive ? " text-rust" : ""
            }`
          }
        >
          Women
        </NavLink>
        <NavLink
          to="/accessories"
          onClick={closeMobileMenu}
          className={({ isActive }) =>
            `mobile-nav-btn block w-full text-left py-2.5 text-sm border-b border-ruleLine/60${
              isActive ? " text-rust" : ""
            }`
          }
        >
          Accessories
        </NavLink>
        <Link
          to="/#our-story"
          onClick={handleOurStoryClick}
          className="mobile-nav-btn block py-2.5 text-sm border-b border-ruleLine/60"
        >
          Our story
        </Link>
        <button
          type="button"
          onClick={handleTrackOrder}
          className="mobile-nav-btn block w-full text-left py-2.5 text-sm md:hidden border-b border-ruleLine/60"
        >
          Track Order
        </button>
        {user && user.role !== "customer" && (
          <Link
            to="/admin"
            onClick={closeMobileMenu}
            className="mobile-nav-btn block py-2.5 text-sm font-medium text-rust"
          >
            Admin
          </Link>
        )}
      </div>
      <MobileBottomNavigation
        theme={theme}
        onToggleTheme={() => setTheme((current) => current === "light" ? "dark" : "light")}
        onToggleSearch={() => {
          toggleSearchBar();
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        user={user}
        openBagDrawer={openBagDrawer}
      />
    </header>
    </>
  );
}

function MobileBottomNavigation({
  theme,
  onToggleTheme,
  onToggleSearch,
  user,
  openBagDrawer
}: {
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onToggleSearch: () => void;
  user: ReturnType<typeof useAuth>["user"];
  openBagDrawer: () => void;
}) {
  const { totalUnits, favoriteIds } = useStore();
  const location = useLocation();

  return (
    <nav aria-label="Mobile navigation" className="mobile-bottom-navigation md:hidden">
      <Link to="/" aria-label="Home" className="mobile-bottom-navigation__item">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
          <path strokeLinecap="round" strokeLinejoin="round" d="m3 10 9-7 9 7v10a1 1 0 01-1 1h-5v-7H9v7H4a1 1 0 01-1-1V10z" />
        </svg>
        <span>Home</span>
      </Link>
      <Link to="/men" aria-label="Shop" className="mobile-bottom-navigation__item">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 8h16l-1 13H5L4 8zm4 0V6a4 4 0 018 0v2" />
        </svg>
        <span>Shop</span>
      </Link>
      <button type="button" aria-label="Search" onClick={onToggleSearch} className="mobile-bottom-navigation__item">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
          <circle cx="10.8" cy="10.8" r="6.8" />
          <path strokeLinecap="round" d="m16 16 5 5" />
        </svg>
        <span>Search</span>
      </button>
      <Link to="/favorites" aria-label={`Favorites, ${favoriteIds.length} saved`} className="mobile-bottom-navigation__item">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill={location.pathname === "/favorites" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.7">
          <path strokeLinecap="round" strokeLinejoin="round" d="M20.8 8.6c0 5.2-8.8 11-8.8 11s-8.8-5.8-8.8-11A4.6 4.6 0 0112 6a4.6 4.6 0 018.8 2.6z" />
        </svg>
        <span>Saved</span>
      </Link>
      <button
        type="button"
        aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
        onClick={onToggleTheme}
        className="mobile-bottom-navigation__item"
      >
        {theme === "light" ? (
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
            <path strokeLinecap="round" strokeLinejoin="round" d="M20.5 15.5A8.5 8.5 0 018.5 3.5 8.5 8.5 0 1020.5 15.5z" />
          </svg>
        ) : (
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
            <circle cx="12" cy="12" r="4" />
            <path strokeLinecap="round" d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
          </svg>
        )}
        <span>{theme === "light" ? "Dark" : "Light"}</span>
      </button>
      <Link to={user ? "/account/orders" : "/login"} aria-label="Account" className="mobile-bottom-navigation__item">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
          <circle cx="12" cy="8" r="3.5" />
          <path strokeLinecap="round" d="M5 20c1.5-3.5 4.2-5 7-5s5.5 1.5 7 5" />
        </svg>
        <span>Account</span>
      </Link>
      <button type="button" aria-label={`Shopping cart, ${totalUnits} items`} onClick={openBagDrawer} className="mobile-bottom-navigation__item">
        <span className="mobile-bottom-navigation__cart-icon">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 4h2l2.2 11.2h11.4L21 8H6" />
            <circle cx="9" cy="19" r="1.25" />
            <circle cx="17" cy="19" r="1.25" />
          </svg>
          {totalUnits > 0 && <span>{totalUnits > 9 ? "9+" : totalUnits}</span>}
        </span>
        <span>Cart</span>
      </button>
    </nav>
  );
}

function ThemeToggle({
  theme,
  onToggle,
  className,
  showLabel = false
}: {
  theme: "light" | "dark";
  onToggle: () => void;
  className: string;
  showLabel?: boolean;
}) {
  const nextTheme = theme === "light" ? "dark" : "light";

  return (
    <button
      type="button"
      aria-label={`Switch to ${nextTheme} mode`}
      title={`Switch to ${nextTheme} mode`}
      onClick={onToggle}
      className={`${className} items-center gap-2 rounded px-2 py-2 text-ink hover:bg-newsprintWarm hover:text-rust transition-colors cursor-pointer`}
    >
      {theme === "light" ? (
        <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M20.5 15.5A8.5 8.5 0 018.5 3.5 8.5 8.5 0 1020.5 15.5z" />
        </svg>
      ) : (
        <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="4" />
          <path strokeLinecap="round" d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
        </svg>
      )}
      {showLabel && <span>{nextTheme === "dark" ? "Dark mode" : "Light mode"}</span>}
    </button>
  );
}
