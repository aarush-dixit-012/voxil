# Voxil -- Progress

## Phase 0 — Project scaffold + types ✅
- Directory structure created
- `manifest.json` (MV3, permissions, content scripts, background)
- `tsconfig.json` (DOM lib, ESNext, chrome types)
- `shared/types.ts` — all shared types + type guards
- `scripts/build.sh` — Bun build pipeline
- Tests: 20/20 passing (type guards, constants)

## Phase 1 — Storage layer ✅
- `storage/resume-store.ts` — AES-GCM encrypt/decrypt via Web Crypto API
- `storage/settings-store.ts` — chrome.storage.local wrapper
- Tests: 12/12 passing (encrypt/decrypt roundtrip, key management, settings CRUD)

## Phase 2 — LangChain backend ✅
- `backend/llm-client.ts` — ChatOpenAI configured for OpenRouter
- `backend/prompts.ts` — PromptTemplate for matching, tailoring, cover letter
- `backend/matcher.ts` — matchJobs() with batching + keyword fallback
- `backend/tailorer.ts` — tailorResume() + generateCoverLetter() with fallbacks
- `backend/index.ts` — re-exports
- Tests: 15/15 passing (prompt formatting, JSON parsing, edge cases)

## Phase 3 — Service worker ✅
- `background/service-worker.ts` — message router for all chrome message types
- Handles: SCRAPE_JOBS, MATCH_JOBS, TAILOR_RESUME, GET/SAVE_SETTINGS, GET/SAVE_RESUME
- Guarded chrome.runtime listener for test compatibility
- Tests: 2/2 passing

## Phase 4 — Content script + apply flow ✅
- `content/content-script.ts` — job extraction, form detection, field filling
- `apply/field-mapper.ts` — label-based field matching with keyword map
- `apply/review-overlay.ts` — dark theme review modal injected into page
- `content/content-style.css` — minimal content styles
- Tests: 10/10 passing (field mapping, label matching, edge cases)

## Phase 5 — Popup UI ✅
- `popup/popup.html` — dark theme HTML structure
- `popup/popup.css` — full dark theme with cards, buttons, loading, toasts
- `popup/popup.ts` — resume management, job scraping, matching, apply flow

## Phase 6 — Settings page ✅
- `settings/settings.html` — options page with API key, model datalist
- `settings/settings.ts` — save/load settings, clear all data

## Phase 7 — Build + integration ✅
- Build script produces clean `dist/` with all entry points
- 4 TS entries bundled: service-worker, content-script, popup, settings
- Static assets: manifest.json, HTML, CSS all copied
- All 59 tests passing

## Known Issues
- Bun JSDOM bug: arrays containing DOM elements report double length (worked around in tests)
- LangChain/OpenAI dependency type errors in node_modules (skipLibCheck handles these)
- Extension icons not created (placeholder paths in manifest)

## Next Steps
- Add placeholder icon files (16, 48, 128px)
- Test loading in chrome://extensions
- LinkedIn DOM selectors may need updating as LinkedIn changes their UI
- Add error handling for rate limits and network failures
- Consider adding Indeed support
