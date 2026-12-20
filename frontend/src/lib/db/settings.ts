import type { AdminActor, Settings } from "../../types";
import { apiFetch } from "../api";
import { DEFAULT_SETTINGS } from "./seed";
import { notifyDbChange, STORAGE_KEYS } from "./storage";

let settingsCache: Settings = { ...DEFAULT_SETTINGS };

export async function getSettings(): Promise<Settings> {
  const next = await apiFetch<Settings>("/api/settings");
  settingsCache = { ...DEFAULT_SETTINGS, ...next };
  return settingsCache;
}

export function getSettingsSync(): Settings {
  return settingsCache;
}

export async function updateSettings(
  patch: Partial<Settings>,
  _actor: AdminActor
): Promise<Settings> {
  void _actor;
  const next = await apiFetch<Settings>("/api/admin/settings", {
    method: "PATCH",
    auth: true,
    body: JSON.stringify(patch)
  });
  settingsCache = { ...DEFAULT_SETTINGS, ...next };
  notifyDbChange(STORAGE_KEYS.SETTINGS);
  return settingsCache;
}
