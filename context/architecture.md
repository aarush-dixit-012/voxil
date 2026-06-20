# Voxil Architecture

## System Overview

Voxil is a Chrome Extension (Manifest V3) with no backend server. All AI logic runs in the browser via the service worker. The user provides their resume once, then on LinkedIn job pages they click the extension to match, tailor, and apply.

```
+----------------------------------------------------------+
|                   Chrome Extension (MV3)                  |
|                                                           |
|  +----------+  +--------------+  +---------------------+  |
|  |  Popup    |  |   Content    |  |   Background        |  |
|  |  UI       |  |   Script     |  |   Service Worker    |  |
|  |           |  |   (page      |  |   (AI backend +     |  |
|  |           |  |    analysis) |  |    message router)  |  |
|  +----------+  +--------------+  +---------------------+  |
|                         |                    |            |
|              chrome.storage.local            |            |
|              (resume, settings, API key)     |            |
|                                              |            |
|                                    OpenRouter API         |
|                                    (HTTPS, fetch)         |
+----------------------------------------------------------+
```

## Extension Structure

```
extension/
+-- manifest.json              # MV3 manifest (v0.2.0)
+-- popup/
|   +-- popup.html             # Extension popup UI
|   +-- popup.ts               # Popup logic (resume, scrape, match, apply)
|   +-- popup.css              # Dark theme styles
+-- content/
|   +-- content-script.ts      # Page analysis, form detection, form filling
+-- apply/
|   +-- field-mapper.ts        # Maps form fields to resume/application data
|   +-- review-overlay.ts      # Injected review modal (dark theme)
+-- background/
|   +-- service-worker.ts      # Message router, delegates to backend/
+-- backend/
|   +-- index.ts               # Pure functions: LLM client, matcher, tailorer
+-- storage/
|   +-- resume-store.ts        # AES-GCM encrypted chrome.storage.local
+-- settings/
|   +-- settings.html          # Options page (API key, model, toggles)
|   +-- settings.ts            # Settings page logic
+-- shared/
|   +-- types.ts               # All shared TypeScript types + message types
+-- scripts/
|   +-- build.sh               # Bun build pipeline -> dist/
+-- assets/
    +-- icons/                 # 16, 48, 128px icons
```

## Message Flow

```
User clicks "Find Jobs" in popup
  -> popup sends SCRAPE_JOBS to content script (active tab)
  -> content script extracts page text, returns to popup
  -> popup sends MATCH_JOBS to service worker
  -> service worker calls backend/matchJobs() -> OpenRouter API
  -> results returned to popup, rendered as job cards

User clicks "Apply to Selected"
  -> popup sends TAILOR_RESUME to service worker
  -> service worker calls backend/tailorResume() -> OpenRouter API
  -> tailored application rendered in popup
  -> popup sends REVIEW_APPLY to content script
  -> content script collects form fields, maps values
  -> review overlay injected into page
  -> user edits/fills remaining fields
  -> user clicks site's submit button manually
```

## Backend Module (extension/backend/index.ts)

All AI logic lives here as pure functions -- no server. Uses LangChain.js for LLM orchestration.

**LLM Client:**
- Uses `@langchain/openai` `ChatOpenAI` with OpenRouter base URL (`https://openrouter.ai/api/v1`)
- `chat()` -- sends messages via LangChain, returns string content
- `jsonChat<T>()` -- uses LangChain `StructuredOutputParser` or `withStructuredOutput` for typed JSON responses
- 60s AbortController timeout
- API key and model name from `chrome.storage.local`
- Prompt templates via `@langchain/core/prompt` `PromptTemplate`

**Job Matching:**
- `extractSkills()` -- combines explicit resume skills + keyword extraction from raw text
- `matchOneJob()` -- LLM scores a single job (0-100) with matched/missing skills
- `matchJobs()` -- batches in groups of 5, sorts by score descending
- Fallback: keyword matching if LLM fails

**Resume Tailoring:**
- `tailorResume()` -- LLM generates professional summary, experience bullets, cover letter, ATS keywords
- Fallback: returns original resume data if LLM fails

## Storage

| Data | Storage | Encryption |
|------|---------|------------|
| Resume | `chrome.storage.local` | AES-GCM (Web Crypto API) |
| API Key | `chrome.storage.local` | Plaintext (needed for fetch) |
| Model Name | `chrome.storage.local` | Plaintext |
| Settings | `chrome.storage.local` | Plaintext |
| Encryption Key | `chrome.storage.local` | Plaintext (exported CryptoKey) |

## Security

- Resume encrypted at rest via AES-GCM (Web Crypto API)
- API communication over HTTPS only (OpenRouter)
- No user accounts -- all data is local
- Minimal permissions: `storage`, `activeTab`, `scripting`
- Host permissions: `linkedin.com`, `openrouter.ai`

## Tech Decisions

| Decision | Choice | Reason |
|----------|--------|--------|
| Extension format | Manifest V3 | Current Chrome standard |
| AI runtime | Service worker (in-browser) + LangChain.js | No server needed, structured LLM orchestration |
| LLM provider | OpenRouter | Multi-model, cost-effective, single API |
| Build tool | Bun build | Bundles TS -> single JS per entry |
| Apply mode | Semi-automated | Avoids anti-bot, user retains control |
| Resume encryption | Web Crypto AES-GCM | Native browser API, no deps |
| No LangChain | LangChain.js via `@langchain/openai` | Structured prompts, output parsers, cleaner LLM integration |
