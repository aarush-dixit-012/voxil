// ── Job Matcher ──
// Pure functions for matching jobs against a resume via LangChain.

import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import type { BaseMessage } from "@langchain/core/messages";
import { MATCH_PROMPT } from "./prompts";
import { chat, type LlmConfig } from "./llm-client";
import type { Job, MatchResult, Resume } from "../shared/types";

// ── JSON Parsing ──

interface RawMatch {
  score?: number;
  matchedSkills?: string[];
  missingSkills?: string[];
  reasoning?: string;
}

function parseMatchJson(text: string, job: Job): MatchResult {
  // Strip markdown code fences if present
  const cleaned = text.replace(/```(?:json)?\s*/g, "").replace(/```$/g, "").trim();

  let parsed: RawMatch;
  try {
    parsed = JSON.parse(cleaned) as RawMatch;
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

// ── Format helpers ──

function formatExperience(resume: Resume): string {
  return resume.experience
    .map((e) => `${e.title} at ${e.company}: ${e.bullets.join("; ")}`)
    .join(" | ");
}

// ── Public API ──

export async function matchOneJob(
  config: LlmConfig,
  job: Job,
  resume: Resume
): Promise<MatchResult> {
  try {
    const prompt = await MATCH_PROMPT.format({
      skills: resume.skills.join(", "),
      summary: resume.summary,
      experience: formatExperience(resume),
      jobTitle: job.title,
      jobCompany: job.company,
      jobDescription: job.description || job.title,
    });

    const messages: BaseMessage[] = [
      new SystemMessage("You are a precise job matching assistant. Always respond with valid JSON only."),
      new HumanMessage(prompt),
    ];

    const response = await chat(config, messages);
    console.log("[Voxil match] LLM response for", job.title, ":", response.substring(0, 200));
    const result = parseMatchJson(response, job);
    console.log("[Voxil match] Parsed:", result.score, "matched:", result.matchedSkills);
    return result;
  } catch (err) {
    console.log("[Voxil match] LLM failed for", job.title, ":", (err as Error).message);
    // Fallback: keyword matching
    const jobText = `${job.title} ${job.description}`.toLowerCase();
    const matched = resume.skills.filter((s) => jobText.includes(s.toLowerCase()));
    const score = Math.round((matched.length / Math.max(resume.skills.length, 1)) * 100);
    return {
      job,
      score,
      matchedSkills: matched,
      missingSkills: resume.skills.filter((s) => !matched.includes(s)),
      reasoning: "Keyword-based fallback matching.",
    };
  }
}

export async function matchJobs(
  config: LlmConfig,
  jobs: Job[],
  resume: Resume
): Promise<MatchResult[]> {
  const results: MatchResult[] = [];

  // Process in batches of 5 to avoid rate limits
  const BATCH_SIZE = 5;
  for (let i = 0; i < jobs.length; i += BATCH_SIZE) {
    const batch = jobs.slice(i, i + BATCH_SIZE);
    const batchResults = await Promise.all(
      batch.map((job) => matchOneJob(config, job, resume))
    );
    results.push(...batchResults);
  }

  // Sort by score descending
  return results.sort((a, b) => b.score - a.score);
}
