/**
 * 13-Section Workflow Product Page Renderer (Modeled on product-page-builder SKILL.md)
 * Sections:
 *  1. ProductInfo (Sticky gallery, license picker, Add to Cart, accordions, All-Access option)
 *  2. RotatingBenefitsBar (#3b5bdb marquee ticker)
 *  3. HeroCTA
 *  4. ImageWithText ("How Does This Workflow Work?")
 *  5. NumberedBenefits (5 structured benefits)
 *  6. AgentCompatibilityCarousel (4-column compatible agents & exact drop-in steps)
 *  7. AsSeenOn (Slow marquee of supported AI runtimes)
 *  8. Statistics (4 animated SVG percentage rings on IntersectionObserver)
 *  9. FeatureCards (3 colored-title capability cards)
 * 10. ProductDifferences (Comparison table ✓ vs ✗)
 * 11. HappinessGuarantee (#3b5bdb banner + payment icons + $199/mo Membership)
 * 12. RecommendedProducts (5 related workflows from the catalog)
 * 13. StickyCart (Fixed bottom purchase bar wired to shared Valmond Sidebar CartDrawer)
 */
import { WORKFLOW_CATALOG, MEMBERSHIP_OFFER, getCombinedWorkflowCatalog } from "./workflows-catalog.js";
import { getMarketplaceCart } from "./marketplace-cart.js";

function fmtPrice(n) {
  return Number.isInteger(n)
    ? `$${n.toLocaleString("en-US")}`
    : `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function cmdPromptBoxHtml(boxId, cmdText, promptText) {
  const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  return `
    <div class="cmd-prompt-box" data-cpb="${boxId}" data-cmd="${esc(cmdText)}" data-prompt="${esc(promptText)}" style="margin-top:10px;border-radius:10px;background:#090d16;border:1px solid rgba(255,255,255,0.14);overflow:hidden;">
      <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;border-bottom:1px solid rgba(255,255,255,0.1);gap:8px;flex-wrap:wrap;">
        <span style="font-family:var(--mono);font-size:10.5px;letter-spacing:0.12em;color:#94a3b8;text-transform:uppercase;">INSTALLATION</span>
        <div style="display:inline-flex;align-items:center;gap:4px;background:rgba(255,255,255,0.06);padding:3px;border-radius:8px;">
          <button type="button" class="cpb-tab active" data-mode="cmd" style="padding:4px 10px;border-radius:6px;border:none;font-size:11.5px;font-weight:700;cursor:pointer;background:#1e293b;color:#ffffff;">Command</button>
          <button type="button" class="cpb-tab" data-mode="prompt" style="padding:4px 10px;border-radius:6px;border:none;font-size:11.5px;font-weight:700;cursor:pointer;background:transparent;color:#94a3b8;">✨ Prompt</button>
        </div>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;">
        <code class="cpb-code" style="font-family:var(--mono);font-size:12.5px;line-height:1.5;color:#e0f2fe;word-break:break-word;">$ ${esc(cmdText)}</code>
        <button type="button" class="cpb-copy" style="flex-shrink:0;padding:5px 10px;border-radius:6px;border:1px solid rgba(255,255,255,0.18);background:rgba(255,255,255,0.07);color:#ffffff;font-size:11px;font-weight:600;cursor:pointer;">Copy</button>
      </div>
    </div>`;
}

function wireCmdPromptBoxes(container) {
  container.querySelectorAll(".cmd-prompt-box").forEach((box) => {
    const codeEl = box.querySelector(".cpb-code");
    const copyBtn = box.querySelector(".cpb-copy");
    let mode = "cmd";
    const sync = () => {
      const cmd = box.dataset.cmd || "";
      const prompt = box.dataset.prompt || "";
      codeEl.textContent = mode === "cmd" ? `$ ${cmd}` : prompt;
      box.querySelectorAll(".cpb-tab").forEach((t) => {
        const active = t.dataset.mode === mode;
        t.style.background = active ? "#1e293b" : "transparent";
        t.style.color = active ? "#ffffff" : "#94a3b8";
      });
    };
    box.querySelectorAll(".cpb-tab").forEach((t) => {
      t.addEventListener("click", () => { mode = t.dataset.mode; sync(); });
    });
    copyBtn.addEventListener("click", () => {
      const val = mode === "cmd" ? box.dataset.cmd : box.dataset.prompt;
      navigator.clipboard?.writeText(val || "");
      copyBtn.textContent = "✓ Copied";
      setTimeout(() => { copyBtn.textContent = "Copy"; }, 1400);
    });
  });
}

export function renderWorkflowProductPage(slug) {
  const catalog = getCombinedWorkflowCatalog();
  const wf = catalog.find((w) => w.slug === slug) || catalog[0];
  const installCmd = wf.installCommand || `npx skills add implemento-ai/skills --skill ${wf.slug}`;
  const cart = getMarketplaceCart({ basePath: "../.." });
  const root = document.getElementById("productApp");
  if (!root) return;

  const teamPrice = Math.round(wf.price * 2.2);
  let activeEdition = "Solo License";
  let activePrice = wf.price;
  let activeTab = 0;

  const sameCat = catalog.filter((w) => w.slug !== wf.slug && w.category === wf.category);
  const otherCat = catalog.filter((w) => w.slug !== wf.slug && w.category !== wf.category);
  const recommended = [...sameCat, ...otherCat].slice(0, 5);

  const marqueeItems = [
    "⚡ DROP INTO ANY AI AGENT",
    `📦 ${wf.fileCount} PRODUCTION ${wf.fileCount === 1 ? "FILE" : "FILES"} INCLUDED`,
    "🤖 I.D.E.A. · CLAUDE · CURSOR · CODEX",
    "🔑 INSTANT ZIP + SKILL.MD DOWNLOAD",
    "💎 OR UNLOCK EVERY WORKFLOW FOR $199/MO",
  ];
  const runtimeNames = [
    "I.D.E.A. Agent", "Claude Code", "Cursor IDE", "OpenAI Codex",
    "Gemini CLI", "Windsurf", "MCP Compatible Agents",
  ];

  const stats = [
    { val: 100, suffix: "%", label: "Portable SKILL.md standard — zero vendor lock-in" },
    { val: 95, suffix: "%", label: "Faster than writing & debugging agent SOPs from scratch" },
    { val: 6, suffix: "+", label: "Major AI coding & agent runtimes supported out of the box" },
    { val: 100, suffix: "%", label: "Full marketplace library unlocked with the $199/mo All-Access Pass" },
  ];

  const galleryViews = [
    {
      tab: "Process Flow",
      render: () => `
        <div style="font-family:var(--mono);font-size:11px;color:${wf.accent};letter-spacing:0.12em;">3-STEP EXECUTION ARCHITECTURE</div>
        ${wf.processSteps.map((s, i) => `
          <div style="display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border-radius:8px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);">
            <span style="font-family:var(--mono);font-weight:700;color:${wf.accent};">0${i + 1}</span>
            <span style="font-size:13.5px;line-height:1.45;color:#f3f4f6;">${s}</span>
          </div>`).join("")}
      `,
    },
    {
      tab: "Command / Prompt",
      render: () => `
        <div style="font-family:var(--mono);font-size:11px;color:${wf.accent};letter-spacing:0.12em;">SWAP BETWEEN CLI COMMAND OR AGENT PROMPT</div>
        ${cmdPromptBoxHtml("gallery", installCmd, wf.agentPrompt)}
        <div style="font-size:12px;color:rgba(255,255,255,0.72);">Toggle Command for terminal install or ✨ Prompt to drop straight into I.D.E.A. or any AI chat.</div>
      `,
    },
    {
      tab: `Files (${wf.fileCount})`,
      render: () => `
        <div style="font-family:var(--mono);font-size:11px;color:${wf.accent};letter-spacing:0.12em;">PACKAGE CONTENTS (${wf.packageSizeKb} KB ZIP)</div>
        <div style="display:flex;flex-direction:column;gap:6px;font-family:var(--mono);font-size:12px;color:#e5e7eb;">
          ${wf.includedFiles.map((f) => `<div style="padding:6px 10px;border-radius:6px;background:rgba(255,255,255,0.06);">📄 ${f}</div>`).join("")}
          ${wf.fileCount > wf.includedFiles.length ? `<div style="color:${wf.accent};padding:4px 10px;">+ ${wf.fileCount - wf.includedFiles.length} additional reference &amp; script files</div>` : ""}
        </div>
      `,
    },
    {
      tab: "Compatibility",
      render: () => `
        <div style="font-family:var(--mono);font-size:11px;color:${wf.accent};letter-spacing:0.12em;">UNIVERSAL AI AGENT COMPATIBILITY</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          ${wf.compatibleAgents.map((a) => `<div style="padding:10px 12px;border-radius:8px;background:rgba(255,255,255,0.08);font-size:13px;font-weight:700;">✓ ${a}</div>`).join("")}
        </div>
      `,
    },
  ];

  root.innerHTML = `
    <header class="pp-header">
      <div class="pp-header-inner">
        <a href="../../" class="pp-brand">
          <img src="../../assets/implemento-icon.png" alt="implemento.ai logo" />
          <span>implemento.ai</span>
        </a>
        <nav class="pp-nav" aria-label="Marketplace navigation">
          <a href="../../" class="hide-sm">Home</a>
          <a href="../../marketplace/">Marketplace</a>
          <a href="../../idea/" class="hide-sm">I.D.E.A. Agent</a>
          <a href="../../marketplace/#membership" class="hide-sm">$199/mo Pass</a>
          <button type="button" class="pp-bag-btn" id="hdrBagBtn">🛍 Bag (<span data-bag-count>0</span>)</button>
        </nav>
      </div>
    </header>

    <!-- 1. PRODUCT INFO HERO -->
    <section class="pp-wrap">
      <div class="pp-hero-grid">
        <div class="pp-gallery-sticky">
          <div class="pp-main-visual" style="background:${wf.bgGradient};">
            <div style="position:relative;z-index:3;display:flex;justify-content:space-between;align-items:center;font-family:var(--mono);font-size:11px;color:rgba(255,255,255,0.82);">
              <span>WORKFLOW #${wf.num} · ${wf.categoryLabel.toUpperCase()}</span>
              <span>${wf.fileCount} ${wf.fileCount === 1 ? "FILE" : "FILES"} · ${wf.packageSizeKb} KB</span>
            </div>
            <div class="pp-visual-word" style="color:${wf.wordColor};">${wf.backdropWord}</div>
            <div class="pp-visual-stage" id="ppVisualStage"></div>
            <div style="position:relative;z-index:3;display:flex;justify-content:space-between;align-items:center;font-size:12px;color:rgba(255,255,255,0.78);">
              <span>Universal SKILL.md Format</span>
              <span>Instant Commercial Download</span>
            </div>
          </div>
          <div class="pp-thumbs" id="ppThumbs">
            ${galleryViews.map((gv, i) => `<button type="button" class="pp-thumb ${i === 0 ? "active" : ""}" data-tab="${i}">${gv.tab}</button>`).join("")}
          </div>
        </div>

        <div>
          <div class="pp-crumb"><a href="../../marketplace/">Marketplace</a> / ${wf.categoryLabel} / ${wf.title}</div>
          <span class="pp-cat-badge">${wf.categoryLabel}</span>
          <h1 class="pp-title">${wf.title}</h1>
          <p class="pp-tagline">${wf.summary}</p>

          <div class="pp-price-row">
            <span class="pp-price" id="ppLivePrice">${wf.priceDisplay}</span>
            <span class="pp-compare">${wf.compareAtDisplay}</span>
            <span class="pp-save-pill">INSTANT ZIP + SKILL.MD</span>
          </div>

          <ul class="pp-bullets">
            <li><span>⚡</span><span><strong>Plug-and-Play Setup:</strong> Drop into Claude Code, Antigravity, Cursor, Codex, or any agent in under 60 seconds.</span></li>
            <li><span>🧩</span><span><strong>Complete Infrastructure:</strong> Includes <code>SKILL.md</code> instructions + all ${wf.fileCount} supporting scripts, templates &amp; references.</span></li>
            <li><span>🛡️</span><span><strong>Battle-Tested Process:</strong> Deterministic guardrails so your agent delivers consistent results on the first run.</span></li>
            <li><span>🔑</span><span><strong>Full Commercial Rights:</strong> Use across unlimited internal or client projects with zero recurring royalties.</span></li>
          </ul>

          <div class="pp-edition-lbl">Select License or All-Access Pass</div>
          <div class="pp-editions" id="ppEditions">
            <button type="button" class="pp-ed-btn active" data-ed="Solo License" data-p="${wf.price}">
              <strong>Solo License</strong>
              <span>${wf.priceDisplay} one-time</span>
            </button>
            <button type="button" class="pp-ed-btn" data-ed="Team License (5 Seats)" data-p="${teamPrice}">
              <strong>Team (5 Seats)</strong>
              <span>${fmtPrice(teamPrice)} one-time</span>
            </button>
            <button type="button" class="pp-ed-btn" data-ed="ALL_ACCESS" data-p="199">
              <strong>All-Access Pass</strong>
              <span>$199/mo Pass</span>
            </button>
          </div>

          <div class="pp-atc-row">
            <button type="button" class="pp-atc-btn" id="heroAtcBtn">ADD TO CART — ${wf.priceDisplay}</button>
          </div>

          <div class="pp-pass-box">
            <div style="font-size:13px;line-height:1.4;">
              <strong>Want the entire workflow library (${MEMBERSHIP_OFFER.catalogValueDisplay} value)?</strong><br/>
              <span style="color:#cbd5e1;font-size:12px;">Unlock this workflow, every marketplace drop &amp; I.D.E.A. FREE.</span>
            </div>
            <button type="button" class="pp-pass-btn" id="heroPassBtn">Get All-Access ($199/mo) →</button>
          </div>

          <div class="pp-scarcity">
            <span>●</span>
            <span>Instant digital delivery · Ready to run inside I.D.E.A. or any AI agent immediately after checkout</span>
          </div>

          <div class="pp-acc">
            <details open>
              <summary>How to use this workflow with any AI agent <span>+</span></summary>
              <div class="pp-acc-body">
                1. Install via CLI command or switch to <strong>✨ Prompt</strong> mode to paste directly into I.D.E.A., Claude, Cursor, or Codex.<br/>
                2. Unzipped packages also drop cleanly into <code>~/.claude/skills/${wf.slug}/</code> or <code>.cursor/rules/</code>.
                ${cmdPromptBoxHtml("accordion", installCmd, wf.agentPrompt)}
              </div>
            </details>
            <details>
              <summary>What's included in the ZIP bundle (${wf.fileCount} ${wf.fileCount === 1 ? "file" : "files"}) <span>+</span></summary>
              <div class="pp-acc-body">
                ${wf.includedFiles.map((f) => `• <code>${f}</code>`).join("<br/>")}
                ${wf.fileCount > wf.includedFiles.length ? `<br/>• Plus ${wf.fileCount - wf.includedFiles.length} additional scripts &amp; reference modules.` : ""}
              </div>
            </details>
            <details>
              <summary>License &amp; updates policy <span>+</span></summary>
              <div class="pp-acc-body">
                Includes full commercial rights for internal and client projects. Single-workflow purchases receive lifetime access to the downloaded package; All-Access ($199/mo) members automatically receive every new update and workflow release.
              </div>
            </details>
          </div>
        </div>
      </div>
    </section>

    <!-- 2. ROTATING BENEFITS BAR -->
    <div class="pp-marquee-bar" aria-hidden="true">
      <div class="pp-marquee-track">
        ${[...marqueeItems, ...marqueeItems, ...marqueeItems, ...marqueeItems].map((m) => `<span>${m}</span>`).join("")}
      </div>
    </div>

    <!-- 3. HERO CTA -->
    <section class="pp-sec">
      <div class="pp-wrap pp-hero-cta">
        <h2 class="pp-h2">Stop Re-Prompting From Scratch. <span>Deploy ${wf.title}</span> In 60 Seconds.</h2>
        <p class="pp-lead">${wf.tagline} Every decision gate, script invocation, and quality check is pre-engineered inside a clean, portable skill package.</p>
        <button type="button" class="pp-atc-btn" id="midAtcBtn" style="max-width:380px;">GET ${wf.title.toUpperCase()} — ${wf.priceDisplay} →</button>
      </div>
    </section>

    <!-- 4. IMAGE WITH TEXT: HOW DOES THIS WORKFLOW WORK? -->
    <section class="pp-sec tinted">
      <div class="pp-wrap pp-2col">
        <div class="pp-diagram-card" style="background:${wf.bgGradient};">
          <div style="font-family:var(--mono);font-size:11px;color:${wf.accent};letter-spacing:0.14em;">EXECUTION PIPELINE</div>
          <div style="font-family:'Instrument Serif',Georgia,serif;font-size:34px;line-height:1.05;">${wf.title}</div>
          ${wf.processSteps.map((s, i) => `
            <div style="padding:12px 14px;border-radius:10px;background:rgba(0,0,0,0.34);border:1px solid rgba(255,255,255,0.14);font-size:13.5px;line-height:1.45;">
              <strong style="color:${wf.accent};font-family:var(--mono);margin-right:8px;">STEP 0${i + 1}</strong>${s}
            </div>`).join("")}
        </div>
        <div>
          <div class="pp-cat-badge">HOW DOES THIS WORK?</div>
          <h2 class="pp-h2">One portable skill file turns any AI model into a specialist.</h2>
          <p class="pp-lead" style="margin-bottom:14px;">Most teams waste hours writing fragile ad-hoc prompts that forget edge cases, break formatting, or skip QA checks. <strong>${wf.title}</strong> encodes the complete operating procedure directly in structured markdown and helper scripts.</p>
          <p style="font-size:15px;color:var(--ink-soft);line-height:1.65;">Simply point your AI agent at the folder, give it your project context or URL, and watch it execute Step 01 through Step 03 deterministically with full verification.</p>
        </div>
      </div>
    </section>

    <!-- 5. NUMBERED BENEFITS -->
    <section class="pp-sec">
      <div class="pp-wrap pp-2col">
        <div>
          <div class="pp-cat-badge">5 REASONS TEAMS INSTALL THIS</div>
          <h2 class="pp-h2">Built for real production workloads.</h2>
          <div class="pp-num-list">
            <div class="pp-num-item"><span class="pp-num-badge">1</span><div><strong>Works With Any AI Agent</strong><p style="font-size:14px;color:var(--muted);">Standardized SKILL.md runs smoothly in Claude Code, Google Antigravity, Cursor, Codex, Gemini CLI &amp; OpenClaw.</p></div></div>
            <div class="pp-num-item"><span class="pp-num-badge">2</span><div><strong>Deterministic Step-by-Step Process</strong><p style="font-size:14px;color:var(--muted);">Eliminates guesswork with explicit execution phases, inputs, and output schemas.</p></div></div>
            <div class="pp-num-item"><span class="pp-num-badge">3</span><div><strong>Zero SaaS Subscription Lock-In</strong><p style="font-size:14px;color:var(--muted);">You download and own the actual files locally—run them on your own machine or CI pipeline.</p></div></div>
            <div class="pp-num-item"><span class="pp-num-badge">4</span><div><strong>Built-In QA &amp; Guardrails</strong><p style="font-size:14px;color:var(--muted);">Prevents common LLM mistakes before outputs ever reach your customers or production repo.</p></div></div>
            <div class="pp-num-item"><span class="pp-num-badge">5</span><div><strong>Instant ROI From Run #1</strong><p style="font-size:14px;color:var(--muted);">Saves hours of engineering and prompt-iteration time the very first day you deploy it.</p></div></div>
          </div>
        </div>
        <div class="pp-diagram-card" style="background:#111827;">
          <div style="font-family:var(--mono);font-size:11px;color:#38bdf8;letter-spacing:0.14em;">READY-TO-RUN INVOCATION (COMMAND / PROMPT)</div>
          ${cmdPromptBoxHtml("section5", installCmd, wf.agentPrompt)}
          <div style="font-size:13px;color:#cbd5e1;">No proprietary cloud lock-in. Runs cleanly inside I.D.E.A. or wherever your agents already work.</div>
        </div>
      </div>
    </section>

    <!-- 6. AGENT COMPATIBILITY 4-COLUMN GRID -->
    <section class="pp-sec tinted">
      <div class="pp-wrap">
        <div style="text-align:center;max-width:680px;margin:0 auto 28px;">
          <div class="pp-cat-badge">DROP-IN AGENT COMPATIBILITY</div>
          <h2 class="pp-h2">Run ${wf.title} inside your existing AI stack.</h2>
        </div>
        <div class="pp-4col">
          <div class="pp-agent-card"><strong style="color:var(--brand);">Claude Code</strong><p style="font-size:13.5px;color:var(--muted);">Place inside <code>~/.claude/skills/</code> and invoke directly in terminal sessions.</p></div>
          <div class="pp-agent-card"><strong style="color:var(--brand);">Google Antigravity</strong><p style="font-size:13.5px;color:var(--muted);">Drop into <code>~/.gemini/config/skills/</code> for automatic skill discovery.</p></div>
          <div class="pp-agent-card"><strong style="color:var(--brand);">Cursor &amp; Windsurf</strong><p style="font-size:13.5px;color:var(--muted);">Reference <code>SKILL.md</code> via <code>@</code> or project rules for guided execution.</p></div>
          <div class="pp-agent-card"><strong style="color:var(--brand);">Codex / ChatGPT / MCP</strong><p style="font-size:13.5px;color:var(--muted);">Upload the ZIP or paste the skill prompt into any agent workspace.</p></div>
        </div>
      </div>
    </section>

    <!-- 7. AS SEEN ON / COMPATIBLE RUNTIMES MARQUEE -->
    <div class="pp-seen-bar" aria-hidden="true">
      <div class="pp-seen-track">
        ${[...runtimeNames, ...runtimeNames, ...runtimeNames, ...runtimeNames].map((r) => `<span>◆ ${r}</span>`).join("")}
      </div>
    </div>

    <!-- 8. ANIMATED SVG STATISTICS -->
    <section class="pp-sec" id="ppStatsSec">
      <div class="pp-wrap">
        <div style="text-align:center;max-width:660px;margin:0 auto 28px;">
          <div class="pp-cat-badge">INFRASTRUCTURE SPECS</div>
          <h2 class="pp-h2">Engineered for speed and portability.</h2>
        </div>
        <div class="pp-stats-grid">
          ${stats.map((st, idx) => `
            <div class="pp-stat-card">
              <div class="pp-ring" data-target="${st.val}" data-suffix="${st.suffix}" data-idx="${idx}">
                <svg viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="42" fill="none" stroke="#e5e7eb" stroke-width="8" />
                  <circle class="pp-ring-prog" cx="50" cy="50" r="42" fill="none" stroke="#3b5bdb" stroke-width="8" stroke-linecap="round" stroke-dasharray="264" stroke-dashoffset="264" />
                </svg>
                <div class="pp-ring-val">0${st.suffix}</div>
              </div>
              <p style="font-size:13.5px;color:var(--ink-soft);line-height:1.45;">${st.label}</p>
            </div>`).join("")}
        </div>
      </div>
    </section>

    <!-- 9. FEATURE CARDS (3 COLORED-TITLE CARDS) -->
    <section class="pp-sec tinted">
      <div class="pp-wrap">
        <div style="text-align:center;max-width:680px;margin:0 auto 28px;">
          <div class="pp-cat-badge">INSIDE THE WORKFLOW</div>
          <h2 class="pp-h2">Three pillars engineered into every run.</h2>
        </div>
        <div class="pp-3col">
          ${wf.processSteps.map((s, i) => {
            const colors = ["#3b5bdb", "#0f766e", "#9333ea"];
            const titles = ["01 · Structured Intake & Context", "02 · Automated Execution Engine", "03 · Verified Production Output"];
            return `
              <div class="pp-feat-card">
                <div class="pp-feat-top" style="background:${wf.bgGradient};">PHASE 0${i + 1} · ${wf.backdropWord}</div>
                <div class="pp-feat-body">
                  <h3 style="color:${colors[i % 3]};">${titles[i]}</h3>
                  <p>${s}</p>
                </div>
              </div>`;
          }).join("")}
        </div>
      </div>
    </section>

    <!-- 10. PRODUCT DIFFERENCES COMPARISON TABLE -->
    <section class="pp-sec">
      <div class="pp-wrap pp-2col">
        <div>
          <div class="pp-cat-badge">WHY IMPLEMENTO WORKFLOWS</div>
          <h2 class="pp-h2">The difference between fragile chat prompts and real AI infrastructure.</h2>
          <p class="pp-lead">Stop burning tokens and afternoons trying to get an AI agent to follow complex multi-step processes reliably.</p>
          <button type="button" class="pp-atc-btn" id="diffAtcBtn" style="max-width:340px;">ADD TO CART — ${wf.priceDisplay}</button>
        </div>
        <div>
          <table class="pp-diff-table">
            <thead>
              <tr>
                <th>Capability</th>
                <th class="us">${wf.title}</th>
                <th>Ad-Hoc Prompting</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>Portable SKILL.md + scripts bundle</td><td class="us">✓</td><td class="them">✗</td></tr>
              <tr><td>Works across Claude, Cursor, Antigravity &amp; Codex</td><td class="us">✓</td><td class="them">✗</td></tr>
              <tr><td>Deterministic step-by-step QA gates</td><td class="us">✓</td><td class="them">✗</td></tr>
              <tr><td>Reusable across unlimited projects</td><td class="us">✓</td><td class="them">✗</td></tr>
              <tr><td>Included in $199/mo All-Access Pass (Full Library)</td><td class="us">✓</td><td class="them">✗</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- 11. HAPPINESS GUARANTEE BLUE BANNER -->
    <section class="pp-sec">
      <div class="pp-wrap">
        <div class="pp-guarantee">
          <div>
            <div style="font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;opacity:0.85;margin-bottom:8px;">IMPLEMENTO INFRASTRUCTURE GUARANTEE</div>
            <h2 class="pp-h2" style="color:#ffffff;">Instant delivery. Portable forever.</h2>
            <p style="font-size:15px;line-height:1.6;opacity:0.92;">Download your complete ZIP + <code>SKILL.md</code> bundle immediately after checkout, or upgrade to the <strong>$199/month All-Access Pass</strong> to unlock the entire marketplace library + I.D.E.A. FREE today.</p>
            <div class="pp-pay-icons">
              <span class="pp-pay-pill">VISA</span>
              <span class="pp-pay-pill">Mastercard</span>
              <span class="pp-pay-pill">AMEX</span>
              <span class="pp-pay-pill">Stripe Secure</span>
              <span class="pp-pay-pill">Debit Card</span>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;">
            <button type="button" id="guarAtcBtn" style="padding:15px 20px;border-radius:var(--radius);border:none;background:#ffffff;color:var(--brand);font-size:14.5px;font-weight:700;cursor:pointer;">Buy ${wf.title} — ${wf.priceDisplay} →</button>
            <button type="button" id="guarPassBtn" style="padding:13px 20px;border-radius:var(--radius);border:1.5px solid rgba(255,255,255,0.65);background:transparent;color:#ffffff;font-size:13.5px;font-weight:700;cursor:pointer;">Or Unlock All Workflows — $199/mo →</button>
          </div>
        </div>
      </div>
    </section>

    <!-- 12. RECOMMENDED WORKFLOWS (5-ITEM CAROUSEL) -->
    <section class="pp-sec tinted">
      <div class="pp-wrap">
        <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-bottom:22px;">
          <div>
            <div class="pp-cat-badge">PAIR WITH THIS WORKFLOW</div>
            <h2 class="pp-h2" style="margin-bottom:0;">Recommended AI Workflows</h2>
          </div>
          <a href="../../marketplace/" style="font-size:13.5px;font-weight:700;color:var(--brand);">Browse Marketplace →</a>
        </div>
        <div class="pp-rec-grid">
          ${recommended.map((r) => `
            <a class="pp-rec-card" href="../${r.slug}/">
              <div class="pp-rec-thumb" style="background:${r.bgGradient};">
                <span style="font-family:var(--mono);font-size:10px;opacity:0.8;">#${r.num}</span>
                <span style="font-family:'Instrument Serif',Georgia,serif;font-size:22px;letter-spacing:0.06em;">${r.backdropWord}</span>
              </div>
              <div class="pp-rec-body">
                <div class="pp-rec-title">${r.title}</div>
                <div style="font-size:11.5px;color:var(--muted);">${r.categoryLabel}</div>
                <div class="pp-rec-price">${r.priceDisplay}</div>
              </div>
            </a>`).join("")}
        </div>
      </div>
    </section>

    <!-- 13. FIXED BOTTOM STICKY CART BAR -->
    <div class="pp-sticky-bar">
      <div class="pp-sticky-inner">
        <div class="pp-sticky-left">
          <div class="pp-sticky-thumb" style="background:${wf.bgGradient};">${wf.backdropWord.slice(0, 6)}</div>
          <div style="min-width:0;">
            <div style="font-size:14.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${wf.title}</div>
            <div style="font-size:12px;color:var(--muted);" id="stickySub">${wf.priceDisplay} · Solo License · Any AI Agent</div>
          </div>
        </div>
        <div class="pp-sticky-actions">
          <button type="button" class="pp-bag-btn" id="stickyAtcBtn" style="padding:11px 20px;font-size:13.5px;">Add to Cart — ${wf.priceDisplay}</button>
        </div>
      </div>
    </div>
  `;

  // Wire Gallery Tabs + Command/Prompt toggles
  const stageEl = document.getElementById("ppVisualStage");
  function renderTab() {
    stageEl.innerHTML = galleryViews[activeTab].render();
    wireCmdPromptBoxes(stageEl);
    document.querySelectorAll("#ppThumbs .pp-thumb").forEach((b, i) => b.classList.toggle("active", i === activeTab));
  }
  document.querySelectorAll("#ppThumbs .pp-thumb").forEach((b) => {
    b.addEventListener("click", () => { activeTab = Number(b.dataset.tab); renderTab(); });
  });
  renderTab();
  wireCmdPromptBoxes(root);

  // Wire License / Membership Selector
  const livePriceEl = document.getElementById("ppLivePrice");
  const heroAtc = document.getElementById("heroAtcBtn");
  const stickyAtc = document.getElementById("stickyAtcBtn");
  const stickySub = document.getElementById("stickySub");

  function syncSelection() {
    const isAll = activeEdition === "ALL_ACCESS";
    const pStr = isAll ? "$199/mo" : fmtPrice(activePrice);
    livePriceEl.textContent = pStr;
    heroAtc.textContent = isAll ? "ADD ALL-ACCESS MEMBERSHIP — $199/MO" : `ADD TO CART — ${pStr}`;
    stickyAtc.textContent = isAll ? "Add All-Access — $199/mo" : `Add to Cart — ${pStr}`;
    stickySub.textContent = isAll ? "$199/mo · Full Library + I.D.E.A. Included" : `${pStr} · ${activeEdition} · Any AI Agent`;
  }

  document.querySelectorAll("#ppEditions .pp-ed-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#ppEditions .pp-ed-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeEdition = btn.dataset.ed;
      activePrice = Number(btn.dataset.p);
      syncSelection();
    });
  });

  function triggerAdd() {
    if (activeEdition === "ALL_ACCESS") cart.addMembership();
    else cart.addWorkflow(wf.slug, activeEdition);
  }

  document.getElementById("hdrBagBtn").addEventListener("click", () => cart.open());
  heroAtc.addEventListener("click", triggerAdd);
  stickyAtc.addEventListener("click", triggerAdd);
  document.getElementById("midAtcBtn").addEventListener("click", () => cart.addWorkflow(wf.slug, "Solo License"));
  document.getElementById("diffAtcBtn").addEventListener("click", () => cart.addWorkflow(wf.slug, "Solo License"));
  document.getElementById("guarAtcBtn").addEventListener("click", () => cart.addWorkflow(wf.slug, "Solo License"));
  document.getElementById("heroPassBtn").addEventListener("click", () => cart.addMembership());
  document.getElementById("guarPassBtn").addEventListener("click", () => cart.addMembership());

  // Wire Animated SVG Stat Circles on IntersectionObserver (matches product-page-builder spec)
  const statsSec = document.getElementById("ppStatsSec");
  let animated = false;
  function animateRings() {
    if (animated) return;
    animated = true;
    document.querySelectorAll(".pp-ring").forEach((ring) => {
      const target = Number(ring.dataset.target || 100);
      const suffix = ring.dataset.suffix || "";
      const prog = ring.querySelector(".pp-ring-prog");
      const valEl = ring.querySelector(".pp-ring-val");
      const pctFill = target > 100 ? 100 : (target < 20 ? 88 : target);
      const start = performance.now();
      const dur = 950;
      function frame(now) {
        const t = Math.min(1, (now - start) / dur);
        const ease = 1 - Math.pow(1 - t, 3);
        valEl.textContent = `${Math.round(target * ease)}${suffix}`;
        prog.style.strokeDashoffset = String(264 - (264 * (pctFill / 100) * ease));
        if (t < 1) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
  }
  if ("IntersectionObserver" in window && statsSec) {
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { animateRings(); io.disconnect(); }
    }, { threshold: 0.25 });
    io.observe(statsSec);
  } else {
    animateRings();
  }
}
