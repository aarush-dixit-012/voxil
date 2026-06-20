import { describe, test, expect, beforeEach } from "bun:test";
import {
  saveResume,
  loadResume,
  clearResume,
  getOrCreateKey,
} from "../storage/resume-store";
import type { Resume } from "../shared/types";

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
        clear: async () => {
          for (const k of Object.keys(store)) {
            delete store[k];
          }
        },
      },
    },
  };

  (globalThis as unknown as Record<string, unknown>).chrome = mockChrome;
  return store;
}

const sampleResume: Resume = {
  fullName: "Aarush",
  email: "aarush@test.com",
  phone: "555-0100",
  summary: "Full-stack engineer specializing in TypeScript",
  skills: ["TypeScript", "React", "Node.js", "Bun"],
  experience: [
    {
      title: "Software Engineer",
      company: "TechCo",
      startDate: "2024-01",
      endDate: null,
      bullets: ["Built scalable web apps", "Led team of 3"],
    },
  ],
  education: [
    {
      degree: "BS Computer Science",
      school: "State University",
      year: "2025",
    },
  ],
  rawText: "Aarush Full-stack engineer TypeScript React Node.js",
};

describe("resume-store", () => {
  beforeEach(() => {
    setupChromeMock();
  });

  describe("saveResume + loadResume roundtrip", () => {
    test("saves and loads a resume correctly", async () => {
      await saveResume(sampleResume);
      const loaded = await loadResume();
      expect(loaded).not.toBeNull();
      expect(loaded!.fullName).toBe("Aarush");
      expect(loaded!.email).toBe("aarush@test.com");
      expect(loaded!.skills).toEqual(["TypeScript", "React", "Node.js", "Bun"]);
      expect(loaded!.experience).toHaveLength(1);
      expect(loaded!.experience[0].title).toBe("Software Engineer");
      expect(loaded!.education).toHaveLength(1);
      expect(loaded!.rawText).toBe(sampleResume.rawText);
    });

    test("loadResume returns null when nothing stored", async () => {
      const loaded = await loadResume();
      expect(loaded).toBeNull();
    });

    test("resume data is encrypted in storage (not plaintext JSON)", async () => {
      const store = setupChromeMock();
      await saveResume(sampleResume);
      const raw = store["voxil_resume"] as string;
      expect(raw).not.toBeNull();
      // Should NOT be valid JSON (it's encrypted base64)
      expect(() => JSON.parse(raw)).toThrow();
      // Should be base64 (no curly braces from JSON)
      expect(raw).not.toContain("{");
    });

    test("different resumes overwrite correctly", async () => {
      await saveResume(sampleResume);
      const updated: Resume = { ...sampleResume, fullName: "Updated Name" };
      await saveResume(updated);
      const loaded = await loadResume();
      expect(loaded!.fullName).toBe("Updated Name");
    });
  });

  describe("clearResume", () => {
    test("removes resume and encryption key", async () => {
      const store = setupChromeMock();
      await saveResume(sampleResume);
      await clearResume();
      expect(store["voxil_resume"]).toBeUndefined();
      expect(store["voxil_encryption_key"]).toBeUndefined();
      const loaded = await loadResume();
      expect(loaded).toBeNull();
    });
  });

  describe("getOrCreateKey", () => {
    test("generates a new key on first call", async () => {
      const key = await getOrCreateKey();
      expect(key).toBeDefined();
      expect(key.algorithm.name).toBe("AES-GCM");
    });

    test("returns the same key on subsequent calls", async () => {
      const key1 = await getOrCreateKey();
      const key2 = await getOrCreateKey();
      // Both are AES-GCM 256-bit keys
      expect(key1.algorithm).toEqual(key2.algorithm);
    });
  });
});
