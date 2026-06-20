import { describe, test, expect } from "bun:test";
import { MATCH_PROMPT, TAILOR_PROMPT, COVER_LETTER_PROMPT, EMAIL_PROMPT } from "../backend/prompts";
import type { Job, Resume, MatchResult, TailoredApplication, RecruiterInfo, RecruiterEmail } from "../shared/types";

// ── Sample data for tests ──

const sampleResume: Resume = {
  fullName: "Aarush",
  email: "a@test.com",
  phone: "555-0100",
  summary: "Full-stack engineer",
  skills: ["TypeScript", "React", "Node.js"],
  experience: [
    {
      title: "SWE",
      company: "Co",
      startDate: "2024",
      endDate: null,
      bullets: ["Built apps"],
    },
  ],
  education: [{ degree: "BS", school: "Uni", year: "2025" }],
  rawText: "Aarush engineer",
};

const sampleJob: Job = {
  id: "1",
  title: "Frontend Engineer",
  company: "TechCo",
  location: "Remote",
  description: "Build React apps with TypeScript",
  url: "https://linkedin.com/jobs/1",
};

// ── Prompt Template Tests ──

describe("MATCH_PROMPT", () => {
  test("formats with all inputs", async () => {
    const result = await MATCH_PROMPT.format({
      skills: "TypeScript, React",
      summary: "Engineer",
      experience: "SWE at Co: Built apps",
      jobTitle: "Frontend Dev",
      jobCompany: "TechCo",
      jobDescription: "Build React apps",
    });
    expect(result).toContain("TypeScript, React");
    expect(result).toContain("Frontend Dev");
    expect(result).toContain("TechCo");
    expect(result).toContain("Build React apps");
    expect(result).toContain("JSON object");
  });

  test("includes score field instruction", async () => {
    const result = await MATCH_PROMPT.format({
      skills: "a",
      summary: "b",
      experience: "c",
      jobTitle: "d",
      jobCompany: "e",
      jobDescription: "f",
    });
    expect(result).toContain("score");
    expect(result).toContain("matchedSkills");
    expect(result).toContain("missingSkills");
    expect(result).toContain("reasoning");
  });
});

describe("TAILOR_PROMPT", () => {
  test("formats with resume and job data", async () => {
    const result = await TAILOR_PROMPT.format({
      resume: "Test resume content",
      jobTitle: "Backend Dev",
      jobCompany: "StartupCo",
      jobDescription: "Build APIs",
    });
    expect(result).toContain("Test resume content");
    expect(result).toContain("Backend Dev");
    expect(result).toContain("StartupCo");
  });

  test("includes JSON structure instructions", async () => {
    const result = await TAILOR_PROMPT.format({
      resume: "x",
      jobTitle: "y",
      jobCompany: "z",
      jobDescription: "w",
    });
    expect(result).toContain("professionalSummary");
    expect(result).toContain("experienceBullets");
    expect(result).toContain("atsKeywords");
  });
});

describe("COVER_LETTER_PROMPT", () => {
  test("formats with candidate and job data", async () => {
    const result = await COVER_LETTER_PROMPT.format({
      name: "Aarush",
      summary: "Engineer",
      skills: "TypeScript, React",
      jobTitle: "Frontend Dev",
      jobCompany: "TechCo",
      jobDescription: "Build UIs",
    });
    expect(result).toContain("Aarush");
    expect(result).toContain("TypeScript, React");
    expect(result).toContain("Frontend Dev");
    expect(result).toContain("TechCo");
  });

  test("requests 3-paragraph format", async () => {
    const result = await COVER_LETTER_PROMPT.format({
      name: "x",
      summary: "y",
      skills: "z",
      jobTitle: "a",
      jobCompany: "b",
      jobDescription: "c",
    });
    expect(result).toContain("3-paragraph");
  });
});

// ── JSON Parsing Logic Tests (from matcher.ts internals) ──

describe("match JSON parsing", () => {
  // We test the parsing logic directly since parseMatchJson is not exported.
  // Replicate the logic here for testing.

  function parseMatchJson(text: string, job: Job): MatchResult {
    const cleaned = text.replace(/```(?:json)?\s*/g, "").replace(/```$/g, "").trim();
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(cleaned) as Record<string, unknown>;
    } catch {
      return {
        job,
        score: 0,
        matchedSkills: [],
        missingSkills: [],
        reasoning: "Failed to parse LLM response.",
      };
    }
    return {
      job,
      score: typeof parsed.score === "number" ? Math.max(0, Math.min(100, parsed.score)) : 0,
      matchedSkills: Array.isArray(parsed.matchedSkills) ? parsed.matchedSkills.filter((s): s is string => typeof s === "string") : [],
      missingSkills: Array.isArray(parsed.missingSkills) ? parsed.missingSkills.filter((s): s is string => typeof s === "string") : [],
      reasoning: typeof parsed.reasoning === "string" ? parsed.reasoning : "",
    };
  }

  test("parses valid JSON response", () => {
    const json = '{"score": 85, "matchedSkills": ["TypeScript"], "missingSkills": ["Python"], "reasoning": "Good fit"}';
    const result = parseMatchJson(json, sampleJob);
    expect(result.score).toBe(85);
    expect(result.matchedSkills).toEqual(["TypeScript"]);
    expect(result.missingSkills).toEqual(["Python"]);
    expect(result.reasoning).toBe("Good fit");
  });

  test("parses JSON with markdown code fences", () => {
    const json = '```json\n{"score": 70, "matchedSkills": [], "missingSkills": [], "reasoning": "OK"}\n```';
    const result = parseMatchJson(json, sampleJob);
    expect(result.score).toBe(70);
  });

  test("handles invalid JSON gracefully", () => {
    const result = parseMatchJson("not json", sampleJob);
    expect(result.score).toBe(0);
    expect(result.reasoning).toBe("Failed to parse LLM response.");
  });

  test("clamps score to 0-100 range", () => {
    const high = parseMatchJson('{"score": 150}', sampleJob);
    expect(high.score).toBe(100);
    const low = parseMatchJson('{"score": -10}', sampleJob);
    expect(low.score).toBe(0);
  });

  test("handles missing fields", () => {
    const result = parseMatchJson('{"score": 50}', sampleJob);
    expect(result.score).toBe(50);
    expect(result.matchedSkills).toEqual([]);
    expect(result.missingSkills).toEqual([]);
    expect(result.reasoning).toBe("");
  });

  test("filters non-string skills", () => {
    const result = parseMatchJson('{"matchedSkills": ["TS", 123, null, "React"]}', sampleJob);
    expect(result.matchedSkills).toEqual(["TS", "React"]);
  });
});

// ── Tailor JSON Parsing Tests ──

describe("tailor JSON parsing", () => {
  function parseTailorJson(text: string): Record<string, unknown> {
    const cleaned = text.replace(/```(?:json)?\s*/g, "").replace(/```$/g, "").trim();
    try {
      return JSON.parse(cleaned) as Record<string, unknown>;
    } catch {
      return {};
    }
  }

  test("parses valid tailor response", () => {
    const json = '{"professionalSummary": "Tailored summary", "experienceBullets": ["bullet1"], "atsKeywords": ["TS"]}';
    const result = parseTailorJson(json);
    expect(result.professionalSummary).toBe("Tailored summary");
    expect(result.experienceBullets).toEqual(["bullet1"]);
  });

  test("handles invalid JSON", () => {
    const result = parseTailorJson("not json");
    expect(result).toEqual({});
  });

  test("strips code fences", () => {
    const result = parseTailorJson('```json\n{"professionalSummary": "x"}\n```');
    expect(result.professionalSummary).toBe("x");
  });
});

// ── Email Prompt Tests ──

describe("EMAIL_PROMPT", () => {
  test("formats with all inputs", async () => {
    const result = await EMAIL_PROMPT.format({
      name: "Aarush",
      candidateEmail: "a@test.com",
      candidatePhone: "555-0100",
      summary: "Full-stack engineer",
      skills: "TypeScript, React",
      experience: "SWE at Co (2024 - present)\n  Built apps",
      education: "BS - Uni, 2025",
      jobTitle: "Frontend Engineer",
      jobCompany: "TechCo",
      jobDescription: "Build React apps",
      recruiterName: "Jane Smith",
      recruiterTitle: "Senior Recruiter",
    });
    expect(result).toContain("Aarush");
    expect(result).toContain("a@test.com");
    expect(result).toContain("TypeScript, React");
    expect(result).toContain("Frontend Engineer");
    expect(result).toContain("TechCo");
    expect(result).toContain("Jane Smith");
    expect(result).toContain("Senior Recruiter");
    expect(result).toContain("JSON object");
  });

  test("includes subject and body in response format", async () => {
    const result = await EMAIL_PROMPT.format({
      name: "x", candidateEmail: "y", candidatePhone: "z",
      summary: "a", skills: "b", experience: "c", education: "d",
      jobTitle: "e", jobCompany: "f", jobDescription: "g",
      recruiterName: "h", recruiterTitle: "i",
    });
    expect(result).toContain("subject");
    expect(result).toContain("body");
  });

  test("handles missing recruiter info", async () => {
    const result = await EMAIL_PROMPT.format({
      name: "Aarush", candidateEmail: "a@b.com", candidatePhone: "",
      summary: "Eng", skills: "TS", experience: "Dev", education: "BS",
      jobTitle: "SWE", jobCompany: "Co", jobDescription: "Code",
      recruiterName: "", recruiterTitle: "",
    });
    expect(result).toContain("Aarush");
    expect(result).toContain("SWE");
  });
});

// ── Email JSON Parsing Tests ──

describe("email JSON parsing", () => {
  function parseEmailJson(text: string): { subject?: string; body?: string } {
    const cleaned = text.replace(/```(?:json)?\s*/g, "").replace(/```$/g, "").trim();
    try {
      return JSON.parse(cleaned) as { subject?: string; body?: string };
    } catch {
      return {};
    }
  }

  test("parses valid email response", () => {
    const json = '{"subject": "Interested in SWE role", "body": "Hi Jane,\\n\\nI am excited..."}';
    const result = parseEmailJson(json);
    expect(result.subject).toBe("Interested in SWE role");
    expect(result.body).toBe("Hi Jane,\n\nI am excited...");
  });

  test("parses JSON with code fences", () => {
    const json = '```json\n{"subject": "Test", "body": "Body text"}\n```';
    const result = parseEmailJson(json);
    expect(result.subject).toBe("Test");
    expect(result.body).toBe("Body text");
  });

  test("handles invalid JSON", () => {
    const result = parseEmailJson("not json");
    expect(result).toEqual({});
  });

  test("handles partial response (subject only)", () => {
    const result = parseEmailJson('{"subject": "Hello"}');
    expect(result.subject).toBe("Hello");
    expect(result.body).toBeUndefined();
  });
});

// ── Type Guard Tests for New Types ──

describe("type guards", () => {
  test("isJob accepts job with recruiter fields", async () => {
    const { isJob } = await import("../shared/types");
    const jobWithRecruiter = {
      ...sampleJob,
      recruiterName: "Jane",
      recruiterTitle: "Recruiter",
      recruiterEmail: "jane@co.com",
    };
    expect(isJob(jobWithRecruiter)).toBe(true);
  });

  test("isJob still works without recruiter fields", async () => {
    const { isJob } = await import("../shared/types");
    expect(isJob(sampleJob)).toBe(true);
  });
});
