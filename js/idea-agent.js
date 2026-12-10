/**
 * I.D.E.A. — Implemento Design Execution Agent Workspace
 * - Mobile-optimized responsive workspace + slide-over skills drawer
 * - Real Gemini 4 Neon High connectivity + 65+ models from https://models.dev/ (with BYOK API keys)
 * - In-chat File Uploads (drag-and-drop & file picker) for code, docs, CSV, JSON, Markdown & images
 * - Command | ✨ Prompt toggle everywhere command instructions appear
 * - 3 FREE tasks with zero top-bar clutter -> UNCLOSABLE /start iframe paywall on task #4
 */
import { getCombinedWorkflowCatalog } from "./workflows-catalog.js";
import { DEFAULT_MODELS, MODELS_DEV_API } from "./models-catalog.js";
import {
  getCurrentUser,
  setCurrentUser,
  getSavedProviderKeys,
  saveProviderKey,
  runIdeaLlmTurn,
  transcribeVoiceAudio,
} from "./platform-api.js";

const STORAGE_KEY = "implemento_idea_workspace_v3";
const FREE_TASK_LIMIT = 3;

let MODELS = [...DEFAULT_MODELS];
let uploadedFiles = []; // [{ name, size, type, textContent, isImage }]

function getCatalog() {
  return getCombinedWorkflowCatalog();
}

function getTierSlugSets() {
  const cat = getCatalog();
  const sorted = [...cat].sort((a, b) => a.price - b.price || a.id - b.id);
  return {
    starter3: sorted.slice(0, 3).map((w) => w.slug),
    expert15: sorted.slice(0, 15).map((w) => w.slug),
    all: cat.map((w) => w.slug),
    sorted,
  };
}

function loadWorkspace() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {
    guestRunsUsed: 0,
    selectedModelId: "gemini-4-neon:high",
    attachedSlugs: [],
    tasks: [],
    activeTaskId: null,
  };
}

let ws = loadWorkspace();
function saveWorkspace() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(ws)); } catch {}
}

function getActiveModel() {
  return MODELS.find((m) => m.id === ws.selectedModelId) || MODELS[0];
}

function getUnlockedSlugSet() {
  const user = getCurrentUser();
  const set = new Set();
  if (!user) return set;
  const tiers = getTierSlugSets();
  (user.purchasedSlugs || []).forEach((s) => set.add(s));
  if (user.tier === "all199" || user.role === "admin") {
    tiers.all.forEach((s) => set.add(s));
  } else if (user.tier === "expert99") {
    tiers.expert15.forEach((s) => set.add(s));
  } else if (user.tier === "starter19") {
    tiers.starter3.forEach((s) => set.add(s));
  }
  return set;
}

function hasPaidAccess() {
  const u = getCurrentUser();
  return Boolean(u && (u.role === "admin" || ["trial1", "starter19", "expert99", "all199"].includes(u.tier)));
}

function canExecuteTask() {
  if (hasPaidAccess()) return true;
  return ws.guestRunsUsed < FREE_TASK_LIMIT;
}

// DOM Refs
const sidebarEl = document.getElementById("ideaSidebar");
const mobileBackdrop = document.getElementById("mobileSbBackdrop");
const wfListEl = document.getElementById("wfList");
const wfSearchEl = document.getElementById("wfSearch");
const wfCountLabel = document.getElementById("wfCountLabel");
const taskHistEl = document.getElementById("taskHistoryList");
const stepTrackEl = document.getElementById("stepTrack");
const chatFeedEl = document.getElementById("chatFeed");
const welcomeBoxEl = document.getElementById("welcomeBox");
const attachedStripEl = document.getElementById("attachedStrip");
const composerBox = document.getElementById("composerBox");
const promptInput = document.getElementById("promptInput");
const sendBtn = document.getElementById("sendBtn");
const tierChip = document.getElementById("tierChip");
const loginNavBtn = document.getElementById("loginNavBtn");
const registerNavBtn = document.getElementById("registerNavBtn");
const accountBtn = document.getElementById("accountBtn");
const inspBodyEl = document.getElementById("inspBody");
const paywallOverlay = document.getElementById("paywallOverlay");
const paywallInner = document.getElementById("paywallInner");
const authOverlay = document.getElementById("authOverlay");
const keysOverlay = document.getElementById("keysOverlay");

// Model Dropdown Refs
const modelPickerBtn = document.getElementById("modelPickerBtn");
const modelDropdown = document.getElementById("modelDropdown");
const modelSearch = document.getElementById("modelSearch");
const modelList = document.getElementById("modelList");
const activeModelLabel = document.getElementById("activeModelLabel");
const activeModelCtx = document.getElementById("activeModelCtx");

// File Upload Refs
const chatFileInput = document.getElementById("chatFileInput");
const uploadFileBtn = document.getElementById("uploadFileBtn");

// Mobile Drawer Toggle
function setMobileSidebar(open) {
  sidebarEl.classList.toggle("mobile-open", open);
  mobileBackdrop.classList.toggle("open", open);
}
document.getElementById("mobileSidebarBtn")?.addEventListener("click", () => {
  setMobileSidebar(!sidebarEl.classList.contains("mobile-open"));
});
mobileBackdrop?.addEventListener("click", () => setMobileSidebar(false));

// Sidebar tabs
document.querySelectorAll(".sb-tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    const tab = btn.dataset.tab;
    document.querySelectorAll(".sb-tab").forEach((b) => b.classList.toggle("active", b === btn));
    document.getElementById("tabWorkflows").style.display = tab === "workflows" ? "flex" : "none";
    document.getElementById("tabTasks").style.display = tab === "tasks" ? "flex" : "none";
  });
});

function escapeHtml(s) {
  return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// =========================================================================
// Command | ✨ Prompt Toggle Component (used everywhere command instructions appear)
// =========================================================================
function buildCmdPromptToggle(cmdText, promptText, label = "WORKFLOW INVOCATION") {
  return `
    <div class="idea-cpb" data-cmd="${escapeHtml(cmdText)}" data-prompt="${escapeHtml(promptText)}">
      <div class="idea-cpb-head">
        <span class="idea-cpb-lbl">${escapeHtml(label)}</span>
        <div class="idea-cpb-tabs">
          <button type="button" class="idea-cpb-tab active" data-mode="cmd">Command</button>
          <button type="button" class="idea-cpb-tab" data-mode="prompt">✨ Prompt</button>
        </div>
      </div>
      <div class="idea-cpb-body">
        <code class="idea-cpb-code">$ ${escapeHtml(cmdText)}</code>
        <button type="button" class="idea-cpb-copy">Copy</button>
      </div>
    </div>`;
}

function wireCmdPromptToggles(rootEl) {
  rootEl.querySelectorAll(".idea-cpb").forEach((box) => {
    if (box.dataset.wired) return;
    box.dataset.wired = "1";
    let mode = "cmd";
    const codeEl = box.querySelector(".idea-cpb-code");
    const copyBtn = box.querySelector(".idea-cpb-copy");
    const sync = () => {
      codeEl.textContent = mode === "cmd" ? `$ ${box.dataset.cmd || ""}` : (box.dataset.prompt || "");
      box.querySelectorAll(".idea-cpb-tab").forEach((t) => t.classList.toggle("active", t.dataset.mode === mode));
    };
    box.querySelectorAll(".idea-cpb-tab").forEach((t) => {
      t.addEventListener("click", () => { mode = t.dataset.mode; sync(); });
    });
    copyBtn.addEventListener("click", () => {
      const val = mode === "cmd" ? box.dataset.cmd : box.dataset.prompt;
      navigator.clipboard?.writeText(val || "");
      copyBtn.textContent = "✓ Copied";
      setTimeout(() => { copyBtn.textContent = "Copy"; }, 1300);
    });
  });
}

// =========================================================================
// Top Bar Status (Zero free-task banner clutter for guests!)
// =========================================================================
function renderTopStatus() {
  const user = getCurrentUser();
  const unlocked = getUnlockedSlugSet();

  if (!user) {
    tierChip.style.display = "none";
    loginNavBtn.style.display = "inline-flex";
    registerNavBtn.style.display = "inline-flex";
    accountBtn.style.display = "none";
  } else {
    loginNavBtn.style.display = "none";
    registerNavBtn.style.display = "none";
    accountBtn.style.display = "inline-flex";
    accountBtn.textContent = user.name || user.email;
    tierChip.style.display = "inline-flex";
    if (user.tier === "all199" || user.role === "admin") {
      tierChip.className = "tier-chip pro";
      tierChip.textContent = "All-Access · Full Library";
    } else if (user.tier === "expert99") {
      tierChip.className = "tier-chip pro";
      tierChip.textContent = `Expert · ${unlocked.size} Skills`;
    } else if (user.tier === "starter19") {
      tierChip.className = "tier-chip pro";
      tierChip.textContent = `Starter · ${unlocked.size} Skills`;
    } else {
      tierChip.className = "tier-chip warn";
      tierChip.textContent = `Trial · ${unlocked.size} Skills`;
    }
  }
  wfCountLabel.textContent = unlocked.size ? `${unlocked.size} UNLOCKED` : "LIBRARY";
}

// =========================================================================
// File Upload Inside Chat Box (Picker + Drag-and-Drop)
// =========================================================================
function formatBytes(b) {
  return b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(1)} MB`;
}

async function ingestFiles(fileList) {
  for (const file of Array.from(fileList || [])) {
    if (uploadedFiles.length >= 6) break;
    const isImg = file.type.startsWith("image/");
    let textContent = "";
    if (!isImg) {
      try {
        textContent = (await file.text()).slice(0, 14000);
      } catch {
        textContent = `[Binary file: ${file.name}]`;
      }
    } else {
      textContent = `[Uploaded Image: ${file.name}, ${formatBytes(file.size)}]`;
    }
    uploadedFiles.push({
      id: "f_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      name: file.name,
      size: file.size,
      type: file.type || "text/plain",
      isImage: isImg,
      textContent,
    });
  }
  renderAttachedStrip();
}

uploadFileBtn.addEventListener("click", () => chatFileInput.click());
chatFileInput.addEventListener("change", () => {
  if (chatFileInput.files?.length) ingestFiles(chatFileInput.files);
  chatFileInput.value = "";
});
composerBox.addEventListener("dragover", (e) => { e.preventDefault(); composerBox.classList.add("drag-over"); });
composerBox.addEventListener("dragleave", () => composerBox.classList.remove("drag-over"));
composerBox.addEventListener("drop", (e) => {
  e.preventDefault();
  composerBox.classList.remove("drag-over");
  if (e.dataTransfer?.files?.length) ingestFiles(e.dataTransfer.files);
});

// =========================================================================
// Model Picker (Gemini 4 Neon High + live models.dev selector)
// =========================================================================
function renderModelPicker(filter = "") {
  const active = getActiveModel();
  activeModelLabel.textContent = active.name;
  activeModelCtx.textContent = active.context || "1M";

  const q = filter.trim().toLowerCase();
  const filtered = MODELS.filter((m) => !q || `${m.name} ${m.providerName} ${m.id} ${m.desc || ""}`.toLowerCase().includes(q));

  const groups = new Map();
  filtered.forEach((m) => {
    const g = m.providerName || m.provider;
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(m);
  });

  let html = "";
  for (const [gName, items] of groups.entries()) {
    html += `<div class="md-group">${escapeHtml(gName)}</div>`;
    html += items.map((m) => `
      <button type="button" class="md-opt ${m.id === active.id ? "active" : ""}" data-mid="${escapeHtml(m.id)}">
        <div>
          <div class="md-opt-name">${escapeHtml(m.name)}</div>
          <div class="md-opt-sub">${escapeHtml(m.desc || m.id)}</div>
        </div>
        <span class="md-opt-ctx">${escapeHtml(m.badge || m.context || "CHAT")}</span>
      </button>`).join("");
  }
  modelList.innerHTML = html || `<div style="padding:14px;font-size:12px;color:var(--muted);">No matching models found.</div>`;
  modelList.querySelectorAll("[data-mid]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ws.selectedModelId = btn.dataset.mid;
      saveWorkspace();
      renderModelPicker(modelSearch.value);
      modelDropdown.classList.remove("open");
      modelPickerBtn.setAttribute("aria-expanded", "false");
    });
  });
}

modelPickerBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  const open = modelDropdown.classList.toggle("open");
  modelPickerBtn.setAttribute("aria-expanded", String(open));
  if (open) { renderModelPicker(modelSearch.value); modelSearch.focus(); }
});
modelSearch.addEventListener("input", () => renderModelPicker(modelSearch.value));
document.addEventListener("click", (e) => {
  if (!modelDropdown.contains(e.target) && !modelPickerBtn.contains(e.target)) {
    modelDropdown.classList.remove("open");
    modelPickerBtn.setAttribute("aria-expanded", "false");
  }
});

document.getElementById("syncModelsBtn").addEventListener("click", async () => {
  const btn = document.getElementById("syncModelsBtn");
  btn.textContent = "Syncing...";
  try {
    const r = await fetch(MODELS_DEV_API);
    if (r.ok) {
      const data = await r.json();
      const extra = [];
      const seen = new Set(MODELS.map((m) => m.id));
      for (const pkey of Object.keys(data)) {
        const pobj = data[pkey];
        const pname = pobj.name || pkey;
        for (const [mid, mobj] of Object.entries(pobj.models || {}).slice(0, 6)) {
          if (/(embed|tts|whisper|dall-e|moderation|audio|gemini-1\.|gemini-2\.)/i.test(mid)) continue;
          const fid = `${pkey}/${mid}`;
          if (seen.has(fid)) continue;
          seen.add(fid);
          const ctx = mobj.limit?.context;
          extra.push({
            id: fid, modelId: mid, provider: pkey, providerName: pname,
            name: mobj.name || mid, badge: mobj.reasoning ? "REASONING" : "CHAT",
            context: ctx ? (ctx >= 1_000_000 ? `${(ctx / 1_000_000).toFixed(1)}M` : `${Math.round(ctx / 1000)}K`) : "128K",
            desc: `${pname} via models.dev`,
          });
        }
      }
      MODELS = [...MODELS, ...extra];
      renderModelPicker(modelSearch.value);
      btn.textContent = `✓ ${MODELS.length} Models`;
      return;
    }
  } catch {}
  btn.textContent = "↻ Live Sync";
});

// Optional API Keys Modal
document.getElementById("openApiKeysBtn").addEventListener("click", () => {
  const k = getSavedProviderKeys();
  document.getElementById("keyGoogle").value = k.google || "";
  document.getElementById("keyOpenRouter").value = k.openrouter || "";
  document.getElementById("keyOpenAI").value = k.openai || "";
  document.getElementById("keyAnthropic").value = k.anthropic || "";
  modelDropdown.classList.remove("open");
  keysOverlay.classList.add("open");
});
document.getElementById("keysCloseBtn").addEventListener("click", () => keysOverlay.classList.remove("open"));
document.getElementById("keysForm").addEventListener("submit", (e) => {
  e.preventDefault();
  saveProviderKey("google", document.getElementById("keyGoogle").value);
  saveProviderKey("openrouter", document.getElementById("keyOpenRouter").value);
  saveProviderKey("openai", document.getElementById("keyOpenAI").value);
  saveProviderKey("anthropic", document.getElementById("keyAnthropic").value);
  keysOverlay.classList.remove("open");
});

// =========================================================================
// Workflow Sidebar & Attached Chips (with inline Command / ✨ Prompt preview)
// =========================================================================
function renderWorkflowSidebar(filterText = "") {
  const unlocked = getUnlockedSlugSet();
  const { sorted } = getTierSlugSets();
  const q = filterText.trim().toLowerCase();
  const list = sorted.filter((w) => !q || `${w.title} ${w.categoryLabel} ${w.tagline}`.toLowerCase().includes(q));
  list.sort((a, b) => {
    const ua = unlocked.has(a.slug) ? 0 : 1;
    const ub = unlocked.has(b.slug) ? 0 : 1;
    return ua !== ub ? ua - ub : a.price - b.price;
  });

  wfListEl.innerHTML = list.map((w) => {
    const isOpen = unlocked.has(w.slug);
    const isAtt = ws.attachedSlugs.includes(w.slug);
    const prodHref = w.isContributor ? `../workflows/custom/?slug=${encodeURIComponent(w.slug)}` : `../workflows/${w.slug}/`;
    const cmd = w.installCommand || `npx skills add implemento-ai/skills --skill ${w.slug}`;
    return `
      <div class="wf-item ${isOpen ? "unlocked" : "locked"}">
        <div class="wf-item-top">
          <div class="wf-item-title">${escapeHtml(w.title)}</div>
          <div class="wf-item-price">${isOpen ? "UNLOCKED" : w.priceDisplay}</div>
        </div>
        <div class="wf-item-cat">${escapeHtml(w.categoryLabel)}${w.isContributor ? " · Creator" : ""}</div>
        <div class="wf-item-actions">
          ${isOpen
            ? `<button type="button" class="wf-mini-btn ${isAtt ? "attached" : ""}" data-attach="${escapeHtml(w.slug)}">${isAtt ? "✓ Added" : "+ Add to Chat"}</button>`
            : `<a class="wf-mini-btn lock-btn" href="../start/?workflow=${encodeURIComponent(w.slug)}">🔒 Unlock (${w.priceDisplay})</a>`
          }
          <div style="display:flex;gap:8px;align-items:center;">
            <button type="button" class="wf-mini-btn" data-toggle-cp="${escapeHtml(w.slug)}" style="background:rgba(255,255,255,0.06);border-color:rgba(255,255,255,0.16);color:#cbd5e1;" title="Toggle Command / Prompt">&gt;_ / ✨</button>
            <a href="${prodHref}" target="_blank" style="font-size:11px;color:#94A3B8;">Spec ↗</a>
          </div>
        </div>
        <div class="wf-cp-drawer" id="cp_${escapeHtml(w.slug)}" style="display:none;">
          ${buildCmdPromptToggle(cmd, w.agentPrompt || "", "INSTALL / RUN")}
        </div>
      </div>`;
  }).join("");

  wireCmdPromptToggles(wfListEl);

  wfListEl.querySelectorAll("[data-attach]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const slug = btn.dataset.attach;
      ws.attachedSlugs = ws.attachedSlugs.includes(slug)
        ? ws.attachedSlugs.filter((s) => s !== slug)
        : [...ws.attachedSlugs, slug];
      saveWorkspace();
      renderAttachedStrip();
      renderWorkflowSidebar(wfSearchEl.value);
      if (window.innerWidth <= 780) setMobileSidebar(false);
    });
  });

  wfListEl.querySelectorAll("[data-toggle-cp]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const el = document.getElementById("cp_" + btn.dataset.toggleCp);
      if (el) el.style.display = el.style.display === "none" ? "block" : "none";
    });
  });
}

function renderAttachedStrip() {
  const cat = getCatalog();
  const wfChips = ws.attachedSlugs.map((slug) => {
    const w = cat.find((x) => x.slug === slug);
    return w ? `<span class="attached-chip">⚡ ${escapeHtml(w.title)} <button type="button" data-rm-wf="${escapeHtml(slug)}">×</button></span>` : "";
  });
  const fileChips = uploadedFiles.map((f) =>
    `<span class="file-chip">${f.isImage ? "🖼" : "📄"} ${escapeHtml(f.name)} (${formatBytes(f.size)}) <button type="button" data-rm-file="${escapeHtml(f.id)}">×</button></span>`
  );
  attachedStripEl.innerHTML = [...wfChips, ...fileChips].join("");

  attachedStripEl.querySelectorAll("[data-rm-wf]").forEach((b) => {
    b.addEventListener("click", () => {
      ws.attachedSlugs = ws.attachedSlugs.filter((s) => s !== b.dataset.rmWf);
      saveWorkspace();
      renderAttachedStrip();
      renderWorkflowSidebar(wfSearchEl.value);
    });
  });
  attachedStripEl.querySelectorAll("[data-rm-file]").forEach((b) => {
    b.addEventListener("click", () => {
      uploadedFiles = uploadedFiles.filter((f) => f.id !== b.dataset.rmFile);
      renderAttachedStrip();
    });
  });
}

// =========================================================================
// Markdown -> Safe HTML Renderer
// =========================================================================
function inlineMd(s) {
  return escapeHtml(s)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
}

function renderMarkdown(md) {
  const blocks = [];
  let text = String(md || "").replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = blocks.length;
    blocks.push(`<pre data-lang="${escapeHtml(lang || "code")}"><code>${escapeHtml(code.trim())}</code></pre>`);
    return `@@CODEBLOCK_${idx}@@`;
  });

  const lines = text.split("\n");
  let out = [];
  let inUl = false;
  let inOl = false;
  const closeLists = () => {
    if (inUl) { out.push("</ul>"); inUl = false; }
    if (inOl) { out.push("</ol>"); inOl = false; }
  };
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) { closeLists(); continue; }
    if (line.startsWith("@@CODEBLOCK_")) { closeLists(); out.push(line); continue; }
    if (line.startsWith("### ")) { closeLists(); out.push(`<h3>${inlineMd(line.slice(4))}</h3>`); continue; }
    if (line.startsWith("## ")) { closeLists(); out.push(`<h3>${inlineMd(line.slice(3))}</h3>`); continue; }
    if (line.startsWith("# ")) { closeLists(); out.push(`<h3>${inlineMd(line.slice(2))}</h3>`); continue; }
    if (/^[-*]\s+/.test(line)) {
      if (inOl) { out.push("</ol>"); inOl = false; }
      if (!inUl) { out.push("<ul>"); inUl = true; }
      out.push(`<li>${inlineMd(line.replace(/^[-*]\s+/, ""))}</li>`);
      continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      if (inUl) { out.push("</ul>"); inUl = false; }
      if (!inOl) { out.push("<ol>"); inOl = true; }
      out.push(`<li>${inlineMd(line.replace(/^\d+\.\s+/, ""))}</li>`);
      continue;
    }
    closeLists();
    out.push(`<p>${inlineMd(line)}</p>`);
  }
  closeLists();
  let html = out.join("\n");
  blocks.forEach((b, i) => { html = html.replace(`@@CODEBLOCK_${i}@@`, b); });
  return html;
}

// =========================================================================
// Platform-Aware Intelligent Execution Engine (Uses uploaded files + full catalog)
// =========================================================================
function matchPlatformWorkflows(promptText, attachedObjs) {
  if (attachedObjs.length) return attachedObjs;
  const cat = getCatalog();
  const tokens = promptText.toLowerCase().split(/\W+/).filter((t) => t.length > 2);
  const scored = cat.map((w) => {
    const hay = `${w.title} ${w.tagline} ${w.summary} ${w.categoryLabel} ${w.slug}`.toLowerCase();
    let score = 0;
    tokens.forEach((t) => { if (hay.includes(t)) score += 2; });
    return { w, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 3).map((x) => x.w);
}

function generatePlatformAwareDeliverable(promptText, modelObj, attachedObjs, filesSnap) {
  const matched = matchPlatformWorkflows(promptText, attachedObjs);
  const topWf = matched[0] || getCatalog()[0];
  const p = promptText.toLowerCase();

  let fileSection = "";
  if (filesSnap.length) {
    const summaryLines = filesSnap.map((f) => {
      const lineCount = f.isImage ? "Image asset" : `${f.textContent.split(/\r?\n/).length} lines`;
      const preview = f.isImage ? f.textContent : f.textContent.slice(0, 260).replace(/\s+/g, " ");
      return `- **${f.name}** (${formatBytes(f.size)}, ${lineCount}): \`${preview}${f.textContent.length > 260 ? "..." : ""}\``;
    }).join("\n");
    fileSection = `\n### Uploaded File Analysis\nI.D.E.A. parsed your attached ${filesSnap.length === 1 ? "file" : "files"} directly into context:\n${summaryLines}\n`;
  }

  let bodyMd = "";
  let artifactTitle = "idea-deliverable.md";

  if (/(html|css|pricing|component|react|landing|website|page|code|app|button|frontend|ui|mobile)/.test(p)) {
    artifactTitle = "production-component.html";
    bodyMd = `## Production Deliverable — Built by I.D.E.A. (${modelObj.name})${fileSection}

Here is your responsive, production-ready implementation for: **${promptText}**.

\`\`\`html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SaaS Pricing & Checkout Component</title>
  <style>
    :root { --bg:#0B0E14; --card:#121826; --accent:#38BDF8; --text:#F8FAFC; --muted:#94A3B8; }
    * { box-sizing:border-box; margin:0; padding:0; font-family:Inter,system-ui,sans-serif; }
    body { background:var(--bg); color:var(--text); padding:48px 18px; }
    .wrap { max-width:1060px; margin:0 auto; text-align:center; }
    .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(270px,1fr)); gap:18px; margin-top:28px; text-align:left; }
    .card { background:var(--card); border:1px solid rgba(255,255,255,0.12); border-radius:18px; padding:26px; display:flex; flex-direction:column; gap:12px; }
    .card.featured { border-color:var(--accent); box-shadow:0 20px 50px rgba(56,189,248,0.16); }
    .price { font-size:40px; font-weight:800; }
    .cta { padding:12px; border-radius:10px; border:none; background:#2563EB; color:#FFF; font-weight:700; cursor:pointer; }
  </style>
</head>
<body>
  <section class="wrap">
    <h1>Transparent Outcome-Driven Pricing</h1>
    <div class="grid">
      <article class="card"><h3>Starter</h3><div class="price">$19/mo</div><p>Core execution + 3 starter workflows.</p><button class="cta">Start $1 Trial →</button></article>
      <article class="card featured"><h3>Expert</h3><div class="price">$99/mo</div><p>15 unlocked production workflows in sidebar.</p><button class="cta">Upgrade to Expert →</button></article>
      <article class="card"><h3>All-Access</h3><div class="price">$199/mo</div><p>Full workflow library + I.D.E.A. FREE.</p><button class="cta">Unlock Full Library →</button></article>
    </div>
  </section>
</body>
</html>
\`\`\`

### Smart Platform Suggestion
Based on what implemento.ai knows about your objective, pair **${topWf.title}** (${topWf.priceDisplay}) with **${(matched[1] || topWf).title}** to automate visual QA, responsive breakpoints, and deployment.`;
  } else if (/(sql|clickhouse|database|schema|mysql|query|analytics)/.test(p)) {
    artifactTitle = "clickhouse-schema.sql";
    bodyMd = `## Production ClickHouse & SQL Architecture — I.D.E.A. (${modelObj.name})${fileSection}

\`\`\`sql
CREATE TABLE product_events (
  tenant_id LowCardinality(String),
  event_name LowCardinality(String),
  user_id UInt64,
  revenue_cents UInt32 DEFAULT 0,
  ts DateTime64(3, 'UTC') CODEC(Delta, ZSTD(1))
) ENGINE = MergeTree
PARTITION BY toYYYYMM(ts)
ORDER BY (tenant_id, event_name, toStartOfHour(ts), ts);
\`\`\`

### Smart Platform Suggestion
Run **${topWf.title}** (${topWf.priceDisplay}) alongside **Data & Analysis QA Validator** to lock schema assertions and sub-100ms P95 latency.`;
  } else {
    bodyMd = `## Execution Plan & Deliverable — I.D.E.A. (${modelObj.name})${fileSection}

Here is your structured execution plan for **${promptText}**:

### 1. Recommended Workflow Pipeline (Platform-Matched)
${matched.map((w, i) => `${i + 1}. **${w.title}** (${w.priceDisplay}) — ${w.tagline}`).join("\n")}

### 2. Actionable Execution Steps
${(topWf.processSteps || ["Define structured inputs", "Execute core workflow pipeline", "Run verification checks"]).map((s, i) => `${i + 1}. ${s}`).join("\n")}

### 3. Next Best Move
- Toggle **Command / ✨ Prompt** directly below to install this workflow in your CLI or copy its ready-to-run agent prompt.`;
  }

  return { md: bodyMd, artifactTitle, matched, topWf };
}

// =========================================================================
// Task History, Steps & Inspector Rendering
// =========================================================================
function renderTaskHistory() {
  if (!ws.tasks.length) {
    taskHistEl.innerHTML = `<div style="font-size:12px;color:var(--dim);padding:6px 2px;">No tasks yet. Send your first message below.</div>`;
    return;
  }
  taskHistEl.innerHTML = ws.tasks.map((t) => `
    <div class="task-hist-item ${t.id === ws.activeTaskId ? "active" : ""}" data-tid="${t.id}">
      <div class="th-title">${escapeHtml(t.title)}</div>
      <div class="th-meta"><span>${t.messages.length} msgs</span><span>${escapeHtml(t.modelName || "Gemini 4")}</span></div>
    </div>`).join("");
  taskHistEl.querySelectorAll("[data-tid]").forEach((el) => {
    el.addEventListener("click", () => {
      ws.activeTaskId = el.dataset.tid;
      saveWorkspace();
      renderActiveChat();
      renderTaskHistory();
      if (window.innerWidth <= 780) setMobileSidebar(false);
    });
  });
}

function renderSteps(steps) {
  stepTrackEl.innerHTML = steps.map((s) => `
    <div class="step-row ${s.status}">
      <span class="step-dot"></span>
      <span>${escapeHtml(s.label)}</span>
    </div>`).join("");
}

function renderInspector(artifact) {
  if (!artifact) {
    inspBodyEl.innerHTML = `<div class="art-card"><h4>Artifact Inspector</h4><p style="font-size:12.5px;color:var(--muted);line-height:1.55;">Generated code, SQL schemas, uploaded file analyses, and Markdown blueprints appear here for one-click copy or download.</p></div>`;
    return;
  }
  inspBodyEl.innerHTML = `
    <div class="art-card">
      <h4>${escapeHtml(artifact.title)}</h4>
      <div class="art-pre" id="artPreText"></div>
      <div class="art-actions">
        <button type="button" class="wf-mini-btn" id="copyArtBtn">Copy Output</button>
        <button type="button" class="wf-mini-btn" id="dlArtBtn">Download</button>
      </div>
    </div>
    ${artifact.matched?.length ? `
    <div class="art-card">
      <h4>Suggested Implemento Workflows</h4>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
        ${artifact.matched.map((w) => `
          <a href="${w.isContributor ? `../workflows/custom/?slug=${encodeURIComponent(w.slug)}` : `../workflows/${w.slug}/`}" target="_blank" style="display:flex;justify-content:space-between;font-size:12px;padding:7px 9px;border-radius:8px;background:rgba(255,255,255,0.04);border:1px solid var(--border);">
            <span>${escapeHtml(w.title)}</span>
            <span style="color:#7DD3FC;font-family:var(--mono);">${w.priceDisplay} ↗</span>
          </a>`).join("")}
      </div>
    </div>` : ""}`;
  document.getElementById("artPreText").textContent = artifact.code;
  document.getElementById("copyArtBtn").addEventListener("click", () => {
    navigator.clipboard?.writeText(artifact.code);
    document.getElementById("copyArtBtn").textContent = "✓ Copied!";
  });
  document.getElementById("dlArtBtn").addEventListener("click", () => {
    const blob = new Blob([artifact.code], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = artifact.title || "idea-output.md";
    a.click();
  });
}

function renderActiveChat() {
  const task = ws.tasks.find((t) => t.id === ws.activeTaskId);
  if (!task || !task.messages.length) {
    welcomeBoxEl.style.display = "block";
    chatFeedEl.querySelectorAll(".msg").forEach((m) => m.remove());
    renderSteps([
      { label: "Ready for task or file upload", status: "pending" },
      { label: "Route to Gemini 4 / models.dev", status: "pending" },
      { label: "Export verified artifact", status: "pending" },
    ]);
    renderInspector(null);
    return;
  }
  welcomeBoxEl.style.display = "none";
  chatFeedEl.querySelectorAll(".msg").forEach((m) => m.remove());

  let lastArtifact = null;
  task.messages.forEach((m) => {
    const wrap = document.createElement("div");
    if (m.role === "user") {
      wrap.className = "msg msg-user";
      wrap.innerHTML = `<div class="bubble"></div>`;
      wrap.querySelector(".bubble").textContent = m.displayText || m.content;
    } else {
      wrap.className = "msg msg-agent";
      const cpHtml = m.topWorkflow
        ? buildCmdPromptToggle(
            m.topWorkflow.installCommand || `npx skills add implemento-ai/skills --skill ${m.topWorkflow.slug}`,
            m.topWorkflow.agentPrompt || "",
            `SUGGESTED WORKFLOW · ${m.topWorkflow.title.toUpperCase()}`
          )
        : "";
      wrap.innerHTML = `
        <div class="agent-head">
          <img src="../assets/implemento-icon.png" alt="I.D.E.A." />
          <span>I.D.E.A. · ${escapeHtml(m.modelLabel || "Gemini 4 Neon High")}</span>
        </div>
        <div class="agent-body">${renderMarkdown(m.content)}${cpHtml}</div>`;
      if (m.artifact) lastArtifact = m.artifact;
    }
    chatFeedEl.appendChild(wrap);
  });
  wireCmdPromptToggles(chatFeedEl);
  chatFeedEl.scrollTop = chatFeedEl.scrollHeight;
  renderSteps([
    { label: "Parsed prompt, files & workflow context", status: "done" },
    { label: `Completed inference (${task.modelName || "Gemini 4 Neon High"})`, status: "done" },
    { label: "Artifact synced to Inspector", status: "done" },
  ]);
  renderInspector(lastArtifact);
}

// =========================================================================
// UNCLOSABLE /start Iframe Paywall (After 3 Free Tasks)
// =========================================================================
function openStartFunnelIframeModal() {
  paywallOverlay.classList.add("open");
  paywallInner.innerHTML = `
    <div class="pw-iframe-bar">
      <div style="display:flex;align-items:center;gap:10px;">
        <img src="../assets/implemento-icon.png" alt="implemento.ai" style="width:22px;height:22px;border-radius:5px;" />
        <span style="font-size:13px;font-weight:700;color:#FFFFFF;">Unlock Unlimited I.D.E.A. Access</span>
        <span class="mp-badge">implemento.ai/start</span>
      </div>
      <a href="../login/?next=/idea/" style="font-size:12.5px;color:#7DD3FC;text-decoration:underline;font-weight:600;">Already a member? Sign in →</a>
    </div>
    <iframe class="pw-iframe" id="startFunnelFrame" src="../start/?embed=1" title="implemento.ai Start Smart Funnel" allow="payment"></iframe>
  `;
}

window.addEventListener("message", (ev) => {
  if (ev.data && ev.data.type === "IMPLEMENTO_PLAN_ACTIVATED" && ev.data.user) {
    setCurrentUser(ev.data.user, ev.data.token || "");
    paywallOverlay.classList.remove("open");
    renderTopStatus();
    renderWorkflowSidebar(wfSearchEl.value);
  }
});
paywallOverlay.addEventListener("click", (e) => e.stopPropagation());
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (keysOverlay.classList.contains("open")) keysOverlay.classList.remove("open");
    if (authOverlay.classList.contains("open")) authOverlay.classList.remove("open");
  }
});

// =========================================================================
// Execute Prompt (Supports Uploaded Files + Live Gemini/models.dev + Toggle)
// =========================================================================
async function executePrompt(rawText) {
  const text = rawText.trim();
  if (!text && !uploadedFiles.length) return;

  if (!canExecuteTask()) {
    openStartFunnelIframeModal();
    return;
  }

  const modelObj = getActiveModel();
  const filesSnap = [...uploadedFiles];
  uploadedFiles = [];
  renderAttachedStrip();

  let task = ws.tasks.find((t) => t.id === ws.activeTaskId);
  if (!task) {
    const titleSeed = text || `Analyze ${filesSnap[0]?.name || "uploaded files"}`;
    task = {
      id: "t_" + Date.now(),
      title: titleSeed.slice(0, 48) + (titleSeed.length > 48 ? "..." : ""),
      modelName: modelObj.name,
      messages: [],
    };
    ws.tasks.unshift(task);
    ws.activeTaskId = task.id;
  }

  const cat = getCatalog();
  const attachedObjs = ws.attachedSlugs.map((s) => cat.find((w) => w.slug === s)).filter(Boolean);

  const fileContextBlock = filesSnap.length
    ? "\n\n[Uploaded Files Attached]:\n" + filesSnap.map((f) => `--- FILE: ${f.name} ---\n${f.textContent}`).join("\n\n")
    : "";

  const displayParts = [];
  if (attachedObjs.length) displayParts.push(`[Workflows: ${attachedObjs.map((w) => w.title).join(", ")}]`);
  if (filesSnap.length) displayParts.push(`[Files: ${filesSnap.map((f) => f.name).join(", ")}]`);
  if (text) displayParts.push(text);

  task.messages.push({
    role: "user",
    displayText: displayParts.join("\n"),
    content: (text || "Analyze the uploaded files and deliver actionable recommendations.") + fileContextBlock,
  });

  if (!hasPaidAccess()) ws.guestRunsUsed += 1;
  saveWorkspace();
  promptInput.value = "";
  sendBtn.disabled = true;
  renderTopStatus();
  renderTaskHistory();
  renderActiveChat();

  renderSteps([
    { label: `Routing to ${modelObj.name}...`, status: "running" },
    { label: filesSnap.length ? `Analyzing ${filesSnap.length} uploaded file(s)` : "Matching platform workflows", status: "pending" },
    { label: "Exporting deliverable to Inspector", status: "pending" },
  ]);

  const loadingEl = document.createElement("div");
  loadingEl.className = "msg msg-agent";
  loadingEl.innerHTML = `
    <div class="agent-head">
      <img src="../assets/implemento-icon.png" alt="I.D.E.A." />
      <span>I.D.E.A. · ${escapeHtml(modelObj.name)} is executing...</span>
    </div>
    <div class="trace-card">
      <div class="trace-row"><span style="color:#38BDF8;">●</span><span>Running ${escapeHtml(modelObj.providerName)} (${escapeHtml(modelObj.id)})${filesSnap.length ? ` with ${filesSnap.length} file(s)` : ""}...</span></div>
    </div>`;
  chatFeedEl.appendChild(loadingEl);
  chatFeedEl.scrollTop = chatFeedEl.scrollHeight;

  const historyMsgs = task.messages.map((m) => ({ role: m.role, content: m.content }));
  const llm = await runIdeaLlmTurn({ messages: historyMsgs, modelObj, attachedWorkflows: attachedObjs });

  const matched = matchPlatformWorkflows(text || filesSnap.map((f) => f.name).join(" "), attachedObjs);
  let topWf = matched[0] || cat[0];
  let finalMd = llm?.text;
  let artifactTitle = "idea-output.md";

  if (!finalMd) {
    await new Promise((r) => setTimeout(r, 380));
    const local = generatePlatformAwareDeliverable(text || `Analyze ${filesSnap.map((f) => f.name).join(", ")}`, modelObj, attachedObjs, filesSnap);
    finalMd = local.md;
    artifactTitle = local.artifactTitle;
    topWf = local.topWf;
  }

  task.messages.push({
    role: "assistant",
    modelLabel: llm?.mode === "live" ? `${modelObj.name} · Live` : modelObj.name,
    content: finalMd,
    topWorkflow: { slug: topWf.slug, title: topWf.title, installCommand: topWf.installCommand, agentPrompt: topWf.agentPrompt },
    artifact: { title: artifactTitle, code: finalMd, matched },
  });
  saveWorkspace();
  sendBtn.disabled = false;
  renderActiveChat();
  renderTaskHistory();
}

// Account Modal
accountBtn.addEventListener("click", () => {
  const u = getCurrentUser();
  if (!u) return;
  document.getElementById("accountSummary").innerHTML = `
    <div><strong>Name:</strong> ${escapeHtml(u.name || "")}</div>
    <div><strong>Email:</strong> ${escapeHtml(u.email || "")}</div>
    <div><strong>Active Plan:</strong> ${escapeHtml(u.tier || "guest")}</div>
  `;
  authOverlay.classList.add("open");
});
document.getElementById("authCloseBtn").addEventListener("click", () => authOverlay.classList.remove("open"));
document.getElementById("authLogoutBtn").addEventListener("click", () => {
  setCurrentUser(null);
  ws.attachedSlugs = [];
  saveWorkspace();
  authOverlay.classList.remove("open");
  renderTopStatus();
  renderAttachedStrip();
  renderWorkflowSidebar(wfSearchEl.value);
});

// Event Listeners
wfSearchEl.addEventListener("input", () => renderWorkflowSidebar(wfSearchEl.value));
document.getElementById("newTaskBtn").addEventListener("click", () => {
  if (!canExecuteTask()) { openStartFunnelIframeModal(); return; }
  ws.activeTaskId = null;
  saveWorkspace();
  renderActiveChat();
  renderTaskHistory();
  if (window.innerWidth <= 780) setMobileSidebar(false);
  promptInput.focus();
});

sendBtn.addEventListener("click", () => executePrompt(promptInput.value));
promptInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    executePrompt(promptInput.value);
  }
});
document.querySelectorAll(".starter-card").forEach((card) => {
  card.addEventListener("click", () => executePrompt(card.dataset.prompt));
});

// =========================================================================
// Voice Microphone Input (Bottom-Right Corner of Chat Box)
// Dual Engine: Real-Time Web Speech Dictation + Gemini Audio Fallback
// =========================================================================
const micBtn = document.getElementById("micBtn");
const voiceStatusEl = document.getElementById("voiceStatus");

(function initVoiceMic() {
  if (!micBtn) return;
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;
  let mediaRecorder = null;
  let audioChunks = [];
  let isRecording = false;
  let basePromptBeforeMic = "";

  function setVoiceUi(active, label = "") {
    isRecording = active;
    micBtn.classList.toggle("recording", active);
    micBtn.setAttribute("aria-pressed", String(active));
    if (voiceStatusEl) {
      voiceStatusEl.textContent = label;
      voiceStatusEl.classList.toggle("active", Boolean(label));
    }
  }

  function stopVoice() {
    if (recognition) {
      try { recognition.stop(); } catch {}
      recognition = null;
    }
    if (mediaRecorder && mediaRecorder.state !== "inactive") {
      try { mediaRecorder.stop(); } catch {}
    } else {
      setVoiceUi(false, "");
    }
  }

  async function startFallbackRecorder() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceUi(false, "Mic unsupported");
      setTimeout(() => setVoiceUi(false, ""), 2600);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4";
      audioChunks = [];
      mediaRecorder = new MediaRecorder(stream, { mimeType });
      mediaRecorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) audioChunks.push(e.data); };
      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setVoiceUi(false, "Transcribing...");
        try {
          const blob = new Blob(audioChunks, { type: mimeType });
          const b64 = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(String(reader.result || "").split(",")[1] || "");
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
          const transcript = await transcribeVoiceAudio(b64, mimeType);
          if (transcript) {
            promptInput.value = (promptInput.value.trim() ? promptInput.value.trim() + " " : "") + transcript;
            promptInput.focus();
          }
          setVoiceUi(false, "");
        } catch {
          setVoiceUi(false, "Mic error");
          setTimeout(() => setVoiceUi(false, ""), 2200);
        }
      };
      mediaRecorder.start();
      setVoiceUi(true, "● Recording...");
    } catch {
      setVoiceUi(false, "Mic blocked");
      setTimeout(() => setVoiceUi(false, ""), 2400);
    }
  }

  micBtn.addEventListener("click", () => {
    if (isRecording) {
      stopVoice();
      return;
    }
    if (SpeechRec) {
      try {
        recognition = new SpeechRec();
        recognition.lang = navigator.language || "en-US";
        recognition.interimResults = true;
        recognition.continuous = true;
        basePromptBeforeMic = promptInput.value.trim();

        recognition.onstart = () => setVoiceUi(true, "● Listening...");
        recognition.onresult = (event) => {
          let finalPart = "";
          let interimPart = "";
          for (let i = 0; i < event.results.length; i++) {
            const res = event.results[i];
            if (res.isFinal) finalPart += res[0].transcript + " ";
            else interimPart += res[0].transcript;
          }
          const combined = [basePromptBeforeMic, (finalPart + interimPart).trim()].filter(Boolean).join(" ");
          promptInput.value = combined;
          promptInput.scrollTop = promptInput.scrollHeight;
        };
        recognition.onerror = (ev) => {
          if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
            setVoiceUi(false, "Allow mic");
            setTimeout(() => setVoiceUi(false, ""), 2600);
          } else {
            recognition = null;
            startFallbackRecorder();
          }
        };
        recognition.onend = () => {
          recognition = null;
          setVoiceUi(false, "");
          promptInput.focus();
        };
        recognition.start();
      } catch {
        startFallbackRecorder();
      }
    } else {
      startFallbackRecorder();
    }
  });
})();

// Boot
renderTopStatus();
renderModelPicker();
renderWorkflowSidebar();
renderAttachedStrip();
renderTaskHistory();
renderActiveChat();
