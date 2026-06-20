// ── Shared Types for Voxil ──
// All type definitions used across extension modules.

// ── Resume ──

export interface Resume {
  fullName: string;
  email: string;
  phone: string;
  summary: string;
  skills: string[];
  experience: ExperienceEntry[];
  education: EducationEntry[];
  rawText: string;
}

export interface ExperienceEntry {
  title: string;
  company: string;
  startDate: string;
  endDate: string | null;
  bullets: string[];
}

export interface EducationEntry {
  degree: string;
  school: string;
  year: string;
}

// ── Job ──

export interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  description: string;
  url: string;
  recruiterName?: string;
  recruiterTitle?: string;
  recruiterEmail?: string;
}

// ── Match ──

export interface MatchResult {
  job: Job;
  score: number; // 0-100
  matchedSkills: string[];
  missingSkills: string[];
  reasoning: string;
}

// ── Tailored Application ──

export interface TailoredApplication {
  jobId: string;
  professionalSummary: string;
  experienceBullets: string[];
  coverLetter: string;
  atsKeywords: string[];
}

// ── Recruiter Email ──

export interface RecruiterInfo {
  name: string;
  title: string;
  email: string;
}

export interface RecruiterEmail {
  to: string;
  subject: string;
  body: string;
  experienceSummary: string;
}

// ── Settings ──

export interface Settings {
  apiKey: string;
  model: string;
  enabled: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  apiKey: "",
  model: "openrouter/auto",
  enabled: true,
};

export const SUGGESTED_MODELS: string[] = [
  "openrouter/auto",
  "anthropic/claude-sonnet-4",
  "anthropic/claude-haiku-4",
  "openai/gpt-4o-mini",
  "openai/gpt-4o",
  "google/gemini-2.0-flash",
  "google/gemini-2.5-flash",
  "meta-llama/llama-3.3-70b-instruct",
  "deepseek/deepseek-chat",
];

// ── Chrome Messages ──
// Messages flow between popup, content script, and service worker.

export type MessageType =
  | "SCRAPE_JOBS"
  | "MATCH_JOBS"
  | "TAILOR_RESUME"
  | "REVIEW_APPLY"
  | "CONTACT_RECRUITER"
  | "GET_SETTINGS"
  | "SAVE_SETTINGS"
  | "GET_RESUME"
  | "SAVE_RESUME";

export interface ChromeMessage<T extends MessageType = MessageType> {
  type: T;
  payload?: unknown;
}

// ── Message Payloads ──

export interface ScrapeJobsPayload {
  tabId: number;
}

export interface MatchJobsPayload {
  jobs: Job[];
  resume: Resume;
}

export interface TailorResumePayload {
  job: Job;
  resume: Resume;
}

export interface ReviewApplyPayload {
  application: TailoredApplication;
  tabId: number;
}

// ── Message Responses ──

export interface ScrapeJobsResponse {
  jobs: Job[];
}

export interface MatchJobsResponse {
  results: MatchResult[];
}

export interface TailorResumeResponse {
  application: TailoredApplication;
}

export interface ReviewApplyResponse {
  success: boolean;
}

// ── Email Payloads ──

export interface EmailGeneratePayload {
  job: Job;
  resume: Resume;
  recruiter: RecruiterInfo;
}

export interface EmailGenerateResponse {
  email: RecruiterEmail;
}

export interface ScrapeRecruiterPayload {
  jobUrl: string;
  job: Job;
  resume: Resume;
}

export interface ScrapeRecruiterResponse {
  recruiter: RecruiterInfo;
  email: RecruiterEmail;
  recruiterProfileUrl: string;
  applyUrl: string;
}

export interface ContactRecruiterPayload {
  jobUrl: string;
  job: Job;
}

// ── Type Guards ──

export function isResume(value: unknown): value is Resume {
  if (typeof value !== "object" || value === null) return false;
  const r = value as Record<string, unknown>;
  return (
    typeof r.fullName === "string" &&
    typeof r.email === "string" &&
    typeof r.summary === "string" &&
    Array.isArray(r.skills) &&
    Array.isArray(r.experience) &&
    Array.isArray(r.education) &&
    typeof r.rawText === "string"
  );
}

export function isJob(value: unknown): value is Job {
  if (typeof value !== "object" || value === null) return false;
  const j = value as Record<string, unknown>;
  return (
    typeof j.id === "string" &&
    typeof j.title === "string" &&
    typeof j.company === "string" &&
    typeof j.description === "string" &&
    typeof j.url === "string"
  );
}

export function isSettings(value: unknown): value is Settings {
  if (typeof value !== "object" || value === null) return false;
  const s = value as Record<string, unknown>;
  return (
    typeof s.apiKey === "string" &&
    typeof s.model === "string" &&
    typeof s.enabled === "boolean"
  );
}
