// ── Resume Tailorer ──
// Pure functions for tailoring a resume and generating cover letters via LangChain.

import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import type { BaseMessage } from "@langchain/core/messages";
import { TAILOR_PROMPT, COVER_LETTER_PROMPT, EMAIL_PROMPT } from "./prompts";
import { chat, type LlmConfig } from "./llm-client";
import type { Job, Resume, TailoredApplication, RecruiterInfo, RecruiterEmail } from "../shared/types";

// ── JSON Parsing for Tailor Response ──

interface RawTailor {
  professionalSummary?: string;
  experienceBullets?: string[];
  atsKeywords?: string[];
}

interface RawCoverLetter {
  content?: string;
}

function parseTailorJson(text: string): RawTailor {
  const cleaned = text.replace(/```(?:json)?\s*/g, "").replace(/```$/g, "").trim();
  try {
    return JSON.parse(cleaned) as RawTailor;
  } catch {
    return {};
  }
}

// ── Format helpers ──

function formatResume(resume: Resume): string {
  const parts = [
    `Name: ${resume.fullName}`,
    `Summary: ${resume.summary}`,
    `Skills: ${resume.skills.join(", ")}`,
    "Experience:",
    ...resume.experience.map((e) => `  - ${e.title} at ${e.company} (${e.startDate} - ${e.endDate ?? "present"}): ${e.bullets.join("; ")}`),
    "Education:",
    ...resume.education.map((e) => `  - ${e.degree}, ${e.school}, ${e.year}`),
  ];
  return parts.join("\n");
}

// ── Public API ──

export async function tailorResume(
  config: LlmConfig,
  job: Job,
  resume: Resume
): Promise<TailoredApplication> {
  try {
    const prompt = await TAILOR_PROMPT.format({
      resume: formatResume(resume),
      jobTitle: job.title,
      jobCompany: job.company,
      jobDescription: job.description,
    });

    const messages: BaseMessage[] = [
      new SystemMessage("You are a precise resume tailoring expert. Always respond with valid JSON only."),
      new HumanMessage(prompt),
    ];

    const response = await chat(config, messages);
    const parsed = parseTailorJson(response);

    return {
      jobId: job.id,
      professionalSummary:
        typeof parsed.professionalSummary === "string"
          ? parsed.professionalSummary
          : resume.summary,
      experienceBullets: Array.isArray(parsed.experienceBullets)
        ? parsed.experienceBullets.filter((b): b is string => typeof b === "string")
        : resume.experience.flatMap((e) => e.bullets),
      coverLetter: "", // Filled by separate call
      atsKeywords: Array.isArray(parsed.atsKeywords)
        ? parsed.atsKeywords.filter((k): k is string => typeof k === "string")
        : [],
    };
  } catch {
    // Fallback: return original data
    return {
      jobId: job.id,
      professionalSummary: resume.summary,
      experienceBullets: resume.experience.flatMap((e) => e.bullets),
      coverLetter: "",
      atsKeywords: resume.skills,
    };
  }
}

export async function generateCoverLetter(
  config: LlmConfig,
  job: Job,
  resume: Resume
): Promise<string> {
  try {
    const prompt = await COVER_LETTER_PROMPT.format({
      name: resume.fullName,
      summary: resume.summary,
      skills: resume.skills.join(", "),
      jobTitle: job.title,
      jobCompany: job.company,
      jobDescription: job.description,
    });

    const messages: BaseMessage[] = [
      new SystemMessage("You are a professional cover letter writer. Return only the cover letter text."),
      new HumanMessage(prompt),
    ];

    return await chat(config, messages);
  } catch {
    return `Dear Hiring Manager,\n\nI am excited to apply for the ${job.title} position at ${job.company}. My background in ${resume.skills.slice(0, 3).join(", ")} aligns well with this role.\n\n${resume.summary}\n\nI look forward to discussing how I can contribute to your team.\n\nBest regards,\n${resume.fullName}`;
  }
}

// ── Recruiter Email Generation ──

interface RawEmail {
  subject?: string;
  body?: string;
}

function parseEmailJson(text: string): RawEmail {
  const cleaned = text.replace(/```(?:json)?\s*/g, "").replace(/```$/g, "").trim();
  try {
    return JSON.parse(cleaned) as RawEmail;
  } catch {
    return {};
  }
}

function formatExperience(resume: Resume): string {
  if (resume.experience.length === 0) {
    return resume.summary;
  }
  return resume.experience
    .map((e) => `${e.title} at ${e.company} (${e.startDate} - ${e.endDate ?? "present"})\n  ${e.bullets.join("\n  ")}`)
    .join("\n\n");
}

function formatEducation(resume: Resume): string {
  if (resume.education.length === 0) {
    return "Not specified";
  }
  return resume.education
    .map((e) => `${e.degree} - ${e.school}, ${e.year}`)
    .join("\n");
}

function buildExperienceSummary(resume: Resume): string {
  const parts = [`Name: ${resume.fullName}`];
  if (resume.email) parts.push(`Email: ${resume.email}`);
  if (resume.phone) parts.push(`Phone: ${resume.phone}`);
  parts.push(`\nProfessional Summary:\n${resume.summary}`);
  parts.push(`\nSkills: ${resume.skills.join(", ")}`);
  parts.push(`\nExperience:\n${formatExperience(resume)}`);
  parts.push(`\nEducation:\n${formatEducation(resume)}`);
  return parts.join("\n");
}

export async function generateRecruiterEmail(
  config: LlmConfig,
  job: Job,
  resume: Resume,
  recruiter: RecruiterInfo
): Promise<RecruiterEmail> {
  try {
    const prompt = await EMAIL_PROMPT.format({
      name: resume.fullName,
      candidateEmail: resume.email || "Not provided",
      candidatePhone: resume.phone || "Not provided",
      summary: resume.summary,
      skills: resume.skills.join(", "),
      experience: formatExperience(resume),
      education: formatEducation(resume),
      jobTitle: job.title,
      jobCompany: job.company,
      jobDescription: job.description,
      recruiterName: recruiter.name || "Hiring Manager",
      recruiterTitle: recruiter.title || "",
    });

    const messages: BaseMessage[] = [
      new SystemMessage("You are an expert at writing compelling recruiter outreach emails. Always respond with valid JSON only."),
      new HumanMessage(prompt),
    ];

    const response = await chat(config, messages);
    const parsed = parseEmailJson(response);

    const experienceSummary = buildExperienceSummary(resume);

    return {
      to: recruiter.email,
      subject: typeof parsed.subject === "string" ? parsed.subject : `Interested in ${job.title} at ${job.company}`,
      body: typeof parsed.body === "string" ? parsed.body : fallbackEmailBody(job, resume),
      experienceSummary,
    };
  } catch {
    const experienceSummary = buildExperienceSummary(resume);
    return {
      to: recruiter.email,
      subject: `Interested in ${job.title} at ${job.company}`,
      body: fallbackEmailBody(job, resume),
      experienceSummary,
    };
  }
}

function fallbackEmailBody(job: Job, resume: Resume): string {
  const expLines = resume.experience.length > 0
    ? resume.experience.map((e) => `- ${e.title} at ${e.company} (${e.startDate} - ${e.endDate ?? "present"})`).join("\n")
    : "";

  return `Dear Hiring Manager,

I am writing to express my strong interest in the ${job.title} position at ${job.company}.

${resume.summary}

Key skills: ${resume.skills.join(", ")}

${expLines ? `Relevant experience:\n${expLines}` : ""}

I would welcome the opportunity to discuss how my background aligns with your team's needs. Please let me know if you have time for a brief conversation.

Best regards,
${resume.fullName}
${resume.email}
${resume.phone}`;
}
