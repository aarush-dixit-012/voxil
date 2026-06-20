// ── Backend Index ──
// Re-exports all backend modules for clean imports.

export { chat, createClient, type LlmConfig } from "./llm-client";
export { matchOneJob, matchJobs } from "./matcher";
export { tailorResume, generateCoverLetter, generateRecruiterEmail } from "./tailorer";
export { MATCH_PROMPT, TAILOR_PROMPT, COVER_LETTER_PROMPT, EMAIL_PROMPT } from "./prompts";
