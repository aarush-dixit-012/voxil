// ── Content Script ──
// Injected into LinkedIn job pages via manifest.
// Handles review overlay injection and LinkedIn messaging flow.

import type { Job, TailoredApplication, Resume } from "../shared/types";

function generateId(): string {
  return Math.random().toString(36).slice(2, 10);
}

function text(el: HTMLElement | null): string {
  return el?.textContent?.trim() ?? "";
}

function extractJobFromPage(): Job | null {
  const titleEl =
    document.querySelector('[data-test-id="job-title"]') ??
    document.querySelector('[data-testid="job-title"]') ??
    document.querySelector(".job-details-jobs-unified-top-card__job-title") ??
    document.querySelector(".jobs-unified-top-card__job-title") ??
    document.querySelector('[class*="job-title"]') ??
    document.querySelector("main h1") ??
    document.querySelector("h1");

  if (!text(titleEl as HTMLElement | null)) return null;

  const companyEl =
    document.querySelector('[data-test-id="company-name"]') ??
    document.querySelector('[data-testid="company-name"]') ??
    document.querySelector(".job-details-jobs-unified-top-card__company-name") ??
    document.querySelector('[class*="company-name"]') ??
    document.querySelector("a[href*='/company/']");

  const locationEl =
    document.querySelector('[data-test-id="job-location"]') ??
    document.querySelector(".job-details-jobs-unified-top-card__bullet") ??
    document.querySelector('[class*="job-location"]');

  const descEl =
    document.querySelector('[data-testid="job-description"]') ??
    document.querySelector(".jobs-description__content") ??
    document.querySelector("#job-details") ??
    document.querySelector('[class*="job-description"]') ??
    document.querySelector("article");

  return {
    id: generateId(),
    title: text(titleEl as HTMLElement | null),
    company: text(companyEl as HTMLElement | null),
    location: text(locationEl as HTMLElement | null),
    description: text(descEl as HTMLElement | null),
    url: window.location.href,
  };
}

// ── Review Overlay ──

function injectReviewOverlay(
  application: { professionalSummary: string; coverLetter: string },
  job: Job,
  resume: Resume
): void {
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
      "#voxil-review-overlay .voxil-btn{display:block;width:100%;padding:10px 16px;border:none;border-radius:6px;font-size:14px;font-weight:600;cursor:pointer;margin-top:12px}" +
      "#voxil-review-overlay .voxil-btn-primary{background:#0077b5;color:white}" +
      "#voxil-review-overlay .voxil-btn-primary:hover{background:#006097}" +
      "#voxil-review-overlay .voxil-btn-secondary{background:#1e1e3a;color:#9ca3af}" +
      "#voxil-review-overlay .voxil-btn-secondary:hover{background:#2a2a4a;color:#e0e0ff}";
    document.head.appendChild(style);
  }

  var overlay = document.createElement("div");
  overlay.id = "voxil-review-overlay";
  var modal = document.createElement("div");
  modal.className = "voxil-modal";

  // Header
  var header = document.createElement("div");
  header.className = "voxil-header";
  header.innerHTML = '<h2 class="voxil-title">Your Tailored Application</h2><button class="voxil-close" aria-label="Close">&times;</button>';
  modal.appendChild(header);

  // Professional Summary
  if (application.professionalSummary) {
    var s1 = document.createElement("div");
    s1.className = "voxil-section";
    s1.innerHTML = '<div class="voxil-section-title">Professional Summary</div><div class="voxil-text">' + application.professionalSummary.replace(/</g,"&lt;").replace(/>/g,"&gt;") + "</div>";
    modal.appendChild(s1);
  }

  // Cover Letter
  if (application.coverLetter) {
    var s2 = document.createElement("div");
    s2.className = "voxil-section";
    s2.innerHTML = '<div class="voxil-section-title">Cover Letter</div><div class="voxil-text">' + application.coverLetter.replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/\n/g,"<br>") + "</div>";
    modal.appendChild(s2);
  }

  // Contact Recruiter button
  var contactBtn = document.createElement("button");
  contactBtn.className = "voxil-btn voxil-btn-primary";
  contactBtn.textContent = "💬 Contact Recruiter on LinkedIn";
  contactBtn.addEventListener("click", function() {
    overlay.remove();
    // Open job page in new tab via service worker
    chrome.runtime.sendMessage({
      type: "CONTACT_RECRUITER",
      payload: { jobUrl: job.url, job: job },
    });
  });
  modal.appendChild(contactBtn);

  // Done button
  var doneBtn = document.createElement("button");
  doneBtn.className = "voxil-btn voxil-btn-secondary";
  doneBtn.textContent = "Done";
  doneBtn.addEventListener("click", () => overlay.remove());
  modal.appendChild(doneBtn);

  // Close X button
  var closeBtn = header.querySelector(".voxil-close") as HTMLButtonElement;
  closeBtn.addEventListener("click", () => overlay.remove());

  overlay.appendChild(modal);
  document.body.appendChild(overlay);
}

// ── Message Handler ──

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  switch (message.type) {
    case "SCRAPE_JOBS": {
      (async () => {
        var job = extractJobFromPage();
        if (job) {
          sendResponse({ jobs: [job] });
        } else {
          sendResponse({ jobs: [] });
        }
      })();
      return true;
    }

    case "REVIEW_APPLY": {
      var { application, job, resume } = message.payload as {
        application: { professionalSummary: string; coverLetter: string };
        job: Job;
        resume: Resume;
      };
      injectReviewOverlay(application, job, resume);
      sendResponse({ success: true });
      return;
    }
  }
});
