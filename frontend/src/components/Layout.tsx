import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useSettings } from "../context/SettingsContext";
import { useStore } from "../context/StoreContext";
import { useAuth } from "../context/AuthContext";
import { Header } from "./Header";
import { Footer } from "./Footer";
import { ProductModal } from "./ProductModal";
import { BagDrawer } from "./BagDrawer";
import { SupportChat } from "./SupportChat";
import { EventPopup } from "./EventPopup";
import { Snowfall } from "./Snowfall";

export function Layout() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { closeAllOverlays } = useStore();
  const { settings, dismissedAnnouncement, dismissAnnouncement } = useSettings();

  useEffect(() => {
    closeAllOverlays();
  }, [pathname, closeAllOverlays]);

  const showAnnouncement =
    Boolean(settings.announcement && settings.announcement.trim()) &&
    dismissedAnnouncement !== settings.announcement;

  return (
    <>
      {showAnnouncement && (
        <div className="bg-ink text-newsprint text-xs px-4 py-2 text-center relative">
          <p className="pr-6">{settings.announcement}</p>
          <button
            type="button"
            aria-label="Dismiss announcement"
            onClick={dismissAnnouncement}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-newsprint/80 hover:text-newsprint px-1.5 py-0.5 cursor-pointer"
          >
            &times;
          </button>
        </div>
      )}
      <Header />
      <main id="top" className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <ProductModal />
      <BagDrawer />
      {user && <SupportChat />}
      <Snowfall />
      <EventPopup />
    </>
  );
}
