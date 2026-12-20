import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode
} from "react";
import {
  DB_CHANGE_EVENT,
  DEFAULT_SETTINGS,
  getSettings,
  getSettingsSync,
  STORAGE_KEYS
} from "../lib/db";
import type { Settings } from "../types";

interface SettingsContextValue {
  settings: Settings;
  dismissedAnnouncement: string | null;
  dismissAnnouncement: () => void;
  refreshSettings: () => Promise<void>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => getSettingsSync());
  const [dismissedAnnouncement, setDismissedAnnouncement] = useState<string | null>(
    null
  );

  const refreshSettings = useCallback(async () => {
    const next = await getSettings();
    setSettings(next);
  }, []);

  const dismissAnnouncement = useCallback(() => {
    setDismissedAnnouncement(settings.announcement || null);
  }, [settings.announcement]);

  useEffect(() => {
    let active = true;
    getSettings()
      .then((next) => {
        if (!active) return;
        setSettings(next);
      })
      .catch(() => undefined);

    const handleStorage = (e: StorageEvent) => {
      if (
        e.key === STORAGE_KEYS.SETTINGS ||
        e.key === STORAGE_KEYS.SEEDED ||
        e.key === null
      ) {
        setSettings(getSettingsSync());
      }
    };

    const handleLocalChange = (e: Event) => {
      const detail = (e as CustomEvent<{ key?: string }>).detail;
      if (detail?.key === STORAGE_KEYS.SETTINGS || detail?.key === STORAGE_KEYS.SEEDED) {
        setSettings(getSettingsSync());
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

  return (
    <SettingsContext.Provider
      value={{
        settings: settings || DEFAULT_SETTINGS,
        dismissedAnnouncement,
        dismissAnnouncement,
        refreshSettings
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error("useSettings must be used within a SettingsProvider");
  }
  return ctx;
}
