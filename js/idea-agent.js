// I.D.E.A. — Implemento Design Execution Agent Runtime & Smart Funnel Paywall Engine
import { WORKFLOW_CATALOG } from "./workflows-catalog.js";
import { BOOKING_CONFIG } from "./booking-config.js";

const STORAGE_KEY = "implemento_idea_state_v1";

// Compute deterministic sorted workflow unlock tiers by price ascending
const SORTED_BY_PRICE = [...WORKFLOW_CATALOG].sort((a, b) => a.price - b.price || a.id - b.id);
const STARTER_3_SLUGS = SORTED_BY_PRICE.slice(0, 3).map((w) => w.slug);
const EXPERT_15_SLUGS = SORTED_BY_PRICE.slice(0, 15).map((w) => w.slug);
const ALL_49_SLUGS = WORKFLOW_CATALOG.map((w) => w.slug);

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {
    guestRunsUsed: 0,
    user: null, // { name, email, tier: 'trial1' | 'starter19' | 'expert99' | 'all199', purchasedSlugs: [] }
    attachedSlugs: [],
    tasks: [],
    activeTaskId: null,
  };
}

let state = loadState();
function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
}

function getUnlockedSlugSet() {
  const set = new Set();
  if (!state.user) return set;
  const purchased = state.user.purchasedSlugs || [];
  purchased.forEach((s) => set.add(s));
  if (state.user.tier === "all199") {
    ALL_49_SLUGS.forEach((s) => set.add(s));
  } else if (state.user.tier === "expert99") {
    EXPERT_15_SLUGS.forEach((s) => set.add(s));
  } else if (state.user.tier === "starter19") {
    STARTER_3_SLUGS.forEach((s) => set.add(s));
  }
  // Note: tier === 'trial1' gives I.D.E.A. access with 0 bundled workflows (only a la carte purchasedSlugs)
  return set;
}

function canExecuteTask() {
  if (state.user && ["trial1", "starter19", "expert99", "all199"].includes(state.user.tier)) {
    return true;
  }
  return state.guestRunsUsed < 1;
}

// DOM Refs
const wfListEl = document.getElementById("wfList");
const wfSearchEl = document.getElementById("wfSearch");
const wfCountLabel = document.getElementById("wfCountLabel");
const taskHistEl = document.getElementById("taskHistoryList");
const stepTrackEl = document.getElementById("stepTrack");
const chatFeedEl = document.getElementById("chatFeed");
const welcomeBoxEl = document.getElementById("welcomeBox");
const attachedStripEl = document.getElementById("attachedStrip");
const promptInput = document.getElementById("promptInput");
const sendBtn = document.getElementById("sendBtn");
const tierChip = document.getElementById("tierChip");
const accountBtn = document.getElementById("accountBtn");
const inspBodyEl = document.getElementById("inspBody");
const paywallOverlay = document.getElementById("paywallOverlay");
const paywallInner = document.getElementById("paywallInner");
const authOverlay = document.getElementById("authOverlay");

// UI Tab switching in left sidebar
let activeSideTab = "workflows";
document.querySelectorAll(".sb-tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    activeSideTab = btn.dataset.tab;
    document.querySelectorAll(".sb-tab").forEach((b) => b.classList.toggle("active", b === btn));
    document.getElementById("tabWorkflows").style.display = activeSideTab === "workflows" ? "flex" : "none";
    document.getElementById("tabTasks").style.display = activeSideTab === "tasks" ? "flex" : "none";
  });
});

// Mobile sidebar toggle
const mobBtn = document.getElementById("mobileSidebarBtn");
if (mobBtn) {
  mobBtn.addEventListener("click", () => {
    document.getElementById("ideaSidebar").classList.toggle("mobile-open");
  });
}

function renderTopStatus() {
  const unlocked = getUnlockedSlugSet();
  if (!state.user) {
    const left = Math.max(0, 1 - state.guestRunsUsed);
    tierChip.className = left > 0 ? "tier-chip" : "tier-chip warn";
    tierChip.textContent = left > 0 ? "Guest Preview · 1 Free Task Left" : "Free Task Used · Unlock I.D.E.A.";
    accountBtn.textContent = "Sign In / Register";
  } else if (state.user.tier === "all199") {
    tierChip.className = "tier-chip pro";
    tierChip.textContent = "All-Access ($199/mo) · I.D.E.A. FREE · 49/49 Skills";
    accountBtn.textContent = state.user.name || state.user.email;
  } else if (state.user.tier === "expert99") {
    tierChip.className = "tier-chip pro";
    tierChip.textContent = `Expert ($99/mo) · ${unlocked.size}/49 Skills Unlocked`;
    accountBtn.textContent = state.user.name || state.user.email;
  } else if (state.user.tier === "starter19") {
    tierChip.className = "tier-chip pro";
    tierChip.textContent = `Starter ($19/mo) · ${unlocked.size}/49 Skills Unlocked`;
    accountBtn.textContent = state.user.name || state.user.email;
  } else {
    tierChip.className = "tier-chip warn";
    tierChip.textContent = `7-Day Trial ($1) · ${unlocked.size} A La Carte Skills`;
    accountBtn.textContent = state.user.name || state.user.email;
  }
  wfCountLabel.textContent = `${unlocked.size} / ${WORKFLOW_CATALOG.length} UNLOCKED`;
}

function renderWorkflowSidebar(filterText = "") {
  const unlocked = getUnlockedSlugSet();
  const q = filterText.trim().toLowerCase();
  const list = [...SORTED_BY_PRICE].filter((w) => {
    if (!q) return true;
    return w.title.toLowerCase().includes(q) || w.categoryLabel.toLowerCase().includes(q) || w.tagline.toLowerCase().includes(q);
  });

  // Sort unlocked workflows to the very top so members immediately see their runnable skills
  list.sort((a, b) => {
    const ua = unlocked.has(a.slug) ? 0 : 1;
    const ub = unlocked.has(b.slug) ? 0 : 1;
    if (ua !== ub) return ua - ub;
    return a.price - b.price;
  });

  wfListEl.innerHTML = list.map((w) => {
    const isUnlocked = unlocked.has(w.slug);
    const isAttached = state.attachedSlugs.includes(w.slug);
    return `
      <div class="wf-item ${isUnlocked ? "unlocked" : "locked"}">
        <div class="wf-item-top">
          <div class="wf-item-title">${w.title}</div>
          <div class="wf-item-price">${isUnlocked ? "UNLOCKED" : w.priceDisplay}</div>
        </div>
        <div class="wf-item-cat">${w.categoryLabel}</div>
        <div class="wf-item-actions">
          ${isUnlocked
            ? `<button type="button" class="wf-mini-btn ${isAttached ? "attached" : ""}" data-attach="${w.slug}">${isAttached ? "✓ Added to Chat" : "+ Add to Chat"}</button>`
            : `<button type="button" class="wf-mini-btn lock-btn" data-unlock="${w.slug}">🔒 Unlock (${w.priceDisplay})</button>`
          }
          <a href="../workflows/${w.slug}/" target="_blank" style="font-size:11px;color:#94A3B8;">Spec ↗</a>
        </div>
      </div>`;
  }).join("");

  wfListEl.querySelectorAll("[data-attach]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const slug = btn.dataset.attach;
      if (state.attachedSlugs.includes(slug)) {
        state.attachedSlugs = state.attachedSlugs.filter((s) => s !== slug);
      } else {
        state.attachedSlugs.push(slug);
      }
      saveState();
      renderAttachedStrip();
      renderWorkflowSidebar(wfSearchEl.value);
    });
  });

  wfListEl.querySelectorAll("[data-unlock]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const slug = btn.dataset.unlock;
      if (state.user && ["trial1", "starter19", "expert99"].includes(state.user.tier)) {
        openUpgradeModalForWorkflow(slug);
      } else {
        openUnclosablePaywall(true, slug);
      }
    });
  });
}

function renderAttachedStrip() {
  if (!state.attachedSlugs.length) {
    attachedStripEl.innerHTML = "";
    return;
  }
  attachedStripEl.innerHTML = state.attachedSlugs.map((slug) => {
    const w = WORKFLOW_CATALOG.find((x) => x.slug === slug);
    if (!w) return "";
    return `<span class="attached-chip">⚡ ${w.title} <button type="button" data-rm="${slug}" aria-label="Remove">×</button></span>`;
  }).join("");
  attachedStripEl.querySelectorAll("[data-rm]").forEach((b) => {
    b.addEventListener("click", () => {
      state.attachedSlugs = state.attachedSlugs.filter((s) => s !== b.dataset.rm);
      saveState();
      renderAttachedStrip();
      renderWorkflowSidebar(wfSearchEl.value);
    });
  });
}

function renderTaskHistory() {
  if (!state.tasks.length) {
    taskHistEl.innerHTML = `<div style="font-size:12px;color:var(--dim);padding:6px 2px;">No tasks executed yet. Start your first task in the chat console.</div>`;
    return;
  }
  taskHistEl.innerHTML = state.tasks.map((t) => `
    <div class="task-hist-item ${t.id === state.activeTaskId ? "active" : ""}" data-tid="${t.id}">
      <div class="th-title">${t.title}</div>
      <div class="th-meta"><span>${t.messages.length} msgs</span><span>${t.createdAt}</span></div>
    </div>`).join("");
  taskHistEl.querySelectorAll("[data-tid]").forEach((el) => {
    el.addEventListener("click", () => {
      state.activeTaskId = el.dataset.tid;
      saveState();
      renderActiveChat();
      renderTaskHistory();
    });
  });
}

function renderSteps(steps) {
  stepTrackEl.innerHTML = steps.map((s) => `
    <div class="step-row ${s.status}">
      <span class="step-dot"></span>
      <span>${s.label}</span>
    </div>`).join("");
}

function matchRelevantWorkflows(promptText) {
  const p = promptText.toLowerCase();
  const scored = WORKFLOW_CATALOG.map((w) => {
    let score = 0;
    const hay = `${w.title} ${w.tagline} ${w.summary} ${w.categoryLabel} ${w.slug}`.toLowerCase();
    p.split(/\W+/).filter((t) => t.length > 2).forEach((tok) => {
      if (hay.includes(tok)) score += 2;
    });
    if (state.attachedSlugs.includes(w.slug)) score += 12;
    return { w, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 3).map((x) => x.w);
}

function buildIdeaResponse(promptText, attachedWorkflows) {
  const matched = attachedWorkflows.length ? attachedWorkflows : matchRelevantWorkflows(promptText);
  const primary = matched[0] || WORKFLOW_CATALOG[0];
  const secondary = matched[1] || WORKFLOW_CATALOG[1];
  const pLower = promptText.toLowerCase();

  let domainHeading = "Execution Architecture & Action Plan";
  let artifactCode = "";

  if (pLower.includes("blog") || pLower.includes("seo") || pLower.includes("aeo") || pLower.includes("geo")) {
    domainHeading = "SEO / AEO / GEO Content Architecture";
    artifactCode = `# I.D.E.A. SEO + AEO + GEO Execution Blueprint\nTarget Request: ${promptText}\nPrimary Workflows: ${matched.map((m) => m.title).join(", ")}\n\n## 1. Quick Answer Block (AI Citation Layer)\n- Lead with 4 self-contained 1-2 sentence claims with concrete figures.\n- Include a clean 3-column 'At a glance: a comparison' matrix.\n- Embed Article + VideoObject + FAQPage JSON-LD schema.\n\n## 2. Production Sequence\n1. Run Content Gap Analysis & Competitor Keyword Audit.\n2. Draft practitioner-grade copy (zero em-dashes, short 3-4 line paragraphs).\n3. Generate a 25-second 3D cinematic briefing video for the article header.\n4. Publish with 5 People Also Ask FAQs and internal links to Implemento workflows.`;
  } else if (pLower.includes("product page") || pLower.includes("landing") || pLower.includes("website") || pLower.includes("convert")) {
    domainHeading = "13-Section Conversion Architecture Blueprint";
    artifactCode = `# I.D.E.A. Conversion Product Page Spec\nTarget Request: ${promptText}\nPrimary Workflows: ${matched.map((m) => m.title).join(", ")}\n\n## 13 High-Converting Sections\n01. Promise-Outcome Hero + Above-Fold Proof Bar\n02. Problem Agitation & Cost of Inaction\n03. Solution Mechanism (3-Step Visual Breakdown)\n04. Live Interactive Deliverable Preview\n05. Us vs. Traditional Agencies Comparison Matrix\n06. Social Proof & Verified Metrics Strip\n07. Included Files & Technical Specification\n08. Step-by-Step Setup & Portability Guide\n09. Tiered Offer Stack + Risk Reversal\n10. Objection-Busting FAQ Accordion\n11. Final Conversion CTA Banner`;
  } else if (pLower.includes("video") || pLower.includes("3d") || pLower.includes("explainer")) {
    domainHeading = "1080p 30fps 3D Video Pipeline Execution Plan";
    artifactCode = `# I.D.E.A. 3D Video Production Spec\nTarget Request: ${promptText}\nPrimary Workflows: ${matched.map((m) => m.title).join(", ")}\n\n## Deterministic Render Stages\n1. Brand Intelligence Extraction: Crawl target URL for palette, proof, and ICP pain.\n2. 6-Scene Conversion Script: Hook -> Problem -> Solution -> UI Proof -> Impact -> CTA.\n3. Neural Voiceover + -14 LUFS Mastering with WordBoundary synced captions.\n4. Frame-exact 1920x1080 30fps capture + H.264 (+faststart) MP4 encoding.\n5. Standalone fullscreen player deployment with instant MP4 download.`;
  } else if (pLower.includes("clickhouse") || pLower.includes("ml") || pLower.includes("data") || pLower.includes("scrape")) {
    domainHeading = "Data, ML & Cloud Infrastructure Blueprint";
    artifactCode = `# I.D.E.A. Production Data & ML Spec\nTarget Request: ${promptText}\nPrimary Workflows: ${matched.map((m) => m.title).join(", ")}\n\n## Architecture Guardrails\n1. Ingestion Validation: Strict schema, null-rate, and drift assertions before training.\n2. Storage Optimization: Cardinality-ordered MergeTree keys + ZSTD compression.\n3. Reproducible Training: MLflow experiment logging + leak-proof cross-validation.\n4. Automated Verification: Sub-100ms P95 benchmark + rollback artifact signing.`;
  } else {
    artifactCode = `# I.D.E.A. Execution Deliverable\nObjective: ${promptText}\nApplied Implemento Workflows: ${matched.map((m) => m.title).join(", ")}\n\n## Phase 1 — Scope & Constraints\n- Convert high-level goal into deterministic, testable milestones.\n- Align inputs with ${primary.title} (${primary.priceDisplay}) specifications.\n\n## Phase 2 — Implementation Steps\n${(primary.processSteps || []).map((s, i) => `${i + 1}. ${s}`).join("\n")}\n\n## Phase 3 — Quality Assurance & Shipping\n- Validate all outputs against edge-case checklists before handoff.\n- Export clean, portable assets ready for immediate production deployment.`;
  }

  const unlocked = getUnlockedSlugSet();
  const wfListHtml = matched.map((w) => {
    const isOpen = unlocked.has(w.slug);
    return `<li><strong>${w.title}</strong> (${w.priceDisplay}) — ${w.tagline} <code>${isOpen ? "Unlocked in Sidebar" : "Available in Marketplace"}</code></li>`;
  }).join("");

  const html = `
    <h3>${domainHeading}</h3>
    <p>I.D.E.A. analyzed your objective and mapped a deterministic execution path using Implemento AI workflow infrastructure.</p>
    <h3>Recommended Workflow Pipeline</h3>
    <ul>${wfListHtml}</ul>
    <h3>Step-by-Step Execution Blueprint</h3>
    <ol>
      ${(primary.processSteps || ["Define structured scope", "Execute core workflow modules", "Run verification checks"]).map((st) => `<li>${st}</li>`).join("")}
      <li>Cross-verify final deliverables using <strong>${secondary.title}</strong> standards and export directly from the Artifact Inspector on the right.</li>
    </ol>
    <p><strong>Ready-to-Run Workflow Command:</strong></p>
    <pre>${primary.agentPrompt}</pre>
  `;

  return { html, artifactTitle: `${domainHeading} (.md)`, artifactCode, matched };
}

function renderInspector(artifact) {
  if (!artifact) {
    inspBodyEl.innerHTML = `<div class="art-card"><h4>Workspace Artifact Inspector</h4><p style="font-size:12.5px;color:var(--muted);line-height:1.55;">Every blueprint, script, code scaffold, and workflow specification generated by I.D.E.A. appears here for one-click copy or Markdown export.</p></div>`;
    return;
  }
  inspBodyEl.innerHTML = `
    <div class="art-card">
      <h4>${artifact.title}</h4>
      <div class="art-pre" id="artPreText"></div>
      <div class="art-actions">
        <button type="button" class="wf-mini-btn" id="copyArtBtn">Copy Markdown</button>
        <button type="button" class="wf-mini-btn" id="dlArtBtn">Download .md</button>
      </div>
    </div>
    <div class="art-card">
      <h4>Matched Implemento Workflows</h4>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
        ${(artifact.matched || []).map((w) => `
          <a href="../workflows/${w.slug}/" target="_blank" style="display:flex;justify-content:space-between;font-size:12px;padding:7px 9px;border-radius:8px;background:rgba(255,255,255,0.04);border:1px solid var(--border);">
            <span>${w.title}</span>
            <span style="color:#7DD3FC;font-family:var(--mono);">${w.priceDisplay} ↗</span>
          </a>`).join("")}
      </div>
    </div>
  `;
  document.getElementById("artPreText").textContent = artifact.code;
  document.getElementById("copyArtBtn").addEventListener("click", () => {
    navigator.clipboard?.writeText(artifact.code);
    document.getElementById("copyArtBtn").textContent = "✓ Copied!";
  });
  document.getElementById("dlArtBtn").addEventListener("click", () => {
    const blob = new Blob([artifact.code], { type: "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "idea-execution-blueprint.md";
    a.click();
  });
}

function renderActiveChat() {
  const task = state.tasks.find((t) => t.id === state.activeTaskId);
  if (!task || !task.messages.length) {
    welcomeBoxEl.style.display = "block";
    chatFeedEl.querySelectorAll(".msg").forEach((m) => m.remove());
    renderSteps([
      { label: "Await task prompt or attached workflow", status: "pending" },
      { label: "Map optimal Implemento skill pipeline", status: "pending" },
      { label: "Generate verified execution artifact", status: "pending" },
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
      wrap.querySelector(".bubble").textContent = m.text;
    } else {
      wrap.className = "msg msg-agent";
      wrap.innerHTML = `
        <div class="agent-head">
          <img src="../assets/implemento-icon.png" alt="I.D.E.A." />
          <span>I.D.E.A. · Implemento Design Execution Agent</span>
        </div>
        <div class="trace-card">
          ${(m.traces || []).map((tr) => `<div class="trace-row"><span class="trace-ok">✓</span><span>${tr}</span></div>`).join("")}
        </div>
        <div class="agent-body">${m.html}</div>`;
      if (m.artifact) lastArtifact = m.artifact;
    }
    chatFeedEl.appendChild(wrap);
  });
  chatFeedEl.scrollTop = chatFeedEl.scrollHeight;
  renderSteps([
    { label: "Analyzed objective & workspace context", status: "done" },
    { label: "Loaded matched Implemento workflows", status: "done" },
    { label: "Compiled structured blueprint artifact", status: "done" },
  ]);
  renderInspector(lastArtifact);
}

async function executePrompt(rawText) {
  const text = rawText.trim();
  if (!text) return;

  // Enforce EXACT guest paywall rule: 1 free task allowed; 2nd task triggers UNCLOSABLE smart funnel popup!
  if (!canExecuteTask()) {
    openUnclosablePaywall(false, null);
    return;
  }

  let task = state.tasks.find((t) => t.id === state.activeTaskId);
  if (!task) {
    task = {
      id: "t_" + Date.now(),
      title: text.slice(0, 44) + (text.length > 44 ? "..." : ""),
      createdAt: "Just now",
      messages: [],
    };
    state.tasks.unshift(task);
    state.activeTaskId = task.id;
  }

  const attachedObjs = state.attachedSlugs
    .map((s) => WORKFLOW_CATALOG.find((w) => w.slug === s))
    .filter(Boolean);

  task.messages.push({
    role: "user",
    text: attachedObjs.length
      ? `[Attached: ${attachedObjs.map((w) => w.title).join(", ")}]\n${text}`
      : text,
  });

  if (!state.user) {
    state.guestRunsUsed += 1;
  }
  saveState();
  promptInput.value = "";
  sendBtn.disabled = true;
  renderTopStatus();
  renderTaskHistory();
  renderActiveChat();

  // Animated execution steps
  renderSteps([
    { label: "Parsing objective & Implemento catalog context", status: "running" },
    { label: "Selecting & chaining workflow modules", status: "pending" },
    { label: "Synthesizing verified deliverable artifact", status: "pending" },
  ]);

  const loadingEl = document.createElement("div");
  loadingEl.className = "msg msg-agent";
  loadingEl.innerHTML = `
    <div class="agent-head">
      <img src="../assets/implemento-icon.png" alt="I.D.E.A." />
      <span>I.D.E.A. is executing task...</span>
    </div>
    <div class="trace-card" id="liveTrace">
      <div class="trace-row"><span style="color:#38BDF8;">●</span><span>Inspecting implemento.ai 49-workflow graph...</span></div>
    </div>`;
  chatFeedEl.appendChild(loadingEl);
  chatFeedEl.scrollTop = chatFeedEl.scrollHeight;

  await new Promise((r) => setTimeout(r, 420));
  renderSteps([
    { label: "Parsed objective & Implemento catalog context", status: "done" },
    { label: "Executing matched workflow pipeline", status: "running" },
    { label: "Synthesizing verified deliverable artifact", status: "pending" },
  ]);
  const lt = document.getElementById("liveTrace");
  if (lt) {
    lt.innerHTML += `<div class="trace-row"><span class="trace-ok">✓</span><span>Mapped workflow sequence &amp; verification gates</span></div>`;
  }
  await new Promise((r) => setTimeout(r, 480));

  const res = buildIdeaResponse(text, attachedObjs);
  task.messages.push({
    role: "agent",
    traces: [
      `Indexed 49 Implemento workflows (${attachedObjs.length ? attachedObjs.length + " attached from sidebar" : "auto-matched top 3"})`,
      `Executed ${res.matched[0]?.title || "Core"} planning & QA verification gates`,
      `Exported ${res.artifactTitle} to Artifact Inspector`,
    ],
    html: res.html,
    artifact: { title: res.artifactTitle, code: res.artifactCode, matched: res.matched },
  });
  saveState();
  sendBtn.disabled = false;
  renderActiveChat();
  renderTaskHistory();
}

/* ==========================================================================
   UNCLOSABLE SMART FUNNEL PAYWALL (OpenFunnel-Style Lead-Gen Quiz for I.D.E.A.)
   Cannot be dismissed via X, backdrop click, or Escape when guest task #1 is used!
   ========================================================================== */
let pwStep = 1;
let pwAnswers = { goal: "", hoursLost: "", workflowNeed: "", name: "", email: "" };
let pwCanDismiss = false; // strictly FALSE when paygated after free task!
let pwTargetWorkflowSlug = null;

function openUnclosablePaywall(allowDismiss = false, targetSlug = null) {
  pwCanDismiss = allowDismiss;
  pwTargetWorkflowSlug = targetSlug;
  pwStep = 1;
  paywallOverlay.classList.add("open");
  renderPaywallStep();
}

function renderPaywallStep() {
  const pct = Math.min(100, pwStep * 20);
  const targetWf = pwTargetWorkflowSlug ? WORKFLOW_CATALOG.find((w) => w.slug === pwTargetWorkflowSlug) : null;

  let bodyHtml = "";
  if (pwStep === 1) {
    bodyHtml = `
      <div class="pw-step">
        <h2>You completed your 1 Free I.D.E.A. Task.</h2>
        <p class="pw-sub">Unlock continuous execution inside I.D.E.A. — answer 3 quick questions so we configure your exact workflow stack and trial offer.</p>
        <div style="font-size:13px;font-weight:700;color:#7DD3FC;margin-bottom:10px;">QUESTION 1 OF 3 · What outcome do you want I.D.E.A. to build next?</div>
        <div class="quiz-options">
          <button type="button" class="quiz-opt" data-q1="Software, Websites & AI Apps">
            <div class="qo-title">Software, Websites &amp; AI Apps</div>
            <div class="qo-desc">High-converting product pages, TDD engineering &amp; launch stacks</div>
          </button>
          <button type="button" class="quiz-opt" data-q1="SEO, Content & 3D Video">
            <div class="qo-title">SEO, Content &amp; 3D Video</div>
            <div class="qo-desc">AI-cited blog engines, 1080p 3D explainers &amp; growth audits</div>
          </button>
          <button type="button" class="quiz-opt" data-q1="Data, Scraping & Automation">
            <div class="qo-title">Data, Scraping &amp; Automation</div>
            <div class="qo-desc">Adaptive scraping, ClickHouse analytics, ML pipelines &amp; n8n MCP</div>
          </button>
          <button type="button" class="quiz-opt" data-q1="Full Business & Finance Ops">
            <div class="qo-title">Full Business &amp; Finance Ops</div>
            <div class="qo-desc">Multifamily underwriting, Excel models, pitch decks &amp; client delivery</div>
          </button>
        </div>
      </div>`;
  } else if (pwStep === 2) {
    bodyHtml = `
      <div class="pw-step">
        <h2>How much time is manual prompting costing you every week?</h2>
        <p class="pw-sub">Operators switching to Implemento workflows typically reclaim 10 to 25+ hours every week by replacing ad-hoc prompts with repeatable skills.</p>
        <div style="font-size:13px;font-weight:700;color:#7DD3FC;margin-bottom:10px;">QUESTION 2 OF 3 · Weekly hours spent rebuilding prompts or waiting on contractors</div>
        <div class="quiz-options">
          <button type="button" class="quiz-opt" data-q2="5-10 hours / week">
            <div class="qo-title">5 – 10 Hours / Week</div>
            <div class="qo-desc">Solo builder looking for faster repeatable execution</div>
          </button>
          <button type="button" class="quiz-opt" data-q2="10-25 hours / week">
            <div class="qo-title">10 – 25 Hours / Week</div>
            <div class="qo-desc">Founder or operator scaling multiple revenue projects</div>
          </button>
          <button type="button" class="quiz-opt" data-q2="25+ hours / week">
            <div class="qo-title">25+ Hours / Week</div>
            <div class="qo-desc">Agency or team replacing expensive SaaS &amp; contractor retainers</div>
          </button>
          <button type="button" class="quiz-opt" data-q2="Just starting my first AI stack">
            <div class="qo-title">Starting Fresh Today</div>
            <div class="qo-desc">Want a guided agent workspace with zero local CLI setup</div>
          </button>
        </div>
      </div>`;
  } else if (pwStep === 3) {
    bodyHtml = `
      <div class="pw-step">
        <h2>How many Implemento workflows do you want ready inside your I.D.E.A. sidebar?</h2>
        <p class="pw-sub">Start with the $1 7-day trial and buy workflows a la carte, unlock 3 core workflows at $19/mo, jump to 15 workflows on Expert, or unlock all 49 + future drops.</p>
        <div style="font-size:13px;font-weight:700;color:#7DD3FC;margin-bottom:10px;">QUESTION 3 OF 3 · Select your preferred workspace scale</div>
        <div class="quiz-options">
          <button type="button" class="quiz-opt" data-q3="trial">
            <div class="qo-title">Test Drive I.D.E.A. ($1 Trial)</div>
            <div class="qo-desc">7 days for $1, then $19/mo (unlocks 3 core workflows once $19/mo paid)</div>
          </button>
          <button type="button" class="quiz-opt" data-q3="expert">
            <div class="qo-title">15 Workflows Inside Sidebar (Expert)</div>
            <div class="qo-desc">Popular upgrade for active builders &amp; consultants ($99/mo)</div>
          </button>
          <button type="button" class="quiz-opt" data-q3="all">
            <div class="qo-title">All 49 Workflows + Future Drops</div>
            <div class="qo-desc">I.D.E.A. FREE + complete $11,643+ library unlocked ($199/mo)</div>
          </button>
          <button type="button" class="quiz-opt" data-q3="alacarte">
            <div class="qo-title">Pay A La Carte Per Workflow</div>
            <div class="qo-desc">Keep I.D.E.A. active and add specific workflows ($4.99–$999) as needed</div>
          </button>
        </div>
      </div>`;
  } else if (pwStep === 4) {
    bodyHtml = `
      <div class="pw-step">
        <h2>Where should we link your I.D.E.A. workspace account?</h2>
        <p class="pw-sub">Your personalized workspace setup for <strong>${pwAnswers.goal || "AI Workflow Execution"}</strong> is ready. Enter your details to view your $1 Trial, Expert Upsell, and All-Access options.</p>
        <form class="pw-form" id="pwLeadForm">
          <input class="pw-input" id="pwName" type="text" required placeholder="Your Full Name" value="${pwAnswers.name}" />
          <input class="pw-input" id="pwEmail" type="email" required placeholder="Work Email Address" value="${pwAnswers.email}" />
          <button type="submit" class="pw-cta">Unlock My I.D.E.A. Access Options →</button>
        </form>
      </div>`;
  } else {
    bodyHtml = `
      <div class="pw-step">
        <h2>Choose Your I.D.E.A. Access Plan</h2>
        <p class="pw-sub">Activate your workspace now. ${targetWf ? `Need <strong>${targetWf.title}</strong> (${targetWf.priceDisplay}) immediately? Unlock it via All-Access or purchase a la carte.` : "Every plan unlocks instant, uninterrupted task execution inside I.D.E.A."}</p>

        <div class="tier-grid">
          <div class="tier-card">
            <div class="tc-tag">7-DAY TRIAL · STARTER</div>
            <div class="tc-name">I.D.E.A. Trial → $19/mo</div>
            <div class="tc-price">$1 <span>/ 7 days, then $19/mo</span></div>
            <ul class="tc-list">
              <li>Full I.D.E.A. execution workspace unlocked for 7 days</li>
              <li>Buy any workflow a la carte during your $1 trial</li>
              <li>Pay $19/mo (anytime before trial ends or on renewal) to unlock <strong>3 lowest-priced workflows</strong> in sidebar</li>
              <li>Zero setup — run directly in browser</li>
            </ul>
            <button type="button" class="tc-btn" data-activate="trial1">Start $1 7-Day Trial →</button>
            <button type="button" class="tc-sub-btn" data-activate="starter19">Pay $19/mo Now (Unlock 3 Skills Instantly)</button>
          </div>

          <div class="tier-card featured">
            <div class="tc-tag">POPULAR UPSELL · 15 WORKFLOWS</div>
            <div class="tc-name">I.D.E.A. Expert Tier</div>
            <div class="tc-price">$99 <span>/ month</span></div>
            <ul class="tc-list">
              <li>Full I.D.E.A. agent execution workspace</li>
              <li><strong>15 core workflows unlocked</strong> &amp; clickable in your side task bar</li>
              <li>One-click inject into chat for instant building</li>
              <li>Upgrade anytime to All-Access</li>
            </ul>
            <button type="button" class="tc-btn cyan" data-activate="expert99">Upgrade to Expert ($99/mo) →</button>
          </div>

          <div class="tier-card ultimate">
            <div class="tc-tag">BEST VALUE · I.D.E.A. FREE</div>
            <div class="tc-name">All-Access Membership</div>
            <div class="tc-price">$199 <span>/ month</span></div>
            <ul class="tc-list">
              <li><strong>I.D.E.A. included FREE</strong> while subscribed</li>
              <li><strong>All 49 workflows + all future drops</strong> unlocked in sidebar</li>
              <li>Zero paywalls — full $11,643+ library ready to execute</li>
              <li>Downloadable for local agents too</li>
            </ul>
            <button type="button" class="tc-btn emerald" data-activate="all199">Unlock All 49 Workflows ($199/mo) →</button>
          </div>
        </div>
        <div style="margin-top:14px;text-align:center;font-size:11.5px;color:#64748B;">
          By activating, you agree to the implemento.ai <a href="../terms/" target="_blank" style="color:#94A3B8;text-decoration:underline;">Terms &amp; Conditions</a>. Cancel anytime.
        </div>
      </div>`;
  }

  paywallInner.innerHTML = `
    <div class="pw-top-bar">
      <div class="pw-badge">⚡ I.D.E.A. ACCESS GATE · STEP ${pwStep} OF 5</div>
      <div style="display:flex;align-items:center;gap:14px;">
        <button type="button" class="pw-login-link" id="pwSwitchLogin">Already a member? Sign in</button>
        ${pwCanDismiss ? `<button type="button" class="pw-login-link" id="pwDismissBtn">Close</button>` : ""}
      </div>
    </div>
    <div class="pw-progress"><div class="pw-progress-fill" style="width:${pct}%"></div></div>
    ${bodyHtml}
  `;

  document.getElementById("pwSwitchLogin").addEventListener("click", () => openAuthModal());
  const dBtn = document.getElementById("pwDismissBtn");
  if (dBtn) dBtn.addEventListener("click", () => paywallOverlay.classList.remove("open"));

  paywallInner.querySelectorAll("[data-q1]").forEach((b) => b.addEventListener("click", () => {
    pwAnswers.goal = b.dataset.q1; pwStep = 2; renderPaywallStep();
  }));
  paywallInner.querySelectorAll("[data-q2]").forEach((b) => b.addEventListener("click", () => {
    pwAnswers.hoursLost = b.dataset.q2; pwStep = 3; renderPaywallStep();
  }));
  paywallInner.querySelectorAll("[data-q3]").forEach((b) => b.addEventListener("click", () => {
    pwAnswers.workflowNeed = b.dataset.q3; pwStep = 4; renderPaywallStep();
  }));

  const leadForm = document.getElementById("pwLeadForm");
  if (leadForm) {
    leadForm.addEventListener("submit", (e) => {
      e.preventDefault();
      pwAnswers.name = document.getElementById("pwName").value.trim();
      pwAnswers.email = document.getElementById("pwEmail").value.trim();
      // Background lead capture dispatch
      try {
        fetch(BOOKING_CONFIG.FORMSUBMIT_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            _subject: "New I.D.E.A. Smart Funnel Lead",
            name: pwAnswers.name,
            email: pwAnswers.email,
            goal: pwAnswers.goal,
            hoursLost: pwAnswers.hoursLost,
            workflowNeed: pwAnswers.workflowNeed,
          }),
        }).catch(() => {});
      } catch {}
      pwStep = 5;
      renderPaywallStep();
    });
  }

  paywallInner.querySelectorAll("[data-activate]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tier = btn.dataset.activate;
      const stripeMap = {
        trial1: BOOKING_CONFIG.IDEA_TRIAL_1_STRIPE_URL,
        starter19: BOOKING_CONFIG.IDEA_STARTER_19_STRIPE_URL,
        expert99: BOOKING_CONFIG.IDEA_EXPERT_99_STRIPE_URL,
        all199: BOOKING_CONFIG.MEMBERSHIP_199_STRIPE_URL,
      };
      if (stripeMap[tier]) {
        window.open(stripeMap[tier], "_blank", "noopener");
      }
      state.user = {
        name: pwAnswers.name || "Implemento Member",
        email: pwAnswers.email || "member@implemento.ai",
        tier,
        purchasedSlugs: state.user?.purchasedSlugs || [],
      };
      saveState();
      paywallOverlay.classList.remove("open");
      renderTopStatus();
      renderWorkflowSidebar(wfSearchEl.value);
    });
  });
}

function openUpgradeModalForWorkflow(slug) {
  const w = WORKFLOW_CATALOG.find((x) => x.slug === slug);
  if (!w) return;
  pwCanDismiss = true;
  pwTargetWorkflowSlug = slug;
  paywallOverlay.classList.add("open");
  paywallInner.innerHTML = `
    <div class="pw-top-bar">
      <div class="pw-badge">🔒 WORKFLOW UNLOCK · ${w.priceDisplay}</div>
      <button type="button" class="pw-login-link" id="closeUpModal">Close</button>
    </div>
    <div class="pw-step">
      <h2>Unlock "${w.title}" Inside I.D.E.A.</h2>
      <p class="pw-sub">${w.tagline} Purchase this workflow a la carte for <strong>${w.priceDisplay}</strong>, or upgrade your tier to unlock 15 or all 49 workflows immediately.</p>
      <div class="tier-grid">
        <div class="tier-card">
          <div class="tc-tag">A LA CARTE</div>
          <div class="tc-name">${w.title}</div>
          <div class="tc-price">${w.priceDisplay} <span>one-time</span></div>
          <ul class="tc-list">
            <li>Adds directly to your I.D.E.A. side task bar</li>
            <li>Lifetime commercial license</li>
            <li>Downloadable ZIP included</li>
          </ul>
          <button type="button" class="tc-btn" id="buyAlaCarteBtn">Unlock A La Carte (${w.priceDisplay})</button>
        </div>
        <div class="tier-card featured">
          <div class="tc-tag">EXPERT TIER</div>
          <div class="tc-name">15 Workflows Unlocked</div>
          <div class="tc-price">$99 <span>/ month</span></div>
          <ul class="tc-list">
            <li>I.D.E.A. workspace included</li>
            <li>15 core workflows ready in sidebar</li>
            <li>One-click inject into chat</li>
          </ul>
          <button type="button" class="tc-btn cyan" id="upExpertBtn">Upgrade to Expert ($99/mo)</button>
        </div>
        <div class="tier-card ultimate">
          <div class="tc-tag">ALL-ACCESS · I.D.E.A. FREE</div>
          <div class="tc-name">All 49 + Future Drops</div>
          <div class="tc-price">$199 <span>/ month</span></div>
          <ul class="tc-list">
            <li>I.D.E.A. completely FREE</li>
            <li>All 49 workflows unlocked immediately</li>
            <li>Includes "${w.title}" &amp; every new release</li>
          </ul>
          <button type="button" class="tc-btn emerald" id="upAllBtn">Upgrade to All-Access ($199/mo)</button>
        </div>
      </div>
    </div>
  `;
  document.getElementById("closeUpModal").addEventListener("click", () => paywallOverlay.classList.remove("open"));
  document.getElementById("buyAlaCarteBtn").addEventListener("click", () => {
    if (!state.user) state.user = { name: "Member", email: "member@implemento.ai", tier: "trial1", purchasedSlugs: [] };
    if (!state.user.purchasedSlugs.includes(slug)) state.user.purchasedSlugs.push(slug);
    saveState();
    paywallOverlay.classList.remove("open");
    renderTopStatus();
    renderWorkflowSidebar(wfSearchEl.value);
  });
  document.getElementById("upExpertBtn").addEventListener("click", () => {
    state.user.tier = "expert99"; saveState(); paywallOverlay.classList.remove("open"); renderTopStatus(); renderWorkflowSidebar(wfSearchEl.value);
  });
  document.getElementById("upAllBtn").addEventListener("click", () => {
    state.user.tier = "all199"; saveState(); paywallOverlay.classList.remove("open"); renderTopStatus(); renderWorkflowSidebar(wfSearchEl.value);
  });
}

// Strict unclosable guard: when pwCanDismiss is false, backdrop clicks & Escape do NOTHING!
paywallOverlay.addEventListener("click", (e) => {
  if (e.target === paywallOverlay && pwCanDismiss) {
    paywallOverlay.classList.remove("open");
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (authOverlay.classList.contains("open")) {
      authOverlay.classList.remove("open");
    } else if (paywallOverlay.classList.contains("open") && pwCanDismiss) {
      paywallOverlay.classList.remove("open");
    }
  }
});

/* Member Login / Registration Modal */
function openAuthModal() {
  authOverlay.classList.add("open");
}
accountBtn.addEventListener("click", () => openAuthModal());
document.getElementById("authCloseBtn").addEventListener("click", () => authOverlay.classList.remove("open"));
document.getElementById("authForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = document.getElementById("authName").value.trim() || "Implemento Member";
  const email = document.getElementById("authEmail").value.trim();
  const tier = document.getElementById("authTierSelect").value;
  state.user = {
    name,
    email,
    tier,
    purchasedSlugs: state.user?.purchasedSlugs || [],
  };
  saveState();
  authOverlay.classList.remove("open");
  paywallOverlay.classList.remove("open");
  renderTopStatus();
  renderWorkflowSidebar(wfSearchEl.value);
});
document.getElementById("authLogoutBtn").addEventListener("click", () => {
  state.user = null;
  state.attachedSlugs = [];
  saveState();
  authOverlay.classList.remove("open");
  renderTopStatus();
  renderAttachedStrip();
  renderWorkflowSidebar(wfSearchEl.value);
});

// Event Listeners
wfSearchEl.addEventListener("input", () => renderWorkflowSidebar(wfSearchEl.value));
document.getElementById("newTaskBtn").addEventListener("click", () => {
  if (!canExecuteTask()) {
    openUnclosablePaywall(false, null);
    return;
  }
  state.activeTaskId = null;
  saveState();
  renderActiveChat();
  renderTaskHistory();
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
  card.addEventListener("click", () => {
    executePrompt(card.dataset.prompt);
  });
});

// Initial Render
renderTopStatus();
renderWorkflowSidebar();
renderAttachedStrip();
renderTaskHistory();
renderActiveChat();
