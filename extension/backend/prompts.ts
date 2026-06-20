// ── Prompt Templates ──
// All LangChain prompt templates for Voxil's AI operations.

import { PromptTemplate } from "@langchain/core/prompts";

// ── Job Matching Prompt ──

export const MATCH_PROMPT = PromptTemplate.fromTemplate(`
You are a job matching assistant. Given a candidate's resume and a job description,
evaluate how well the candidate matches the job.

Candidate Skills: {skills}
Candidate Summary: {summary}
Candidate Experience: {experience}

Job Title: {jobTitle}
Job Company: {jobCompany}
Job Description: {jobDescription}

Respond with a JSON object (no markdown, no code fences):
{{
  "score": <number 0-100>,
  "matchedSkills": ["skill1", "skill2"],
  "missingSkills": ["skill1", "skill2"],
  "reasoning": "<1-2 sentence explanation>"
}}
`);

// ── Resume Tailoring Prompt ──

export const TAILOR_PROMPT = PromptTemplate.fromTemplate(`
You are a resume tailoring expert. Given a candidate's resume and a job description,
generate a tailored application.

Candidate Resume:
{resume}

Job Title: {jobTitle}
Job Company: {jobCompany}
Job Description: {jobDescription}

Respond with a JSON object (no markdown, no code fences):
{{
  "professionalSummary": "<2-3 sentence tailored summary>",
  "experienceBullets": ["bullet1", "bullet2", "bullet3"],
  "atsKeywords": ["keyword1", "keyword2", "keyword3"]
}}
`);

// ── Cover Letter Prompt ──

export const COVER_LETTER_PROMPT = PromptTemplate.fromTemplate(`
You are a professional cover letter writer. Write a concise, genuine cover letter.

Candidate Name: {name}
Candidate Summary: {summary}
Key Skills: {skills}

Job Title: {jobTitle}
Job Company: {jobCompany}
Job Description: {jobDescription}

Write a 3-paragraph cover letter. Be specific, professional, and authentic.
Do not use clichés. Focus on what genuinely connects this candidate to this role.
Return only the cover letter text, no markdown formatting.
`);

// ── Recruiter Email Prompt ──

export const EMAIL_PROMPT = PromptTemplate.fromTemplate(`
You are an expert at writing compelling outreach emails to recruiters.
Write a professional, personalized email from a candidate to a recruiter.

Candidate Name: {name}
Candidate Email: {candidateEmail}
Candidate Phone: {candidatePhone}
Candidate Summary: {summary}
Key Skills: {skills}

Work Experience (show ALL roles):
{experience}

Education:
{education}

Job Title: {jobTitle}
Job Company: {jobCompany}
Job Description: {jobDescription}

Recruiter Name: {recruiterName}
Recruiter Title: {recruiterTitle}

Write a compelling email that:
1. Opens with a personalized hook referencing the specific role
2. Highlights the candidate's most relevant experience and achievements
3. Shows genuine enthusiasm for the company/role
4. Includes a clear call-to-action (request a conversation)
5. Is concise (under 200 words) but impactful
6. Has a professional subject line

Respond with a JSON object (no markdown, no code fences):
{{
  "subject": "<compelling subject line>",
  "body": "<email body with line breaks>"
}}
`);
