import { describe, test, expect } from "bun:test";
import {
  isResume,
  isJob,
  isSettings,
  DEFAULT_SETTINGS,
  SUGGESTED_MODELS,
  type Resume,
  type Job,
  type Settings,
} from "../shared/types";

// ── isResume ──

describe("isResume", () => {
  const validResume: Resume = {
    fullName: "Aarush",
    email: "a@test.com",
    phone: "555-0100",
    summary: "Engineer",
    skills: ["TypeScript", "React"],
    experience: [
      {
        title: "Dev",
        company: "Co",
        startDate: "2024",
        endDate: null,
        bullets: ["Built things"],
      },
    ],
    education: [
      {
        degree: "BS",
        school: "Uni",
        year: "2025",
      },
    ],
    rawText: "Aarush Engineer",
  };

  test("accepts valid resume", () => {
    expect(isResume(validResume)).toBe(true);
  });

  test("rejects null", () => {
    expect(isResume(null)).toBe(false);
  });

  test("rejects non-object", () => {
    expect(isResume("string")).toBe(false);
  });

  test("rejects missing fullName", () => {
    const { fullName: _f, ...rest } = validResume;
    expect(isResume(rest)).toBe(false);
  });

  test("rejects missing skills array", () => {
    const { skills: _s, ...rest } = validResume;
    expect(isResume(rest)).toBe(false);
  });

  test("rejects missing rawText", () => {
    const { rawText: _r, ...rest } = validResume;
    expect(isResume(rest)).toBe(false);
  });
});

// ── isJob ──

describe("isJob", () => {
  const validJob: Job = {
    id: "1",
    title: "SWE",
    company: "Co",
    location: "Remote",
    description: "Build stuff",
    url: "https://linkedin.com/jobs/1",
  };

  test("accepts valid job", () => {
    expect(isJob(validJob)).toBe(true);
  });

  test("rejects null", () => {
    expect(isJob(null)).toBe(false);
  });

  test("rejects missing title", () => {
    const { title: _t, ...rest } = validJob;
    expect(isJob(rest)).toBe(false);
  });

  test("rejects missing url", () => {
    const { url: _u, ...rest } = validJob;
    expect(isJob(rest)).toBe(false);
  });
});

// ── isSettings ──

describe("isSettings", () => {
  const validSettings: Settings = {
    apiKey: "sk-test",
    model: "openrouter/auto",
    enabled: true,
  };

  test("accepts valid settings", () => {
    expect(isSettings(validSettings)).toBe(true);
  });

  test("rejects null", () => {
    expect(isSettings(null)).toBe(false);
  });

  test("rejects missing enabled", () => {
    const { enabled: _e, ...rest } = validSettings;
    expect(isSettings(rest)).toBe(false);
  });

  test("rejects missing apiKey", () => {
    const { apiKey: _a, ...rest } = validSettings;
    expect(isSettings(rest)).toBe(false);
  });
});

// ── Constants ──

describe("DEFAULT_SETTINGS", () => {
  test("has empty apiKey", () => {
    expect(DEFAULT_SETTINGS.apiKey).toBe("");
  });

  test("has openrouter/auto as default model", () => {
    expect(DEFAULT_SETTINGS.model).toBe("openrouter/auto");
  });

  test("enabled is true", () => {
    expect(DEFAULT_SETTINGS.enabled).toBe(true);
  });
});

describe("SUGGESTED_MODELS", () => {
  test("is non-empty array", () => {
    expect(SUGGESTED_MODELS.length).toBeGreaterThan(0);
  });

  test("includes openrouter/auto", () => {
    expect(SUGGESTED_MODELS).toContain("openrouter/auto");
  });

  test("all entries are strings", () => {
    for (const m of SUGGESTED_MODELS) {
      expect(typeof m).toBe("string");
    }
  });
});
