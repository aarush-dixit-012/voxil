// ── Settings Page Logic ──

import { SUGGESTED_MODELS, type Settings } from "../shared/types";

const $ = (id: string) => document.getElementById(id) as HTMLInputElement;

async function loadSettings(): Promise<void> {
  const settings = await chrome.storage.local.get("voxil_settings");
  const s = settings.voxil_settings as Record<string, unknown> | undefined;

  if (s) {
    $("api-key").value = typeof s.apiKey === "string" ? s.apiKey : "";
    $("model").value = typeof s.model === "string" ? s.model : "openrouter/auto";
  }
}

async function saveSettings(): Promise<void> {
  const apiKey = $("api-key").value.trim();
  const model = $("model").value.trim() || "openrouter/auto";

  const settings: Settings = {
    apiKey,
    model,
    enabled: true,
  };

  await chrome.storage.local.set({ voxil_settings: settings });
  showStatus("Settings saved successfully!", "success");
}

async function clearAllData(): Promise<void> {
  if (!confirm("Are you sure? This will delete your resume, API key, and all settings.")) {
    return;
  }

  await chrome.storage.local.clear();
  showStatus("All data cleared.", "success");
  loadSettings();
}

function showStatus(message: string, type: "success" | "error"): void {
  const el = document.getElementById("status")!;
  el.textContent = message;
  el.className = `status-${type}`;
}

// ── Init ──

document.addEventListener("DOMContentLoaded", () => {
  loadSettings();
  $("save").addEventListener("click", saveSettings);
  $("clear-all").addEventListener("click", clearAllData);
});
