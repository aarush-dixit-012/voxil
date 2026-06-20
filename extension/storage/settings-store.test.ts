import { describe, test, expect, beforeEach } from "bun:test";
import { loadSettings, saveSettings, clearSettings } from "../storage/settings-store";
import { DEFAULT_SETTINGS } from "../shared/types";

// ── Mock chrome.storage.local ──

function setupChromeMock() {
  const store: Record<string, unknown> = {};

  const mockChrome = {
    storage: {
      local: {
        get: async (keys: string | string[] | null) => {
          if (keys === null) return { ...store };
          const keyArray = Array.isArray(keys) ? keys : [keys];
          const result: Record<string, unknown> = {};
          for (const k of keyArray) {
            if (k in store) result[k] = store[k];
          }
          return result;
        },
        set: async (items: Record<string, unknown>) => {
          Object.assign(store, items);
        },
        remove: async (keys: string | string[]) => {
          const keyArray = Array.isArray(keys) ? keys : [keys];
          for (const k of keyArray) {
            delete store[k];
          }
        },
      },
    },
  };

  (globalThis as unknown as Record<string, unknown>).chrome = mockChrome;
  return store;
}

// ── Settings Store ──

describe("settings-store", () => {
  beforeEach(() => {
    setupChromeMock();
  });

  describe("loadSettings", () => {
    test("returns defaults when nothing stored", async () => {
      const settings = await loadSettings();
      expect(settings).toEqual(DEFAULT_SETTINGS);
    });

    test("returns stored settings", async () => {
      await saveSettings({
        apiKey: "sk-test-key",
        model: "anthropic/claude-sonnet-4",
        enabled: false,
      });
      const settings = await loadSettings();
      expect(settings.apiKey).toBe("sk-test-key");
      expect(settings.model).toBe("anthropic/claude-sonnet-4");
      expect(settings.enabled).toBe(false);
    });

    test("handles partial stored data gracefully", async () => {
      const store = setupChromeMock();
      store["voxil_settings"] = { apiKey: "only-key" };
      const settings = await loadSettings();
      expect(settings.apiKey).toBe("only-key");
      expect(settings.model).toBe(DEFAULT_SETTINGS.model);
      expect(settings.enabled).toBe(DEFAULT_SETTINGS.enabled);
    });
  });

  describe("saveSettings", () => {
    test("persists settings to storage", async () => {
      await saveSettings({
        apiKey: "sk-123",
        model: "openai/gpt-4o",
        enabled: true,
      });
      const loaded = await loadSettings();
      expect(loaded.apiKey).toBe("sk-123");
      expect(loaded.model).toBe("openai/gpt-4o");
      expect(loaded.enabled).toBe(true);
    });
  });

  describe("clearSettings", () => {
    test("removes settings from storage", async () => {
      await saveSettings({ apiKey: "x", model: "y", enabled: true });
      await clearSettings();
      const settings = await loadSettings();
      expect(settings).toEqual(DEFAULT_SETTINGS);
    });
  });
});
