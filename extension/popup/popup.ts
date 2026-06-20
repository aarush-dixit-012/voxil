// ── Popup Logic ──
// Handles user interactions in the extension popup.

import type { Job, MatchResult, Resume } from "../shared/types";
import { DEFAULT_SETTINGS } from "../shared/types";

// ── DOM Helpers ──

function $<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

function getInput(id: string): HTMLInputElement {
  return document.getElementById(id) as HTMLInputElement;
}

function getTextarea(id: string): HTMLTextAreaElement {
  return document.getElementById(id) as HTMLTextAreaElement;
}

function show(el: HTMLElement): void {
  el.classList.remove("hidden");
}

function hide(el: HTMLElement): void {
  el.classList.add("hidden");
}

function toast(message: string, type: "success" | "error" = "success"): void {
  const el = $("toast");
  el.textContent = message;
  el.className = `toast toast-${type}`;
  show(el);
  setTimeout(() => hide(el), 3000);
}

function setLoading(text: string): void {
  $("loading-text").textContent = text;
  show($("loading"));
}

function clearLoading(): void {
  hide($("loading"));
}

// ── State ──

let currentJobs: Job[] = [];
let matchResults: MatchResult[] = [];

// ── API Communication (to service worker) ──

function sendMessage(type: string, payload?: unknown): Promise<unknown> {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ type, payload }, (response: unknown) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      const r = response as { error?: string } | undefined;
      if (r?.error) {
        reject(new Error(r.error));
        return;
      }
      resolve(response);
    });
  });
}

// ── Resume Management ──

async function loadResumeToUI(): Promise<void> {
  try {
    const resume = await sendMessage("GET_RESUME") as Resume | null;
    if (resume) {
      getTextarea("resume-input").value = resume.rawText;
      $("resume-status").textContent = `Loaded: ${resume.fullName}`;
      hide($("settings-prompt"));
    } else {
      $("resume-status").textContent = "No resume loaded";
    }
  } catch {
    $("resume-status").textContent = "Failed to load resume";
  }
}

async function onSaveResume(): Promise<void> {
  const text = getTextarea("resume-input").value.trim();
  if (!text) {
    toast("Please paste your resume text first", "error");
    return;
  }

  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const resume: Resume = {
    fullName: lines[0] || "Candidate",
    email: extractEmail(text) || "",
    phone: extractPhone(text) || "",
    summary: lines.slice(1, 3).join(" "),
    skills: extractSkills(text),
    experience: [],
    education: [],
    rawText: text,
  };

  try {
    await sendMessage("SAVE_RESUME", resume);
    $("resume-status").textContent = `Saved: ${resume.fullName}`;
    toast("Resume saved successfully", "success");
  } catch (err) {
    toast(`Failed to save: ${(err as Error).message}`, "error");
  }
}

async function onClearResume(): Promise<void> {
  getTextarea("resume-input").value = "";
  $("resume-status").textContent = "No resume loaded";
  toast("Resume cleared", "success");
}

function extractEmail(text: string): string {
  const match = text.match(/[\w.-]+@[\w.-]+\.\w+/);
  return match ? match[0] : "";
}

function extractPhone(text: string): string {
  const match = text.match(/[\d\-() ]{7,}/);
  return match ? match[0].trim() : "";
}

function extractSkills(text: string): string[] {
  const skillKeywords = [
    "TypeScript", "JavaScript", "Python", "Java", "Go", "Rust",
    "React", "Vue", "Angular", "Node.js", "Express", "Next.js",
    "PostgreSQL", "MongoDB", "Redis", "Docker", "Kubernetes",
    "AWS", "GCP", "Azure", "GraphQL", "REST", "Git", "CI/CD",
    "Tailwind", "CSS", "HTML", "Swift", "Kotlin", "C++", "C#",
  ];
  const lower = text.toLowerCase();
  return skillKeywords.filter((s) => lower.includes(s.toLowerCase()));
}

// ── Settings Check ──

async function checkSettings(): Promise<void> {
  try {
    const settings = await sendMessage("GET_SETTINGS") as typeof DEFAULT_SETTINGS;
    if (!settings.apiKey) {
      show($("settings-prompt"));
    } else {
      hide($("settings-prompt"));
    }
  } catch {
    show($("settings-prompt"));
  }
}

// ── Wait helper ──

function waitForDOMReady(timeoutMs = 500): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, timeoutMs);
  });
}

// ── Inline scraping via chrome.scripting.executeScript ──

type ScrapeResult = {
  jobs: Job[];
  diagnostics?: {
    foundH1: boolean;
    foundTopCard: boolean;
    foundJobCards: number;
    url: string;
    isLinkedIn: boolean;
    jobLinkCount?: number;
    listItemClasses?: string[];
    resultClasses?: string[];
    bodyTextPreview?: string;
  };
};

// Inline scraping via chrome.scripting.executeScript.
// The scraper function must be fully self-contained: no imports, no types,
// no references to outer scope. Chrome serializes & re-evaluates it in-page.

function scrapeLinkedInJobs(): string {
  console.log("[Voxil scraper] Running on:", window.location.href);
  function text(el: any) {
    return el ? el.textContent.trim() : "";
  }
  function generateId() {
    return Math.random().toString(36).slice(2, 10);
  }

  // ── Step 1: Try listing/search results page ──
  var cardSelectors = [
    "[data-testid='job-card']",
    ".jobs-search-results__list-item",
    "[data-job-id]",
    "[class*='job-card-container']",
    "[class*='job-card']",
    "[class*='job-card-list']",
    "[class*='scaffold-layout__list']",
    "li[class*='job']",
    "div[class*='job-card']",
    "div[class*='search-result']",
    "div[data-job-id]",
    "article",
  ];

  var cards: any = [];
  var matchedSelector = "";
  for (var s = 0; s < cardSelectors.length; s++) {
    var found: any = document.querySelectorAll(cardSelectors[s]);
    if (found.length > 0) {
      cards = found;
      matchedSelector = cardSelectors[s];
      console.log("[Voxil scraper] Matched selector:", cardSelectors[s], "count:", found.length);
      break;
    }
  }

  if (cards.length === 0) {
    // No card containers found. Try a completely different approach:
    // Find all links that point to individual job postings and extract data from their parent elements.
    var jobLinks = document.querySelectorAll("a[href*='/jobs/view/']");
    if (jobLinks.length === 0) {
      jobLinks = document.querySelectorAll("a[href*='/jobs/']:not([href*='/jobs/search']):not([href*='/jobs/home'])");
    }
    console.log("[Voxil scraper] Fallback: found", jobLinks.length, "job links");

    if (jobLinks.length > 0) {
      var fallbackJobs = [];
      var seenFallbackUrls = {};
      for (var li = 0; li < Math.min(jobLinks.length, 25); li++) {
        var link = jobLinks[li];
        var linkHref = link.getAttribute("href") || "";
        if (linkHref.includes("/jobs/search") || linkHref.includes("/jobs/home")) continue;
        var linkUrl = linkHref.startsWith("http") ? linkHref : "https://www.linkedin.com" + linkHref;

        // Deduplicate
        if (seenFallbackUrls[linkUrl]) continue;
        seenFallbackUrls[linkUrl] = true;

        // Get title from the link text or its children
        var linkTitle = "";
        // Try heading elements first
        var linkHeading = link.querySelector("h3, h4, h2");
        if (linkHeading) {
          linkTitle = text(linkHeading);
        }
        // Try strong/span with reasonable length
        if (!linkTitle) {
          var linkStrong = link.querySelector("strong, span[class*='title'], span");
          if (linkStrong) {
            var strongText = text(linkStrong);
            if (strongText.length > 2 && strongText.length < 120) {
              linkTitle = strongText;
            }
          }
        }
        // Fall back to link's own text
        if (!linkTitle) {
          linkTitle = text(link);
        }
        if (!linkTitle || linkTitle.length < 3) continue;

        // Get company from a sibling or parent element
        var linkCompany = "";
        var parent = link.closest("li, div[class], article");
        if (parent) {
          var companyEls = parent.querySelectorAll("[class*='company'], span, div");
          for (var ci = 0; ci < companyEls.length; ci++) {
            var ct = text(companyEls[ci]);
            if (ct && ct !== linkTitle && ct.length > 1 && ct.length < 80) {
              linkCompany = ct;
              break;
            }
          }
        }
        fallbackJobs.push({
          id: generateId(),
          title: linkTitle,
          company: linkCompany || "",
          location: "",
          description: "",
          url: linkUrl,
        });
        console.log("[Voxil scraper] Fallback job:", linkTitle, "|", linkCompany);
      }
      if (fallbackJobs.length > 0) {
        console.log("[Voxil scraper] Found", fallbackJobs.length, "jobs via link fallback");
        return JSON.stringify({ jobs: fallbackJobs });
      }
    }

    // Dump diagnostic: show class names of all list items and major containers
    var listItems = document.querySelectorAll("li, article, [role='listitem']");
    var liClasses = [];
    for (var di = 0; di < Math.min(listItems.length, 15); di++) {
      var dCls = listItems[di].className;
      if (dCls && dCls.length < 100) {
        liClasses.push(dCls);
      }
    }
    // Also show any divs with "result" or "card" in class
    var allEls = document.querySelectorAll("div[class], section[class]");
    var resultClasses = [];
    for (var ri = 0; ri < Math.min(allEls.length, 50); ri++) {
      var rCls = allEls[ri].className;
      if (rCls && rCls.length < 80 && (rCls.includes("result") || rCls.includes("card") || rCls.includes("list") || rCls.includes("item"))) {
        resultClasses.push(rCls);
      }
    }
    var bodySnippet = document.body ? document.body.innerText.substring(0, 300) : "";
    var diag = {
      foundH1: !!document.querySelector("h1"),
      foundTopCard: !!document.querySelector("[class*='top-card']"),
      foundJobCards: 0,
      url: window.location.href,
      isLinkedIn: window.location.hostname.includes("linkedin"),
      jobLinkCount: jobLinks.length,
      listItemClasses: liClasses.slice(0, 10),
      resultClasses: resultClasses.slice(0, 10),
      bodyTextPreview: bodySnippet,
    };
    console.log("[Voxil scraper] No jobs found. Full diagnostics:", JSON.stringify(diag, null, 2));
    return JSON.stringify({ jobs: [], diagnostics: diag });
  }

  console.log("[Voxil scraper] Listing cards found:", cards.length, "via selector:", matchedSelector);

  var jobs = [];
  var seenUrls = {};
  for (var i = 0; i < Math.min(cards.length, 25); i++) {
    var card = cards[i];
    var linkEl = card.querySelector ? card.querySelector("a[href*='/jobs/']") : null;
    if (!linkEl) {
      // Try the card itself if it's a link
      if (card.tagName === "A" && card.getAttribute("href") && card.getAttribute("href").includes("/jobs/")) {
        linkEl = card;
      }
    }
    if (!linkEl) continue;
    var href = linkEl.getAttribute ? linkEl.getAttribute("href") || "" : "";
    // Filter out non-job links (like /jobs/search/)
    if (!href.includes("/jobs/") || href.includes("/jobs/search")) continue;
    var fullUrl = href.startsWith("http") ? href : "https://www.linkedin.com" + href;

    // Deduplicate: skip if we already saw this URL
    if (seenUrls[fullUrl]) continue;
    seenUrls[fullUrl] = true;

    // Extract title — try multiple strategies
    var title = "";
    var titleEl = linkEl.querySelector("h3, h4, [class*='title'], [class*='job-title'], strong, b, span");
    if (titleEl) {
      title = text(titleEl);
    }
    if (!title) {
      // Try any direct text in the link
      var children = linkEl.querySelectorAll("*");
      for (var c = 0; c < children.length; c++) {
        var childText = text(children[c]);
        if (childText.length > 3 && childText.length < 100) {
          title = childText;
          break;
        }
      }
    }
    if (!title) {
      var fullText = text(linkEl);
      if (fullText.length > 4 && fullText.length < 200) {
        var half = fullText.length / 2;
        if (fullText.substring(0, half) === fullText.substring(half)) {
          title = fullText.substring(0, half);
        } else {
          title = fullText;
        }
      }
    }
    if (!title) continue;

    var companyEl = card.querySelector("[class*='company']") || card.querySelector("[class*='company-name']");
    var company = text(companyEl);
    if (!company) {
      var spans = card.querySelectorAll("span, div");
      for (var j = 0; j < spans.length; j++) {
        var s2 = text(spans[j]);
        if (s2 && s2 !== title && s2.length < 80) {
          company = s2;
          break;
        }
      }
    }
    var locEl = card.querySelector("[class*='location']") || card.querySelector("[class*='bullet']");
    var location = text(locEl);
    if (!location) {
      var allSpans = card.querySelectorAll("span, div");
      for (var k = 0; k < allSpans.length; k++) {
        var t = text(allSpans[k]);
        if (t && t !== title && t !== company && (t.includes(",") || t.includes("•") || t.includes("Remote") || t.includes("Hybrid") || t.includes("On-site"))) {
          location = t;
          break;
        }
      }
    }

    jobs.push({ id: generateId(), title: title, company: company || "", location: location || "", description: "", url: fullUrl });
    console.log("[Voxil scraper] Card", i, ":", title, "|", company, "|", location);
  }
  if (jobs.length > 0) {
    console.log("[Voxil scraper] Found", jobs.length, "jobs from listing");
    return JSON.stringify({ jobs: jobs });
  }

  // ── Step 2: Fall back to single job detail page ──
  var singleTitleEl: any =
    document.querySelector('[data-test-id="job-title"]') ||
    document.querySelector('[data-testid="job-title"]') ||
    document.querySelector('[data-test="job-title"]') ||
    document.querySelector(".job-details-jobs-unified-top-card__job-title") ||
    document.querySelector(".jobs-unified-top-card__job-title") ||
    document.querySelector(".jobs-details-top-card__job-title") ||
    document.querySelector("[class*='job-title']") ||
    document.querySelector(".job-details-jobs-unified-top-card h1") ||
    document.querySelector("main h1") ||
    document.querySelector("h1");

  console.log("[Voxil scraper] titleEl found:", !!singleTitleEl, "text:", singleTitleEl ? singleTitleEl.textContent.trim().substring(0, 50) : "none");

  if (!text(singleTitleEl)) {
    var singleDiag = {
      foundH1: !!document.querySelector("h1"),
      foundTopCard: !!document.querySelector("[class*='top-card']") || !!document.querySelector(".job-details-jobs-unified-top-card"),
      foundJobCards: document.querySelectorAll("[data-testid='job-card'], [class*='job-card']").length,
      url: window.location.href,
      isLinkedIn: window.location.hostname.includes("linkedin"),
    };
    console.log("[Voxil scraper] No jobs found. Diagnostics:", JSON.stringify(singleDiag));
    return JSON.stringify({ jobs: [], diagnostics: singleDiag });
  }

  var singleCompanyEl: any =
    document.querySelector('[data-test-id="company-name"]') ||
    document.querySelector('[data-testid="company-name"]') ||
    document.querySelector('[data-test="company-name"]') ||
    document.querySelector(".job-details-jobs-unified-top-card__company-name") ||
    document.querySelector(".jobs-unified-top-card__company-name") ||
    document.querySelector("[class*='company-name']") ||
    document.querySelector(".job-details-jobs-unified-top-card a[href*='/company/']") ||
    document.querySelector("a[href*='/company/']");

  var locationEl =
    document.querySelector('[data-test-id="job-location"]') ||
    document.querySelector('[data-testid="job-location"]') ||
    document.querySelector(".job-details-jobs-unified-top-card__bullet") ||
    document.querySelector(".jobs-unified-top-card__bullet") ||
    document.querySelector("[class*='job-location']") ||
    document.querySelector("[class*='top-card__bullet']");

  var descEl =
    document.querySelector('[data-test-id="job-description"]') ||
    document.querySelector('[data-testid="job-description"]') ||
    document.querySelector(".jobs-description__content") ||
    document.querySelector("#job-details") ||
    document.querySelector("[class*='job-description']") ||
    document.querySelector("[class*='description__content']") ||
    document.querySelector("article");

  // ── Extract recruiter info from job detail page ──
  var recruiterName = "";
  var recruiterTitle = "";
  var recruiterEmail = "";

  // Try to find the "Posted by" or recruiter section
  var posterSelectors = [
    "[class*='poster']",
    "[class*='recruiter']",
    "[class*='hiring-team']",
    "[class*='job-poster']",
    "[class*='jobs-poster']",
    "[data-testid*='poster']",
    "[data-testid*='recruiter']",
  ];
  var posterEl = null;
  for (var p = 0; p < posterSelectors.length; p++) {
    posterEl = document.querySelector(posterSelectors[p]);
    if (posterEl) break;
  }

  if (posterEl) {
    // Try to find name within poster section
    var nameEl = posterEl.querySelector("[class*='name'], [class*='title'], h3, h4, strong, a[href*='/in/']");
    if (nameEl) recruiterName = text(nameEl);
    // Try to find title/role
    var roleEl = posterEl.querySelector("[class*='headline'], [class*='role'], [class*='position'], p, span");
    if (roleEl) recruiterTitle = text(roleEl);
  }

  // Also try: look for "Posted by [Name]" pattern in the page
  if (!recruiterName) {
    var allText = document.body ? document.body.innerText : "";
    var postedByMatch = allText.match(/posted by[:\s]+([A-Z][a-z]+(?:\s[A-Z][a-z]+)+)/i);
    if (postedByMatch) {
      recruiterName = postedByMatch[1].trim();
    }
  }

  // Extract any email from the job description
  var descText = text(descEl);
  var emailMatch = descText.match(/[\w.-]+@[\w.-]+\.\w+/);
  if (emailMatch) {
    recruiterEmail = emailMatch[0];
  }

  // If no direct email, try to infer from company domain
  if (!recruiterEmail && recruiterName) {
    // We'll leave this for the popup to handle with company domain
    console.log("[Voxil scraper] No email found, recruiter name:", recruiterName);
  }

  var job = {
    id: generateId(),
    title: text(singleTitleEl),
    company: text(singleCompanyEl),
    location: text(locationEl),
    description: descText,
    url: window.location.href,
    recruiterName: recruiterName || undefined,
    recruiterTitle: recruiterTitle || undefined,
    recruiterEmail: recruiterEmail || undefined,
  };
  console.log("[Voxil scraper] Single job found:", job.title, "at", job.company, "recruiter:", recruiterName);

  return JSON.stringify({ jobs: [job] });
}

// ── Review Overlay (standalone, for executeScript fallback) ──
// Self-contained: ALL code is inline (no external function calls).
// chrome.scripting.executeScript only serializes the passed function,
// so any helper code must be inside this function body.

function injectReviewOverlayIntoPage(
  application: { professionalSummary: string; coverLetter: string },
  job: any,
  resume: any
): void {
  // ── Review overlay styles + DOM ──
  var existing = document.getElementById("voxil-review-overlay");
  if (existing) existing.remove();
  var STYLE_ID = "voxil-overlay-styles";
  if (!document.getElementById(STYLE_ID)) {
    var style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent =
      "#voxil-review-overlay{position:fixed;inset:0;z-index:999999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.7);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif}" +
      "#voxil-review-overlay .voxil-modal{background:#1a1a2e;border:1px solid #2a2a4a;border-radius:12px;padding:24px;width:520px;max-height:80vh;overflow-y:auto;box-shadow:0 8px 32px rgba(0,0,0,0.5)}" +
      "#voxil-review-overlay .voxil-header{display:flex;justify-content:space-between;align-items:center;margin-bottom:20px}" +
      "#voxil-review-overlay .voxil-title{color:#e0e0ff;font-size:18px;font-weight:600;margin:0}" +
      "#voxil-review-overlay .voxil-close{background:none;border:none;color:#888;font-size:20px;cursor:pointer;padding:4px 8px;border-radius:4px}" +
      "#voxil-review-overlay .voxil-close:hover{color:#e0e0ff;background:#2a2a4a}" +
      "#voxil-review-overlay .voxil-section{margin-top:16px}" +
      "#voxil-review-overlay .voxil-section-title{color:#6366f1;font-size:13px;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:8px}" +
      "#voxil-review-overlay .voxil-text{color:#e0e0ff;font-size:14px;line-height:1.5;white-space:pre-wrap}" +
      "#voxil-review-overlay .voxil-btn{display:block;width:100%;padding:10px 16px;border:none;border-radius:6px;font-size:14px;font-weight:600;cursor:pointer;margin-top:20px;background:#6366f1;color:white}" +
      "#voxil-review-overlay .voxil-btn:hover{background:#5558e6}" +
      "#voxil-review-overlay .voxil-btn-secondary{background:#1e1e3a;color:#9ca3af;margin-top:8px}" +
      "#voxil-review-overlay .voxil-btn-secondary:hover{background:#2a2a4a;color:#e0e0ff}";
    document.head.appendChild(style);
  }
  var overlay = document.createElement("div");
  overlay.id = "voxil-review-overlay";
  var modal = document.createElement("div");
  modal.className = "voxil-modal";
  var header = document.createElement("div");
  header.className = "voxil-header";
  header.innerHTML = '<h2 class="voxil-title">Your Tailored Application</h2><button class="voxil-close" aria-label="Close">&times;</button>';
  modal.appendChild(header);
  if (application.professionalSummary) {
    var s = document.createElement("div"); s.className = "voxil-section";
    s.innerHTML = '<div class="voxil-section-title">Professional Summary</div><div class="voxil-text">' + application.professionalSummary.replace(/</g,"&lt;").replace(/>/g,"&gt;") + "</div>";
    modal.appendChild(s);
  }
  if (application.coverLetter) {
    var s2 = document.createElement("div"); s2.className = "voxil-section";
    s2.innerHTML = '<div class="voxil-section-title">Cover Letter</div><div class="voxil-text">' + application.coverLetter.replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/\n/g,"<br>") + "</div>";
    modal.appendChild(s2);
  }
  // ── Contact Recruiter button (LinkedIn messaging) ──
  var contactBtn = document.createElement("button");
  contactBtn.className = "voxil-btn voxil-btn-secondary";
  contactBtn.textContent = "💬 Contact Recruiter on LinkedIn";
  contactBtn.addEventListener("click", function() {
    overlay.remove();
    chrome.runtime.sendMessage({
      type: "CONTACT_RECRUITER",
      payload: { jobUrl: job.url, job: job },
    });
  });
  modal.appendChild(contactBtn);

  // Close button
  var closeBtn = header.querySelector(".voxil-close");
  if (closeBtn) closeBtn.addEventListener("click", function() { overlay.remove(); });

  // Done button
  var doneBtn = document.createElement("button");
  doneBtn.className = "voxil-btn";
  doneBtn.textContent = "Done";
  doneBtn.addEventListener("click", function() { overlay.remove(); });
  modal.appendChild(doneBtn);

  overlay.appendChild(modal);
  document.body.appendChild(overlay);
}


async function scrapeJobsFromTab(tabId: number): Promise<ScrapeResult> {
  var closeBtn = header.querySelector(".voxil-close");
  if (closeBtn) closeBtn.addEventListener("click", function() { overlay.remove(); });
  var doneBtn = document.createElement("button");
  doneBtn.className = "voxil-btn"; doneBtn.textContent = "Done";
  doneBtn.addEventListener("click", function() { overlay.remove(); });
  modal.appendChild(doneBtn);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
}


async function scrapeJobsFromTab(tabId: number): Promise<ScrapeResult> {
  var results;
  try {
    results = await chrome.scripting.executeScript({
      target: { tabId: tabId },
      func: scrapeLinkedInJobs,
    });
  } catch (err) {
    throw new Error("Script injection failed: " + err.message + ". Make sure you're on linkedin.com with the Voxil extension enabled.");
  }

  if (!results || !results[0] || results[0].result == null) {
    throw new Error("Script returned no result. The page may not be fully loaded yet, or LinkedIn blocked the injection.");
  }

  var raw = results[0].result;
  if (typeof raw === "string") {
    return JSON.parse(raw) as ScrapeResult;
  }

  if (typeof raw === "object") {
    var obj = raw as Record<string, unknown>;
    if (typeof obj.value === "string") {
      return JSON.parse(obj.value) as ScrapeResult;
    }
    if (obj.jobs != null || obj.diagnostics != null) {
      return obj as unknown as ScrapeResult;
    }
  }

  throw new Error("Unexpected script result type: " + typeof raw);
}

async function onScrapeJobs(): Promise<void> {
  setLoading("Finding jobs on page...");

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) {
      throw new Error("No active tab found");
    }

    console.log("[Voxil] Tab found:", tab.id, tab.url);

    const response = await scrapeJobsFromTab(tab.id);
    currentJobs = response?.jobs ?? [];
    console.log("[Voxil] Scraped jobs:", currentJobs.length, "diagnostics:", response?.diagnostics);

    if (currentJobs.length === 0) {
      const diag = response?.diagnostics;
      if (diag) {
        console.log("[Voxil] No jobs found. Diagnostics:", JSON.stringify(diag, null, 2));
        if (diag.listItemClasses && diag.listItemClasses.length > 0) {
          console.log("[Voxil] List item classes:", diag.listItemClasses);
        }
        if (diag.resultClasses && diag.resultClasses.length > 0) {
          console.log("[Voxil] Result/card classes:", diag.resultClasses);
        }
        if (diag.jobLinkCount !== undefined) {
          console.log("[Voxil] Job links found:", diag.jobLinkCount);
        }
      }
      toast("No jobs found. Open your browser console (F12) for debug info, or navigate to linkedin.com/jobs/search/... with results visible.", "error");
      clearLoading();
      return;
    }

    // Match against resume
    setLoading("Matching jobs against your resume...");
    const resume = await sendMessage("GET_RESUME") as Resume | null;
    if (!resume) {
      toast("Save your resume first", "error");
      clearLoading();
      return;
    }

    const matchResponse = await sendMessage("MATCH_JOBS", {
      jobs: currentJobs,
      resume,
    }) as { results: MatchResult[] };

    matchResults = matchResponse?.results ?? [];
    renderJobs(matchResults);
    show($("jobs-section"));
    toast(`Found ${matchResults.length} matches`, "success");
  } catch (err) {
    toast(`Error: ${(err as Error).message}`, "error");
  } finally {
    clearLoading();
  }
}

function renderJobs(results: MatchResult[]): void {
  const container = $("jobs-list");
  container.innerHTML = "";

  for (const result of results) {
    const card = document.createElement("div");
    card.className = "job-card";
    card.innerHTML = `
      <div class="job-title">${escapeHtml(result.job.title)}</div>
      <div class="job-company">${escapeHtml(result.job.company)} · ${escapeHtml(result.job.location)}</div>
      <span class="job-score ${scoreClass(result.score)}">${result.score}% match</span>
      ${result.matchedSkills.length > 0 ? `<div class="job-skills">Matched: ${escapeHtml(result.matchedSkills.join(", "))}</div>` : ""}
    `;
    card.addEventListener("click", () => onApplyJob(result));
    container.appendChild(card);
  }
}

function scoreClass(score: number): string {
  if (score >= 70) return "job-score-high";
  if (score >= 40) return "job-score-mid";
  return "job-score-low";
}

function escapeHtml(text: string): string {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

async function onApplyJob(result: MatchResult): Promise<void> {
  setLoading("Tailoring your application...");

  try {
    const resume = await sendMessage("GET_RESUME") as Resume | null;
    if (!resume) {
      toast("Save your resume first", "error");
      clearLoading();
      return;
    }

    const response = await sendMessage("TAILOR_RESUME", {
      job: result.job,
      resume,
    }) as { application: { professionalSummary: string; coverLetter: string } };

    const application = response.application;

    // Send review overlay data to the active tab.
    // Try content script message first, fall back to executeScript.
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      try {
        await chrome.tabs.sendMessage(tab.id, {
          type: "REVIEW_APPLY",
          payload: { application, job: result.job, resume },
        });
      } catch {
        // Content script not available — inject directly.
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: injectReviewOverlayIntoPage,
          args: [application, result.job, resume],
        });
      }
    }

    toast("Application ready! Review the form on the page.", "success");
  } catch (err) {
    toast(`Error: ${(err as Error).message}`, "error");
  } finally {
    clearLoading();
  }
}

// ── Init ──

document.addEventListener("DOMContentLoaded", () => {
  loadResumeToUI();
  checkSettings();

  $("save-resume").addEventListener("click", onSaveResume);
  $("clear-resume").addEventListener("click", onClearResume);
  $("scrape-jobs").addEventListener("click", onScrapeJobs);
  $("open-settings").addEventListener("click", () => {
    chrome.runtime.openOptionsPage();
  });
});
