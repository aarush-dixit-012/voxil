# Voxil — Project Overview

Voxil is a Chrome Extension + backend API system that automates the job search workflow. The user provides their resume once, then on any supported job portal (LinkedIn, Indeed), they click the extension to:

1. **Scrape** job listings from the current page
2. **Match** listings against their resume using LangChain semantic similarity
3. **Tailor** their resume and generate a cover letter for each job
4. **Apply** semi-automatically — the extension fills the application form, the user reviews and submits

## Goals

- Reduce job application time from ~30 min per application to ~2 min
- Increase application quality through AI-tailored resumes
- Support pluggable job portal scrapers (start with LinkedIn)
- Keep user data on-device where possible (resume stored encrypted in browser)

## Non-Goals (v1)

- No fully automatic apply (user always reviews before submit)
- No user account system (ephemeral sessions)
- No batch apply across multiple portals in one click
- No mobile support (Chrome desktop only)

## Tech Stack

| Layer | Technology |
|-------|------------|
| Extension | Manifest V3, TypeScript, Bun-bundled |
| Backend | Function-based(not dependent on API, serverless) |
| AI/LLM | LangChain.js (`@langchain/core`, `@langchain/openai`), OpenRouter |
| Storage | chrome.storage.local (extension) |
| Encryption | Web Crypto API (AES-GCM) |

## Repositories

This is a monorepo with two packages:

```
voxil/
├── extension/    # Chrome extension (Manifest V3) and backend
└── context/      # Project docs (this folder)
```

## Current Status

See `progress.md` for detailed progress tracking.
