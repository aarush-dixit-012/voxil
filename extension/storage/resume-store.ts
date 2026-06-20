// ── Resume Store — AES-GCM encrypted chrome.storage.local ──
// All functions are pure given the same key. The encryption key is stored
// in chrome.storage.local as an exported CryptoKey (non-extractable for use,
// but we export it for storage since chrome.storage can't hold CryptoKey refs).

import type { Resume } from "../shared/types";

const STORAGE_KEY = "voxil_resume";
const KEY_STORAGE_KEY = "voxil_encryption_key";

// ── Key Management ──

export async function getOrCreateKey(): Promise<CryptoKey> {
  const stored = await chrome.storage.local.get(KEY_STORAGE_KEY);
  if (stored[KEY_STORAGE_KEY]) {
    const jwk = stored[KEY_STORAGE_KEY] as JsonWebKey;
    return crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "AES-GCM", length: 256 },
      true,
      ["encrypt", "decrypt"]
    );
  }

  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"]
  );

  const jwk = await crypto.subtle.exportKey("jwk", key);
  await chrome.storage.local.set({ [KEY_STORAGE_KEY]: jwk });

  return key;
}

// ── Encryption ──

async function encrypt(plaintext: string): Promise<string> {
  const key = await getOrCreateKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);

  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoded
  );

  // Combine IV + ciphertext into a single base64 string
  const bytes = new Uint8Array(ciphertext);
  const combined = new Uint8Array(iv.length + bytes.length);
  combined.set(iv);
  combined.set(bytes, iv.length);

  const binary = Array.from(combined).map((b) => String.fromCharCode(b)).join("");
  return btoa(binary);
}

async function decrypt(encryptedBase64: string): Promise<string> {
  const key = await getOrCreateKey();
  const combined = Uint8Array.from(atob(encryptedBase64), (c) => c.charCodeAt(0));

  const iv = combined.slice(0, 12);
  const ciphertext = combined.slice(12);

  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    ciphertext
  );

  return new TextDecoder().decode(decrypted);
}

// ── Public API ──

export async function saveResume(resume: Resume): Promise<void> {
  const json = JSON.stringify(resume);
  const encrypted = await encrypt(json);
  await chrome.storage.local.set({ [STORAGE_KEY]: encrypted });
}

export async function loadResume(): Promise<Resume | null> {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  const encrypted = stored[STORAGE_KEY] as string | undefined;
  if (!encrypted) return null;

  try {
    const json = await decrypt(encrypted);
    return JSON.parse(json) as Resume;
  } catch {
    return null;
  }
}

export async function clearResume(): Promise<void> {
  await chrome.storage.local.remove([STORAGE_KEY, KEY_STORAGE_KEY]);
}
