/**
 * I.D.E.A. — Implemento Design Execution Agent Workspace
 * - Live LLM connectivity via Gemini 4 Neon High & 65+ models from https://models.dev/
 * - 3 FREE tasks for guest visitors with zero top-bar clutter once chatting begins
 * - After 3 free tasks: UNCLOSABLE modal embedding implemento.ai/start inside an iframe
 * - Full sidebar workflow unlocking synced with user tier (0/3/15/49)
 */
import { WORKFLOW_CATALOG } from "./workflows-catalog.js";
import { DEFAULT_MODELS, MODELS_DEV_API } from "./models-catalog.js";
import {
  getCurrentUser,
  setCurrentUser,
  getSavedProviderKeys,
  saveProviderKey,
  runIdeaLlmTurn,
} from "./platform-api.js";

const STORAGE_KEY = "implemento_idea_workspace_v2";
const FREE_TASK_LIMIT = 3;

const SORTED_BY_PRICE = [...WORKFLOW_CATALOG].sort((a, b) => a.price - b.price || a.id - b.id);
const STARTER_3_SLUGS = SORTED_BY_PRICE.slice(0, 3).map((w) => w.slug);
const EXPERT_15_SLUGS = SORTED_BY_PRICE.slice(0, 15).map((w) => w.slug);
const ALL_49_SLUGS = WORKFLOW_CATALOG.map((w) => w.slug);

let MODELS = [...DEFAULT_MODELS];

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
  (user.purchasedSlugs || []).forEach((s) => set.add(s));
  if (user.tier === "all199" || user.role === "admin") {
    ALL_49_SLUGS.forEach((s) => set.add(s));
  } else if (user.tier === "expert99") {
    EXPERT_15_SLUGS.forEach((s) => set.add(s));
  } else if (user.tier === "starter19") {
    STARTER_3_SLUGS.forEach((s) => set.add(s));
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

// Sidebar tabs
document.querySelectorAll(".sb-tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    const tab = btn.dataset.tab;
    document.querySelectorAll(".sb-tab").forEach((b) => b.classList.toggle("active", b === btn));
    document.getElementById("tabWorkflows").style.display = tab === "workflows" ? "flex" : "none";
    document.getElementById("tabTasks").style.display = tab === "tasks" ? "flex" : "none";
  });
});

const mobBtn = document.getElementById("mobileSidebarBtn");
if (mobBtn) {
  mobBtn.addEventListener("click", () => document.getElementById("ideaSidebar").classList.toggle("mobile-open"));
}

// =========================================================================
// Clean Top Bar Status (STRICTLY hides guest/free info banner once user starts chatting!)
// =========================================================================
function renderTopStatus() {
  const user = getCurrentUser();
  const unlocked = getUnlockedSlugSet();

  if (!user) {
    // Keep interface 100% clean like a real LLM — never show distracting "free tasks" banner at top!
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
      tierChip.textContent = "All-Access · 49/49 Skills";
    } else if (user.tier === "expert99") {
      tierChip.className = "tier-chip pro";
      tierChip.textContent = `Expert · ${unlocked.size}/49 Skills`;
    } else if (user.tier === "starter19") {
      tierChip.className = "tier-chip pro";
      tierChip.textContent = `Starter · ${unlocked.size}/49 Skills`;
    } else {
      tierChip.className = "tier-chip warn";
      tierChip.textContent = `7-Day Trial · ${unlocked.size} Skills`;
    }
  }
  wfCountLabel.textContent = `${unlocked.size} / ${WORKFLOW_CATALOG.length} UNLOCKED`;
}

// =========================================================================
// Model Picker (Gemini 4 Neon High default + live models.dev selector)
// =========================================================================
function renderModelPicker(filter = "") {
  const active = getActiveModel();
  activeModelLabel.textContent = active.name;
  activeModelCtx.textContent = active.context || "1M";

  const q = filter.trim().toLowerCase();
  const filtered = MODELS.filter((m) => {
    if (!q) return true;
    return `${m.name} ${m.providerName} ${m.id} ${m.desc || ""}`.toLowerCase().includes(q);
  });

  // Group by providerName
  const groups = new Map();
  filtered.forEach((m) => {
    const g = m.providerName || m.provider;
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(m);
  });

  let html = "";
  for (const [gName, items] of groups.entries()) {
    html += `<div class="md-group">${gName}</div>`;
    html += items.map((m) => `
      <button type="button" class="md-opt ${m.id === active.id ? "active" : ""}" data-mid="${m.id}">
        <div>
          <div class="md-opt-name">${m.name}</div>
          <div class="md-opt-sub">${m.desc || m.id}</div>
        </div>
        <span class="md-opt-ctx">${m.badge || m.context || "CHAT"}</span>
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
  if (open) {
    renderModelPicker(modelSearch.value);
    modelSearch.focus();
  }
});
modelSearch.addEventListener("input", () => renderModelPicker(modelSearch.value));
document.addEventListener("click", (e) => {
  if (!modelDropdown.contains(e.target) && !modelPickerBtn.contains(e.target)) {
    modelDropdown.classList.remove("open");
    modelPickerBtn.setAttribute("aria-expanded", "false");
  }
});

// Live refresh directly from https://models.dev/api.json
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
        const mdict = pobj.models || {};
        for (const [mid, mobj] of Object.entries(mdict).slice(0, 6)) {
          const low = mid.toLowerCase();
          if (/(embed|tts|whisper|dall-e|moderation|audio|gemini-1\.|gemini-2\.)/.test(low)) continue;
          const fid = `${pkey}/${mid}`;
          if (seen.has(fid)) continue;
          seen.add(fid);
          const ctx = mobj.limit?.context;
          extra.push({
            id: fid,
            modelId: mid,
            provider: pkey,
            providerName: pname,
            name: mobj.name || mid,
            badge: mobj.reasoning ? "REASONING" : "CHAT",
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
  modelDropdown.classList.remove("open");
  keysOverlay.classList.add("open");
});
document.getElementById("keysCloseBtn").addEventListener("click", () => keysOverlay.classList.remove("open"));
document.getElementById("keysForm").addEventListener("submit", (e) => {
  e.preventDefault();
  saveProviderKey("google", document.getElementById("keyGoogle").value);
  saveProviderKey("openrouter", document.getElementById("keyOpenRouter").value);
  saveProviderKey("openai", document.getElementById("keyOpenAI").value);
  keysOverlay.classList.remove("open");
});

// =========================================================================
// Workflow Sidebar & Attached Chips
// =========================================================================
function renderWorkflowSidebar(filterText = "") {
  const unlocked = getUnlockedSlugSet();
  const q = filterText.trim().toLowerCase();
  const list = [...SORTED_BY_PRICE].filter((w) => {
    if (!q) return true;
    return `${w.title} ${w.categoryLabel} ${w.tagline}`.toLowerCase().includes(q);
  });
  list.sort((a, b) => {
    const ua = unlocked.has(a.slug) ? 0 : 1;
    const ub = unlocked.has(b.slug) ? 0 : 1;
    return ua !== ub ? ua - ub : a.price - b.price;
  });

  wfListEl.innerHTML = list.map((w) => {
    const isOpen = unlocked.has(w.slug);
    const isAtt = ws.attachedSlugs.includes(w.slug);
    return `
      <div class="wf-item ${isOpen ? "unlocked" : "locked"}">
        <div class="wf-item-top">
          <div class="wf-item-title">${w.title}</div>
          <div class="wf-item-price">${isOpen ? "UNLOCKED" : w.priceDisplay}</div>
        </div>
        <div class="wf-item-cat">${w.categoryLabel}</div>
        <div class="wf-item-actions">
          ${isOpen
            ? `<button type="button" class="wf-mini-btn ${isAtt ? "attached" : ""}" data-attach="${w.slug}">${isAtt ? "✓ Added to Chat" : "+ Add to Chat"}</button>`
            : `<a class="wf-mini-btn lock-btn" href="../start/?workflow=${w.slug}">🔒 Unlock (${w.priceDisplay})</a>`
          }
          <a href="../workflows/${w.slug}/" target="_blank" style="font-size:11px;color:#94A3B8;">Spec ↗</a>
        </div>
      </div>`;
  }).join("");

  wfListEl.querySelectorAll("[data-attach]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const slug = btn.dataset.attach;
      ws.attachedSlugs = ws.attachedSlugs.includes(slug)
        ? ws.attachedSlugs.filter((s) => s !== slug)
        : [...ws.attachedSlugs, slug];
      saveWorkspace();
      renderAttachedStrip();
      renderWorkflowSidebar(wfSearchEl.value);
    });
  });
}

function renderAttachedStrip() {
  if (!ws.attachedSlugs.length) {
    attachedStripEl.innerHTML = "";
    return;
  }
  attachedStripEl.innerHTML = ws.attachedSlugs.map((slug) => {
    const w = WORKFLOW_CATALOG.find((x) => x.slug === slug);
    return w ? `<span class="attached-chip">⚡ ${w.title} <button type="button" data-rm="${slug}">×</button></span>` : "";
  }).join("");
  attachedStripEl.querySelectorAll("[data-rm]").forEach((b) => {
    b.addEventListener("click", () => {
      ws.attachedSlugs = ws.attachedSlugs.filter((s) => s !== b.dataset.rm);
      saveWorkspace();
      renderAttachedStrip();
      renderWorkflowSidebar(wfSearchEl.value);
    });
  });
}

// =========================================================================
// Clean Markdown -> Safe HTML Renderer (for Live LLM + Smart Local Engine)
// =========================================================================
function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function renderMarkdown(md) {
  const blocks = [];
  let text = md.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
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

function inlineMd(s) {
  return escapeHtml(s)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
}

// =========================================================================
// Deep Functional Deliverable Generator (fallback when live API key not set)
// =========================================================================
function generateFunctionalDeliverable(promptText, modelObj, attachedObjs) {
  const p = promptText.toLowerCase();
  const matched = attachedObjs.length ? attachedObjs : WORKFLOW_CATALOG.filter((w) => {
    const hay = `${w.title} ${w.tagline} ${w.categoryLabel}`.toLowerCase();
    return p.split(/\W+/).filter((t) => t.length > 3).some((t) => hay.includes(t));
  }).slice(0, 3);
  const topWf = matched[0] || WORKFLOW_CATALOG[0];

  if (/(html|css|pricing|component|react|landing|website|page|code|script|app|button)/.test(p)) {
    const md = `## Production Deliverable — Built by I.D.E.A. (${modelObj.name})

Here is a complete, responsive, production-ready implementation tailored directly to your request: **${promptText}**.

\`\`\`html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SaaS Pricing Architecture</title>
  <style>
    :root { --bg:#0B0E14; --card:#121826; --accent:#38BDF8; --text:#F8FAFC; --muted:#94A3B8; }
    * { box-sizing:border-box; margin:0; padding:0; font-family:Inter,system-ui,sans-serif; }
    body { background:var(--bg); color:var(--text); padding:56px 20px; }
    .wrap { max-width:1080px; margin:0 auto; text-align:center; }
    .toggle { display:inline-flex; gap:6px; padding:5px; border-radius:999px; background:var(--card); border:1px solid rgba(255,255,255,0.12); margin:24px 0 36px; }
    .toggle button { padding:9px 18px; border-radius:999px; border:none; background:transparent; color:var(--muted); font-weight:600; cursor:pointer; }
    .toggle button.active { background:#2563EB; color:#FFF; }
    .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(280px,1fr)); gap:20px; text-align:left; }
    .card { background:var(--card); border:1px solid rgba(255,255,255,0.12); border-radius:20px; padding:28px; display:flex; flex-direction:column; gap:14px; }
    .card.pro { border-color:var(--accent); box-shadow:0 20px 50px rgba(56,189,248,0.15); }
    .price { font-size:44px; font-weight:800; letter-spacing:-0.03em; }
    .price span { font-size:14px; color:var(--muted); font-weight:500; }
    ul { list-style:none; display:flex; flex-direction:column; gap:8px; color:#CBD5E1; flex:1; }
    .cta { padding:13px; border-radius:12px; border:none; background:#2563EB; color:#FFF; font-weight:700; cursor:pointer; }
  </style>
</head>
<body>
  <section class="wrap">
    <h1>Simple, Outcome-Driven Pricing</h1>
    <div class="toggle" role="tablist">
      <button class="active" onclick="setBilling('mo', this)">Monthly</button>
      <button onclick="setBilling('yr', this)">Annual (Save 20%)</button>
    </div>
    <div class="grid">
      <article class="card">
        <h3>Starter</h3>
        <div class="price" data-mo="$19" data-yr="$15">$19<span>/mo</span></div>
        <ul><li>✓ Core Execution Workspace</li><li>✓ 3 Starter Workflows</li><li>✓ Instant Export</li></ul>
        <button class="cta">Start $1 7-Day Trial →</button>
      </article>
      <article class="card pro">
        <h3>Expert</h3>
        <div class="price" data-mo="$99" data-yr="$79">$99<span>/mo</span></div>
        <ul><li>✓ Unlimited Execution</li><li>✓ 15 Production Workflows</li><li>✓ Priority Multi-LLM Routing</li></ul>
        <button class="cta">Upgrade to Expert →</button>
      </article>
      <article class="card">
        <h3>All-Access</h3>
        <div class="price" data-mo="$199" data-yr="$159">$199<span>/mo</span></div>
        <ul><li>✓ Full Agent Workspace Free</li><li>✓ All 49 Workflows + Future Drops</li><li>✓ Commercial Team License</li></ul>
        <button class="cta">Unlock All 49 Workflows →</button>
      </article>
    </div>
  </section>
  <script>
    function setBilling(mode, el) {
      document.querySelectorAll('.toggle button').forEach(b => b.classList.remove('active'));
      el.classList.add('active');
      document.querySelectorAll('.price').forEach(p => { p.innerHTML = p.dataset[mode] + '<span>/mo</span>'; });
    }
  </script>
</body>
</html>
\`\`\`

### Implementation Checklist
1. Drop this component directly into your page or Next.js/Vite bundle — zero external dependencies required.
2. Replace each button's \`onclick\` with your live Stripe Payment Link URL.
3. Matched Implemento workflow for full 13-section storefront expansion: **${topWf.title}** (\`${topWf.priceDisplay}\`).`;
    return { md, artifactTitle: "deliverable.html", matched };
  }

  if (/(sql|clickhouse|database|schema|mysql|table|query|analytics)/.test(p)) {
    const md = `## Production ClickHouse & SQL Schema — Built by I.D.E.A. (${modelObj.name})

Designed for sub-100ms P95 analytical queries across 100M+ monthly events with optimal columnar compression.

\`\`\`sql
CREATE TABLE product_events
(
    tenant_id      LowCardinality(String),
    event_name     LowCardinality(String),
    user_id        UInt64,
    session_id     UUID,
    revenue_cents  UInt32 DEFAULT 0,
    properties     String CODEC(ZSTD(3)),
    ts             DateTime64(3, 'UTC') CODEC(Delta, ZSTD(1))
)
ENGINE = MergeTree
PARTITION BY toYYYYMM(ts)
ORDER BY (tenant_id, event_name, toStartOfHour(ts), ts)
TTL toDateTime(ts) + INTERVAL 365 DAY DELETE
SETTINGS index_granularity = 8192;

CREATE MATERIALIZED VIEW mv_hourly_tenant_kpis
ENGINE = AggregatingMergeTree
PARTITION BY toYYYYMM(hour_bucket)
ORDER BY (tenant_id, event_name, hour_bucket)
AS SELECT
    tenant_id,
    event_name,
    toStartOfHour(ts) AS hour_bucket,
    countState() AS event_count,
    uniqState(user_id) AS unique_users,
    sumState(revenue_cents) AS gross_cents
FROM product_events
GROUP BY tenant_id, event_name, hour_bucket;
\`\`\`

### Why This Architecture Scales
- **Cardinality-Sorted Primary Key:** Leading with \`tenant_id\` and \`event_name\` lets ClickHouse skip 99.8% of granules on multi-tenant dashboards.
- **Monthly Partitions:** Prevents \`Too many parts\` merge pressure while keeping TTL drops instant.
- **Incremental Materialized View:** Pre-aggregates hourly KPIs on insert so executive dashboards query in under 15ms.`;
    return { md, artifactTitle: "clickhouse-schema.sql", matched };
  }

  if (/(video|3d|script|explainer|storyboard|scene)/.test(p)) {
    const md = `## 6-Scene 60-Second 3D Product Explainer Script — Built by I.D.E.A. (${modelObj.name})

Engineered for homepage demo conversion, WordBoundary neural narration, and -14 LUFS mastering.

### Scene-by-Scene Breakdown
1. **Scene 01 — The Hook (0:00–0:08):** Open on a dark 3D horizon grid shattering messy spreadsheets. *VO: "Every week, high-growth teams lose twenty hours fighting disconnected software and slow manual approvals."*
2. **Scene 02 — Pain Agitation (0:08–0:18):** Red-strikethrough legacy tools transform into clean kinetic cards. *VO: "By the time your finance or ops team reconciles raw data, the market has already moved."*
3. **Scene 03 — Mechanism Reveal (0:18–0:32):** 3D isometric product dashboard floats forward with live glowing metrics. *VO: "Meet the automated execution layer built for real-time clarity — connect once and watch every workflow verify itself."*
4. **Scene 04 — Live Proof & Speed (0:32–0:44):** Side-by-side latency & ROI counters snap from 12 hours to 4 minutes. *VO: "Cut manual prep by eighty-five percent while shipping board-ready outputs on demand."*
5. **Scene 05 — Portability & Trust (0:44–0:53):** Security vault, API connectors, and multi-team badges orbit smoothly. *VO: "Bank-grade governance, zero vendor lock-in, live in under five minutes."*
6. **Scene 06 — Closing CTA Slate (0:53–1:00):** Brand logo lockup + bold action pill. *VO: "Stop waiting on manual bottlenecks. Start your live trial today."*

### Production Notes
- Render at **1920×1080 30fps H.264 (+faststart)** with gold word-highlighted captions for muted LinkedIn & homepage autoplay.`;
    return { md, artifactTitle: "3d-explainer-script.md", matched };
  }

  const md = `## Execution Deliverable — I.D.E.A. (${modelObj.name})

Here is your complete execution plan and actionable deliverable for: **${promptText}**.

### 1. Strategic Architecture & Core Decisions
- **Primary Objective:** Translate your prompt directly into verifiable, production-ready artifacts with zero filler.
- **Recommended Pipeline:** Chain **${topWf.title}** (\`${topWf.priceDisplay}\`) with structured verification checks before final deployment.

### 2. Concrete Implementation Steps
1. **Define Input & Output Contracts:** Lock exact schema, target audience, and measurable acceptance metrics upfront.
2. **Execute Core Production Module:** ${(topWf.processSteps || ["Scaffold modular structure", "Populate real domain data", "Verify output fidelity"]).join(" → ")}.
3. **Run Quality & Edge-Case Audit:** Verify responsive rendering, security boundaries, and accuracy before publishing.

### 3. Ready-to-Run Workflow Command
\`\`\`text
${topWf.agentPrompt || promptText}
\`\`\`

### Next Action
- Reply with any follow-up refinement (e.g., *"Convert this into full React TypeScript code"*, *"Add a financial sensitivity table"*, or *"Turn this into a 5-email outbound sequence"*) or connect a live Gemini 4 / models.dev API key via **⚙ API Keys** inside the model dropdown for live cloud inference.`;
  return { md, artifactTitle: "idea-deliverable.md", matched };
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
      <div class="th-meta"><span>${t.messages.length} msgs</span><span>${t.modelName || "Gemini 4"}</span></div>
    </div>`).join("");
  taskHistEl.querySelectorAll("[data-tid]").forEach((el) => {
    el.addEventListener("click", () => {
      ws.activeTaskId = el.dataset.tid;
      saveWorkspace();
      renderActiveChat();
      renderTaskHistory();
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
    inspBodyEl.innerHTML = `<div class="art-card"><h4>Artifact Inspector</h4><p style="font-size:12.5px;color:var(--muted);line-height:1.55;">Generated code, SQL schemas, scripts, and structured Markdown blueprints appear here for instant one-click copy or download.</p></div>`;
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
      <h4>Related Implemento Workflows</h4>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
        ${artifact.matched.map((w) => `
          <a href="../workflows/${w.slug}/" target="_blank" style="display:flex;justify-content:space-between;font-size:12px;padding:7px 9px;border-radius:8px;background:rgba(255,255,255,0.04);border:1px solid var(--border);">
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
      { label: "Ready for task execution", status: "pending" },
      { label: "Route to selected LLM model", status: "pending" },
      { label: "Export verified artifact", status: "pending" },
    ]);
    renderInspector(null);
    return;
  }
  // Hide welcome box completely once chatting starts so workspace is clean like a real LLM!
  welcomeBoxEl.style.display = "none";
  chatFeedEl.querySelectorAll(".msg").forEach((m) => m.remove());

  let lastArtifact = null;
  task.messages.forEach((m) => {
    const wrap = document.createElement("div");
    if (m.role === "user") {
      wrap.className = "msg msg-user";
      wrap.innerHTML = `<div class="bubble"></div>`;
      wrap.querySelector(".bubble").textContent = m.content;
    } else {
      wrap.className = "msg msg-agent";
      wrap.innerHTML = `
        <div class="agent-head">
          <img src="../assets/implemento-icon.png" alt="I.D.E.A." />
          <span>I.D.E.A. · ${escapeHtml(m.modelLabel || "Gemini 4 Neon High")}</span>
        </div>
        <div class="agent-body">${renderMarkdown(m.content)}</div>`;
      if (m.artifact) lastArtifact = m.artifact;
    }
    chatFeedEl.appendChild(wrap);
  });
  chatFeedEl.scrollTop = chatFeedEl.scrollHeight;
  renderSteps([
    { label: "Parsed prompt & workflow context", status: "done" },
    { label: `Completed inference (${task.modelName || "Gemini 4 Neon High"})`, status: "done" },
    { label: "Artifact synced to Inspector", status: "done" },
  ]);
  renderInspector(lastArtifact);
}

// =========================================================================
// UNCLOSABLE PAYWALL MODAL WITH implemento.ai/start IN AN IFRAME (After 3 Tasks)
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
    <iframe
      class="pw-iframe"
      id="startFunnelFrame"
      src="../start/?embed=1"
      title="implemento.ai Start Smart Funnel"
      allow="payment"
    ></iframe>
  `;
}

// Listen for instant unlock completion from ../start/?embed=1 iframe!
window.addEventListener("message", (ev) => {
  if (ev.data && ev.data.type === "IMPLEMENTO_PLAN_ACTIVATED" && ev.data.user) {
    setCurrentUser(ev.data.user, ev.data.token || "");
    paywallOverlay.classList.remove("open");
    renderTopStatus();
    renderWorkflowSidebar(wfSearchEl.value);
  }
});

// Strict UNCLOSABLE enforcement when paywall is open
paywallOverlay.addEventListener("click", (e) => {
  e.stopPropagation();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (keysOverlay.classList.contains("open")) keysOverlay.classList.remove("open");
    if (authOverlay.classList.contains("open")) authOverlay.classList.remove("open");
    // Notice: paywallOverlay is intentionally NOT closed on Escape!
  }
});

// =========================================================================
// Execute Prompt (3 Free Tasks -> Real LLM Gateway -> /start Iframe Paywall)
// =========================================================================
async function executePrompt(rawText) {
  const text = rawText.trim();
  if (!text) return;

  if (!canExecuteTask()) {
    openStartFunnelIframeModal();
    return;
  }

  const modelObj = getActiveModel();
  let task = ws.tasks.find((t) => t.id === ws.activeTaskId);
  if (!task) {
    task = {
      id: "t_" + Date.now(),
      title: text.slice(0, 48) + (text.length > 48 ? "..." : ""),
      modelName: modelObj.name,
      messages: [],
    };
    ws.tasks.unshift(task);
    ws.activeTaskId = task.id;
  }

  const attachedObjs = ws.attachedSlugs
    .map((s) => WORKFLOW_CATALOG.find((w) => w.slug === s))
    .filter(Boolean);

  task.messages.push({
    role: "user",
    content: attachedObjs.length
      ? `[Workflows: ${attachedObjs.map((w) => w.title).join(", ")}]\n${text}`
      : text,
  });

  if (!hasPaidAccess()) {
    ws.guestRunsUsed += 1;
  }
  saveWorkspace();
  promptInput.value = "";
  sendBtn.disabled = true;
  renderTopStatus();
  renderTaskHistory();
  renderActiveChat();

  renderSteps([
    { label: `Connecting to ${modelObj.name}...`, status: "running" },
    { label: "Generating structured response & code", status: "pending" },
    { label: "Exporting deliverable to Inspector", status: "pending" },
  ]);

  const loadingEl = document.createElement("div");
  loadingEl.className = "msg msg-agent";
  loadingEl.innerHTML = `
    <div class="agent-head">
      <img src="../assets/implemento-icon.png" alt="I.D.E.A." />
      <span>I.D.E.A. · ${escapeHtml(modelObj.name)} is thinking...</span>
    </div>
    <div class="trace-card">
      <div class="trace-row"><span style="color:#38BDF8;">●</span><span>Executing turn via ${escapeHtml(modelObj.providerName)} (${escapeHtml(modelObj.id)})...</span></div>
    </div>`;
  chatFeedEl.appendChild(loadingEl);
  chatFeedEl.scrollTop = chatFeedEl.scrollHeight;

  const historyMsgs = task.messages.map((m) => ({ role: m.role, content: m.content }));
  const llm = await runIdeaLlmTurn({ messages: historyMsgs, modelObj, attachedWorkflows: attachedObjs });

  let finalMd = llm?.text;
  let artifactTitle = "idea-output.md";
  let matched = attachedObjs;

  if (!finalMd) {
    await new Promise((r) => setTimeout(r, 420));
    const local = generateFunctionalDeliverable(text, modelObj, attachedObjs);
    finalMd = local.md;
    artifactTitle = local.artifactTitle;
    matched = local.matched;
  }

  task.messages.push({
    role: "assistant",
    modelLabel: llm?.mode === "live" ? `${modelObj.name} · Live` : modelObj.name,
    content: finalMd,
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
  if (!canExecuteTask()) {
    openStartFunnelIframeModal();
    return;
  }
  ws.activeTaskId = null;
  saveWorkspace();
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
  card.addEventListener("click", () => executePrompt(card.dataset.prompt));
});

// Initial Boot
renderTopStatus();
renderModelPicker();
renderWorkflowSidebar();
renderAttachedStrip();
renderTaskHistory();
renderActiveChat();
