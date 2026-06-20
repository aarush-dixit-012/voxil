// ── Settings Store ──
// Thin wrapper around chrome.storage.local for settings.

import { DEFAULT_SETTINGS, type Settings } from "../shared/types";

const SETTINGS_KEY = "voxil_settings";

export async function loadSettings(): Promise<Settings> {
  const stored = await chrome.storage.local.get(SETTINGS_KEY);
  const raw = stored[SETTINGS_KEY] as Record<string, unknown> | undefined;

  if (!raw) return { ...DEFAULT_SETTINGS };

  return {
    apiKey: typeof raw.apiKey === "string" ? raw.apiKey : DEFAULT_SETTINGS.apiKey,
    model: typeof raw.model === "string" ? raw.model : DEFAULT_SETTINGS.model,
    enabled: typeof raw.enabled === "boolean" ? raw.enabled : DEFAULT_SETTINGS.enabled,
  };
}

export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
}

export async function clearSettings(): Promise<void> {
  await chrome.storage.local.remove(SETTINGS_KEY);
}
