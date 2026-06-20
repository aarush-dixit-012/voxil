// ── Service Worker ──
import { matchJobs, tailorResume, generateCoverLetter } from "../backend";
import { loadSettings } from "../storage/settings-store";
import { loadResume } from "../storage/resume-store";
import type {
  ChromeMessage, MatchJobsPayload, TailorResumePayload,
  MatchJobsResponse, TailorResumeResponse, ScrapeJobsResponse,
  ContactRecruiterPayload,
} from "../shared/types";

async function handleScrapeJobs(): Promise<ScrapeJobsResponse> { return { jobs: [] }; }

async function handleMatchJobs(payload: MatchJobsPayload): Promise<MatchJobsResponse> {
  const s = await loadSettings();
  if (!s.apiKey) throw new Error("API key not configured.");
  return { results: await matchJobs({ apiKey: s.apiKey, model: s.model }, payload.jobs, payload.resume) };
}

async function handleTailorResume(payload: TailorResumePayload): Promise<TailorResumeResponse> {
  const s = await loadSettings();
  if (!s.apiKey) throw new Error("API key not configured.");
  const [app, cl] = await Promise.all([
    tailorResume({ apiKey: s.apiKey, model: s.model }, payload.job, payload.resume),
    generateCoverLetter({ apiKey: s.apiKey, model: s.model }, payload.job, payload.resume),
  ]);
  return { application: { ...app, coverLetter: cl } };
}

async function handleGetSettings() { return loadSettings(); }
async function handleSaveSettings(p: ChromeMessage) {
  const { saveSettings } = await import("../storage/settings-store");
  await saveSettings(p.payload as any);
  return { success: true };
}
async function handleGetResume() { return loadResume(); }
async function handleSaveResume(p: ChromeMessage) {
  const { saveResume } = await import("../storage/resume-store");
  await saveResume(p.payload as any);
  return { success: true };
}

// ── Contact Recruiter: Open job page + inject LinkedIn messaging helper ──

function waitForTabLoad(tabId: number, timeoutMs = 20000): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { chrome.tabs.onUpdated.removeListener(fn); reject(new Error("timeout")); }, timeoutMs);
    function fn(id: number, info: any) { if (id === tabId && info.status === "complete") { clearTimeout(timer); chrome.tabs.onUpdated.removeListener(fn); resolve(); } }
    chrome.tabs.onUpdated.addListener(fn);
  });
}

async function handleContactRecruiter(payload: ContactRecruiterPayload): Promise<{ success: boolean }> {
  // Open job page in a foreground tab
  const tab = await chrome.tabs.create({ url: payload.jobUrl, active: true });
  if (!tab.id) throw new Error("Failed to create tab");

  try {
    await waitForTabLoad(tab.id);
    await new Promise(r => setTimeout(r, 5000));

    // Scrape for recruiter profile URL
    var recruiterProfileUrl = "";
    var recruiterName = "";
    try {
      var [scrapeResult] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          var profileUrl = "", name = "";
          var allLinks = document.querySelectorAll("a[href*='/in/']");
          for (var i = 0; i < allLinks.length; i++) {
            var href = allLinks[i].getAttribute("href") || "";
            var text = (allLinks[i].textContent || "").trim();
            if (href && text && text.length > 2 && text.length < 60 && !text.includes("View") && !text.includes("profile")) {
              profileUrl = href.startsWith("http") ? href : "https://www.linkedin.com" + href;
              name = text;
              break;
            }
          }
          if (!profileUrl) {
            var posterEl = document.querySelector("[class*='poster'], [class*='hiring'], [class*='posted']");
            if (posterEl) {
              var inLink = posterEl.querySelector("a[href*='/in/']");
              if (inLink) {
                profileUrl = inLink.getAttribute("href") || "";
                if (!profileUrl.startsWith("http")) profileUrl = "https://www.linkedin.com" + profileUrl;
                name = (inLink.textContent || "").trim();
              }
            }
          }
          return JSON.stringify({ profileUrl: profileUrl, name: name });
        },
      });
      if (scrapeResult && scrapeResult.result) {
        var parsed = JSON.parse(scrapeResult.result as string);
        recruiterProfileUrl = parsed.profileUrl || "";
        recruiterName = parsed.name || "";
      }
    } catch (e) {}

    // Load resume for message generation
    const resume = await loadResume();
    const fullName = resume ? resume.fullName : "Candidate";

    // Generate the tailored message
    const settings = await loadSettings();
    const { generateRecruiterEmail } = await import("../backend");
    const email = await generateRecruiterEmail(
      { apiKey: settings.apiKey, model: settings.model },
      payload.job, resume, { name: recruiterName, title: "", email: "" },
    );

    // Inject helper bar
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      args: [email.body, payload.job.title, payload.job.company, fullName, recruiterProfileUrl, recruiterName],
      func: (msgBody: string, jobTitle: string, company: string, candidateName: string, profileUrl: string, recName: string) => {
        var existing = document.getElementById("voxil-msg-helper");
        if (existing) existing.remove();

        var bar = document.createElement("div");
        bar.id = "voxil-msg-helper";
        bar.style.cssText = "position:fixed;bottom:0;left:0;right:0;z-index:999999;background:#1a1a2e;border-top:2px solid #0077b5;padding:12px 20px;display:flex;align-items:center;gap:12px;box-shadow:0 -4px 20px rgba(0,0,0,0.5);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:13px";

        var info = document.createElement("div");
        info.style.cssText = "flex:1;color:#9ca3af;white-space:nowrap;overflow:hidden;text-overflow:ellipsis";
        var recInfo = profileUrl ? " → <strong style='color:#0077b5'>" + (recName || "Recruiter") + "</strong>" : "";
        info.innerHTML = "<strong style='color:#e0e0ff'>" + candidateName + "</strong> &mdash; <strong style='color:#6366f1'>" + jobTitle + "</strong> at <strong style='color:#e0e0ff'>" + company + "</strong>" + recInfo;
        bar.appendChild(info);

        // Copy message button
        var copyBtn = document.createElement("button");
        copyBtn.style.cssText = "background:#6366f1;color:white;border:none;border-radius:6px;padding:8px 16px;font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap";
        copyBtn.textContent = "📋 Copy Message";
        copyBtn.addEventListener("click", function() {
          navigator.clipboard.writeText(msgBody).then(function() {
            copyBtn.textContent = "✅ Copied!";
            copyBtn.style.background = "#10b981";
            setTimeout(function() { copyBtn.textContent = "📋 Copy Message"; copyBtn.style.background = "#6366f1"; }, 2000);
          });
        });
        bar.appendChild(copyBtn);

        // Open LinkedIn profile / message button
        var msgBtn = document.createElement("button");
        msgBtn.style.cssText = "background:#0077b5;color:white;border:none;border-radius:6px;padding:8px 16px;font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap";
        if (profileUrl) {
          msgBtn.textContent = "💬 Message " + (recName || "Recruiter");
          msgBtn.addEventListener("click", function() {
            window.open(profileUrl, "_blank");
          });
        } else {
          msgBtn.textContent = "💬 Open LinkedIn Messages";
          msgBtn.addEventListener("click", function() {
            window.open("https://www.linkedin.com/messaging/", "_blank");
          });
        }
        bar.appendChild(msgBtn);

        // Dismiss
        var dismissBtn = document.createElement("button");
        dismissBtn.style.cssText = "background:transparent;color:#888;border:1px solid #444;border-radius:6px;padding:8px 12px;font-size:13px;cursor:pointer";
        dismissBtn.textContent = "✕";
        dismissBtn.addEventListener("click", function() { bar.remove(); });
        bar.appendChild(dismissBtn);

        document.body.appendChild(bar);
      },
    });

    return { success: true };
  } catch (err) {
    return { success: false };
  }
}

// ── Router ──
export async function routeMessage(message: ChromeMessage): Promise<unknown> {
  switch (message.type) {
    case "SCRAPE_JOBS": return handleScrapeJobs();
    case "MATCH_JOBS": return handleMatchJobs(message.payload as MatchJobsPayload);
    case "TAILOR_RESUME": return handleTailorResume(message.payload as TailorResumePayload);
    case "GET_SETTINGS": return handleGetSettings();
    case "SAVE_SETTINGS": return handleSaveSettings(message);
    case "GET_RESUME": return handleGetResume();
    case "SAVE_RESUME": return handleSaveResume(message);
    case "CONTACT_RECRUITER": return handleContactRecruiter(message.payload as ContactRecruiterPayload);
    default: throw new Error(`Unknown message type: ${message.type}`);
  }
}

// ── Chrome Listener ──
if (typeof chrome !== "undefined" && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((message: ChromeMessage, _sender, sendResponse) => {
    routeMessage(message).then(sendResponse).catch((err: Error) => sendResponse({ error: err.message }));
    return true;
  });
}
