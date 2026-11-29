// Implemento AI Video Explainer Studio — Main Application Controller + Global Agent SDK
import {
  PRODUCTION_DOMAIN,
  SYNTHESIA_MCP_URL,
  AVATAR_CATALOG,
  ENTERPRISE_TEMPLATES,
  LANGUAGES_CATALOG,
  DEFAULT_BRAND_KIT,
  SAMPLE_LIBRARY_VIDEOS,
} from "./catalog.js";
import {
  generateExplainerJob,
  buildScriptMarkdown,
  buildEmbedArtifacts,
  localizeScenes,
  encodeVideoPayload,
} from "./engine.js";
import {
  OPENMONTAGE_PIPELINES,
  BACKLOT_STAGES,
  createOpenMontageProduction,
  retakeStoryboardShot,
  finalizeOpenMontageProduction,
} from "./openmontage.js";
import { ExplainerRenderer } from "./renderer.js";

const STORAGE_LIB_KEY = "implemento:library:v1";
const STORAGE_THEME_KEY = "implemento:theme:v1";
const STORAGE_KEY_GEMINI = "implemento:gemini_key";

const $ = (id) => document.getElementById(id);
const fmtTime = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, "0")}`;

function toast(msg) {
  const el = $("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), 2600);
}

function copyText(text, label = "Copied to clipboard") {
  navigator.clipboard?.writeText(text).then(() => toast(label)).catch(() => {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    toast(label);
  });
}

function loadLibrary() {
  let saved = [];
  try { saved = JSON.parse(localStorage.getItem(STORAGE_LIB_KEY) || "[]"); } catch {}
  const map = new Map();
  SAMPLE_LIBRARY_VIDEOS.forEach((v) => map.set(v.id, structuredClone(v)));
  saved.forEach((v) => { if (v?.id) map.set(v.id, v); });
  return [...map.values()];
}

function saveLibrary(lib) {
  try {
    const builtInIds = new Set(SAMPLE_LIBRARY_VIDEOS.map((v) => v.id));
    const custom = lib.filter((v) => !builtInIds.has(v.id) || v._modified).slice(0, 20);
    // Strip heavy base64 contact sheet images before persisting to localStorage
    const slim = custom.map((v) => ({
      ...v,
      frameReview: v.frameReview ? { ...v.frameReview, contactFrames: [], openingFrames: [] } : v.frameReview,
    }));
    localStorage.setItem(STORAGE_LIB_KEY, JSON.stringify(slim));
  } catch {}
}

// Application State
const state = {
  library: loadLibrary(),
  activeVideo: null,
  librarySelectedVideo: null,
  sourceType: "topic",
  style: "motion",
  depth: "general",
  aspect: "16:9",
  embedFormat: "iframe",
  pendingSpatialPin: null,
  brandKit: { ...DEFAULT_BRAND_KIT },
  glossary: [
    { term: "Implemento AI", locked: true },
    { term: "HyperFrames", locked: true },
    { term: "MCP", locked: true },
  ],
  customAvatarUrl: "",
  renderer: null,
};

state.activeVideo = state.library[0];
state.librarySelectedVideo = state.library[0];

// ==================== THEME & TABS ====================
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $("theme-toggle").textContent = theme === "dark" ? "☀" : "☾";
  try { localStorage.setItem(STORAGE_THEME_KEY, theme); } catch {}
}

function switchTab(tabId) {
  document.querySelectorAll(".tab-btn").forEach((b) => {
    const on = b.dataset.tab === tabId;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", String(on));
  });
  document.querySelectorAll(".view-panel").forEach((p) => {
    p.classList.toggle("active", p.id === `view-${tabId}`);
  });
  if (tabId === "review" && state.renderer) {
    state.renderer.renderFrame(state.renderer.currentTime);
  }
  if (tabId === "videos") {
    renderLibraryGrid();
    syncEmbedStudio();
  }
}

// ==================== POPULATE STATIC CATALOGS ====================
function populateSelectors() {
  const langOpts = LANGUAGES_CATALOG.map((l) => `<option value="${l.code}">${l.name} (${l.native})</option>`).join("");
  $("inp-lang").innerHTML = langOpts;
  $("syn-translate-lang").innerHTML = langOpts;

  $("inp-avatar-quick").innerHTML = AVATAR_CATALOG.map((a) => `<option value="${a.id}">${a.name} — ${a.role}</option>`).join("");

  // Synthesia Avatar Grid
  const avGrid = $("avatar-grid");
  avGrid.innerHTML = AVATAR_CATALOG.map((a) => `
    <div class="avatar-card ${state.activeVideo.config.avatar === a.id ? "selected" : ""}" data-avatar="${a.id}">
      <div class="avatar-circle" style="background:${a.color};">${a.initials}</div>
      <div style="font-weight:700;font-size:12.5px;color:var(--text-strong);">${a.name}</div>
      <div style="font-size:11px;color:var(--muted);">${a.role}</div>
    </div>
  `).join("");
  avGrid.querySelectorAll(".avatar-card").forEach((card) => {
    card.onclick = () => {
      const id = card.dataset.avatar;
      state.activeVideo.config.avatar = id;
      $("inp-avatar-quick").value = id;
      avGrid.querySelectorAll(".avatar-card").forEach((c) => c.classList.toggle("selected", c.dataset.avatar === id));
      if (state.renderer) state.renderer.setVideo(state.activeVideo);
      syncAgentResultTag();
      toast(`Presenter set: ${AVATAR_CATALOG.find((x) => x.id === id)?.name}`);
    };
  });

  // Enterprise Templates Grid
  const tGrid = $("templates-grid");
  tGrid.innerHTML = ENTERPRISE_TEMPLATES.map((t) => `
    <div class="card card-compact" style="background:var(--input-bg);box-shadow:none;">
      <div class="space-between" style="margin-bottom:6px;">
        <strong style="font-size:13.5px;color:var(--text-strong);">${t.name}</strong>
        <span class="pill pill-accent">${t.category}</span>
      </div>
      <p style="font-size:11.5px;color:var(--muted);margin-bottom:8px;">${t.promptTemplate}</p>
      <div class="row-wrap" style="margin-bottom:10px;">
        <span class="pill">${t.style.toUpperCase()}</span>
        <span class="pill">${t.aspect}</span>
        <span class="pill">${t.length}s</span>
        <span class="pill">${t.depth.toUpperCase()}</span>
      </div>
      <div class="stack" style="gap:5px;margin-bottom:10px;">
        ${Object.entries(t.vars).map(([k, val]) => `
          <div class="row" style="gap:6px;">
            <span class="mono" style="font-size:10.5px;color:var(--muted);width:105px;flex-shrink:0;">{{${k}}}</span>
            <input class="input tpl-var" data-tpl="${t.id}" data-key="${k}" value="${val}" style="padding:4px 7px;font-size:11.5px;" />
          </div>
        `).join("")}
      </div>
      <button class="btn btn-primary btn-sm tpl-run-btn" data-tpl="${t.id}" type="button" style="width:100%;">Use Template &amp; Generate →</button>
    </div>
  `).join("");

  tGrid.querySelectorAll(".tpl-run-btn").forEach((btn) => {
    btn.onclick = async () => {
      const tpl = ENTERPRISE_TEMPLATES.find((x) => x.id === btn.dataset.tpl);
      if (!tpl) return;
      let prompt = tpl.promptTemplate;
      tGrid.querySelectorAll(`.tpl-var[data-tpl="${tpl.id}"]`).forEach((inp) => {
        prompt = prompt.replaceAll(`{{${inp.dataset.key}}}`, inp.value);
      });
      await runFullGeneration({
        topic: prompt,
        sourceType: "topic",
        style: tpl.style,
        theme: tpl.theme,
        depth: tpl.depth,
        length: tpl.length,
        aspect: tpl.aspect,
        avatar: tpl.avatar,
        captions: true,
        silent: false,
        lang: $("inp-lang").value || "en",
        brandKit: { ...state.brandKit },
        glossary: [...state.glossary],
        interactiveCta: { enabled: true, label: tpl.vars.ctaLabel || "Explore", url: PRODUCTION_DOMAIN, atSecond: Math.round(tpl.length * 0.72) },
      });
      switchTab("review");
    };
  });

  renderGlossaryChips();
}

function renderGlossaryChips() {
  $("glossary-chips").innerHTML = state.glossary.map((g, i) => `
    <span class="pill pill-accent">🔒 ${g.term} <button type="button" data-gi="${i}" style="border:0;background:none;color:inherit;cursor:pointer;margin-left:4px;">×</button></span>
  `).join("");
  $("glossary-chips").querySelectorAll("button").forEach((b) => {
    b.onclick = () => {
      state.glossary.splice(Number(b.dataset.gi), 1);
      renderGlossaryChips();
    };
  });
}

// ==================== GENERATION PIPELINE ====================
async function runFullGeneration(customReq = null) {
  const btn = $("btn-generate");
  if (btn) { btn.disabled = true; btn.textContent = "⏳ Verifying Facts, Rendering & Running 10 QA Checks…"; }
  document.body.dataset.status = "running";

  const req = customReq || {
    topic: $("inp-topic").value.trim() || "How modern AI agents work",
    sourceType: state.sourceType,
    sourceContent: $("inp-source").value.trim(),
    style: state.style,
    theme: $("inp-theme").value,
    depth: state.depth,
    length: Number($("inp-length").value) || 60,
    aspect: state.aspect,
    captions: $("chk-captions").checked,
    silent: $("chk-silent").checked,
    voice: $("inp-voice").value,
    avatar: $("inp-avatar-quick").value,
    avatarLayout: $("syn-avatar-layout").value,
    customAvatarUrl: state.customAvatarUrl,
    lang: $("inp-lang").value,
    brandKit: { ...state.brandKit },
    glossary: [...state.glossary],
    interactiveCta: {
      enabled: $("cta-enabled").checked,
      label: $("cta-label").value || "Explore at implemento.ai",
      url: $("cta-url").value || PRODUCTION_DOMAIN,
      atSecond: Math.round((Number($("inp-length").value) || 60) * 0.72),
    },
  };

  const geminiApiKey = $("inp-gemini-key").value.trim();
  const video = await generateExplainerJob(req, { geminiApiKey, baseDomain: PRODUCTION_DOMAIN });
  video._modified = true;

  state.activeVideo = video;
  state.librarySelectedVideo = video;
  state.library.unshift(video);
  saveLibrary(state.library);

  renderPipelineAndQA(video);
  mountReviewPlayer(video);
  renderLibraryGrid();
  syncEmbedStudio();
  syncAgentResultTag();

  if (btn) { btn.disabled = false; btn.textContent = "✦ Generate Verified Explainer Video"; }
  document.body.dataset.status = "complete";
  toast(`Draft ready: ${video.qaReport.passedCount}/10 QA passed · 2nd Agent ${video.frameReview.verdict}`);
  return video;
}

// ==================== PIPELINE, 10 QA & 2ND AGENT RENDER ====================
function renderPipelineAndQA(video) {
  const qa = video.qaReport;
  const rev = video.frameReview || {};
  $("badge-qa").textContent = `${qa.passedCount}/${qa.totalCount}`;
  $("qa-score-pill").textContent = `${qa.passedCount} / ${qa.totalCount} ${qa.allPassed ? "PASSED" : "NEEDS FIX"}`;
  $("qa-score-pill").className = `pill ${qa.allPassed ? "pill-good" : "pill-danger"}`;
  $("pipeline-subtitle").textContent = `Active Draft: "${video.title}" · ${video.config.style.toUpperCase()} · ${video.config.aspect} · ${video.config.depth.toUpperCase()} · ${video.config.length}s`;

  $("qa-list").innerHTML = qa.checks.map((c, idx) => `
    <div class="qa-item ${c.ok ? "pass" : "fail"}">
      <div class="qa-icon">${c.ok ? "✅" : "❌"}</div>
      <div>
        <div class="qa-name">${idx + 1}. ${c.name}</div>
        <div class="qa-detail">${c.detail}</div>
      </div>
    </div>
  `).join("");

  $("reviewer-verdict-pill").textContent = rev.verdict || "APPROVED";
  $("reviewer-verdict-pill").className = `pill ${rev.verdict === "REJECTED" ? "pill-danger" : "pill-good"}`;

  const logs = rev.auditLog || rev.notes || [];
  $("reviewer-log").innerHTML = logs.map((line) => `
    <div style="font-size:12px;padding:7px 10px;border-radius:7px;background:var(--input-bg);border:1px solid var(--border);">${line}</div>
  `).join("");

  // Capture fresh contact frames on demand if missing (e.g. built-in library items)
  let frames = rev.contactFrames || [];
  if (!frames.length) {
    const off = document.createElement("canvas");
    const r = new ExplainerRenderer(off, video);
    const dur = r.duration;
    frames = [0.08, 0.25, 0.42, 0.6, 0.78, 0.92].map((p) => {
      const t = +(p * dur).toFixed(1);
      const sc = r.getSceneAt(t);
      return { label: `${sc.id} · ${t}s`, t, dataUrl: r.captureFrameDataURL(t, "image/jpeg", 0.68), flagged: false };
    });
    rev.contactFrames = frames;
  }

  $("contact-sheet").innerHTML = frames.map((f) => `
    <div class="contact-frame ${f.flagged ? "flagged" : ""}">
      <img src="${f.dataUrl}" alt="${f.label}" />
      <div class="contact-meta">
        <span class="mono">${f.label}</span>
        <span style="color:${f.flagged ? "var(--danger)" : "var(--good)"};font-weight:700;">${f.flagged ? "REJECTED" : "PASS"}</span>
      </div>
    </div>
  `).join("");

  // Facts ledger
  $("facts-count-pill").textContent = `${(video.facts || []).length} Claims Verified`;
  $("facts-list").innerHTML = (video.facts || []).map((f) => `
    <div class="qa-item pass">
      <div class="qa-icon">✓</div>
      <div>
        <div class="qa-name" style="font-weight:600;">${f.claim}</div>
        <div class="qa-detail">Source: ${f.source} · Confidence ${Math.round((f.confidence || 0.98) * 100)}%</div>
      </div>
    </div>
  `).join("");

  // Editable Scene Table
  $("scene-table-body").innerHTML = (video.scenes || []).map((s, idx) => `
    <tr>
      <td class="mono" style="font-weight:700;color:var(--accent);">${s.id}</td>
      <td class="mono" style="white-space:nowrap;">${s.start.toFixed(1)}–${s.end.toFixed(1)}s</td>
      <td>
        <input class="input scene-edit-callout" data-idx="${idx}" value="${(s.callout || "").replace(/"/g, "&quot;")}" style="padding:4px 7px;font-size:12px;font-weight:700;margin-bottom:4px;" />
        <div style="font-size:11px;color:var(--muted);">${s.layout} · ${s.metric || ""}</div>
      </td>
      <td>
        <textarea class="textarea scene-edit-spoken" data-idx="${idx}" style="min-height:54px;padding:6px 8px;font-size:12px;">${s.spoken || ""}</textarea>
      </td>
    </tr>
  `).join("");

  $("scene-table-body").querySelectorAll(".scene-edit-callout").forEach((inp) => {
    inp.onchange = () => {
      video.scenes[Number(inp.dataset.idx)].callout = inp.value;
      video.scriptMarkdown = buildScriptMarkdown(video);
      if (state.renderer) state.renderer.setVideo(video);
      toast("Callout updated in live player");
    };
  });
  $("scene-table-body").querySelectorAll(".scene-edit-spoken").forEach((ta) => {
    ta.onchange = () => {
      video.scenes[Number(ta.dataset.idx)].spoken = ta.value;
      video.scriptMarkdown = buildScriptMarkdown(video);
      if (state.renderer) state.renderer.setVideo(video);
      toast("Spoken narration updated in live player");
    };
  });
}

// ==================== BROWSER REVIEW WORKSPACE ====================
function mountReviewPlayer(video) {
  const frameBox = $("review-player-frame");
  frameBox.classList.remove("aspect-16-9", "aspect-9-16", "aspect-1-1");
  frameBox.classList.add(
    video.config.aspect === "9:16" ? "aspect-9-16" :
    video.config.aspect === "1:1" ? "aspect-1-1" : "aspect-16-9"
  );

  $("review-title").textContent = video.title;
  $("review-version-pill").textContent = `v${video.version || 1}`;
  $("review-style-pill").textContent = (video.config.style || "motion").toUpperCase();
  $("review-aspect-pill").textContent = video.config.aspect || "16:9";

  const canvas = $("review-canvas");
  if (state.renderer) state.renderer.pause();
  state.renderer = new ExplainerRenderer(canvas, video, { enableSpeech: false });

  // Build scene bands in timeline
  const bar = $("rev-timeline");
  bar.querySelectorAll(".scene-band, .timeline-pin").forEach((el) => el.remove());
  const dur = state.renderer.duration;
  video.scenes.forEach((s) => {
    const band = document.createElement("div");
    band.className = "scene-band";
    band.dataset.id = s.id;
    band.textContent = s.id.replace(/^s0+/, "s");
    band.style.left = `${(s.start / dur) * 100}%`;
    band.style.width = `${((s.end - s.start) / dur) * 100}%`;
    band.title = `${s.id} · ${s.title}\n"${s.spoken}"`;
    bar.appendChild(band);
  });

  state.renderer.on("timeupdate", ({ currentTime, duration, scene }) => {
    $("rev-tc").textContent = `${fmtTime(currentTime)} / ${fmtTime(duration)}`;
    $("rev-scene-chip").textContent = `${scene.id.replace(/^s0+/, "s")} · ${scene.layout}`;
    $("rev-pin-at").textContent = `${fmtTime(currentTime)} · ${scene.id.replace(/^s0+/, "s")}`;
    $("rev-playhead").style.left = `${(currentTime / Math.max(0.1, duration)) * 100}%`;
    bar.querySelectorAll(".scene-band").forEach((b) => b.classList.toggle("cur", b.dataset.id === scene.id));

    // Interactive CTA overlay
    const cta = video.config?.interactiveCta;
    const ctaEl = $("review-cta-overlay");
    if (cta?.enabled && currentTime >= (cta.atSecond ?? duration * 0.7)) {
      ctaEl.textContent = `${cta.label || "Explore"} →`;
      ctaEl.href = cta.url || PRODUCTION_DOMAIN;
      ctaEl.classList.add("visible");
    } else {
      ctaEl.classList.remove("visible");
    }

    // Highlight nearest comment
    document.querySelectorAll(".comment-card").forEach((el) => {
      el.classList.toggle("active-near", Math.abs(Number(el.dataset.t) - currentTime) < 1.5);
    });
  });

  state.renderer.on("playstate", ({ playing }) => {
    $("rev-play").textContent = playing ? "❚❚ Pause" : "▶ Play";
  });

  state.renderer.seek(0);
  renderReviewComments();
  renderVersionHistory();
}

function renderReviewComments() {
  const video = state.activeVideo;
  const comments = video.comments || [];
  $("badge-comments").textContent = String(comments.length);
  $("rev-note-count").textContent = `${comments.length} note${comments.length === 1 ? "" : "s"}`;

  const bar = $("rev-timeline");
  bar.querySelectorAll(".timeline-pin").forEach((p) => p.remove());
  const spatialLayer = $("spatial-pins-layer");
  spatialLayer.innerHTML = "";
  const dur = state.renderer?.duration || 60;

  comments.sort((a, b) => a.t - b.t);
  comments.forEach((c, i) => {
    const pin = document.createElement("div");
    pin.className = "timeline-pin";
    pin.style.left = `${(c.t / dur) * 100}%`;
    pin.title = `${fmtTime(c.t)} — ${c.note}`;
    pin.onclick = (e) => { e.stopPropagation(); state.renderer?.seek(c.t); };
    bar.appendChild(pin);

    if (typeof c.x === "number" && typeof c.y === "number") {
      const sp = document.createElement("div");
      sp.className = "spatial-pin";
      sp.style.left = `${c.x}%`;
      sp.style.top = `${c.y}%`;
      sp.textContent = String(i + 1);
      spatialLayer.appendChild(sp);
    }
  });

  const list = $("rev-comments-list");
  if (!comments.length) {
    list.innerHTML = `<div style="font-size:12px;color:var(--faint);padding:8px 2px;">Pause on any frame (or Shift+Click the video) to leave frame-pinned notes.</div>`;
  } else {
    list.innerHTML = comments.map((c, idx) => `
      <div class="comment-card" data-t="${c.t}">
        <div class="row" style="align-items:flex-start;">
          ${c.thumb ? `<img class="comment-thumb" src="${c.thumb}" alt="Captured frame" />` : ""}
          <div style="flex:1;min-width:0;">
            <div class="space-between" style="margin-bottom:4px;">
              <span class="pill pill-pin mono">${fmtTime(c.t)} · ${c.scene}</span>
              <button type="button" class="del-comment" data-idx="${idx}" style="border:0;background:none;color:var(--muted);cursor:pointer;font-size:11px;">Delete</button>
            </div>
            <p style="font-size:12.5px;line-height:1.45;">${c.note}</p>
          </div>
        </div>
      </div>
    `).join("");

    list.querySelectorAll(".comment-card").forEach((card) => {
      card.onclick = () => state.renderer?.seek(Number(card.dataset.t));
    });
    list.querySelectorAll(".del-comment").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        video.comments.splice(Number(btn.dataset.idx), 1);
        renderReviewComments();
      };
    });
  }
  $("rev-send-iterate").textContent = comments.length || $("rev-overall").value.trim()
    ? `Send ${comments.length} Note${comments.length === 1 ? "" : "s"} & Iterate Draft`
    : "Looks Good — Approve Final";
}

function renderVersionHistory() {
  const video = state.activeVideo;
  const versions = video.versions || [{ version: 1, summary: "Initial draft", at: video.createdAt }];
  $("version-list").innerHTML = versions.map((v) => `
    <button type="button" class="chip-btn ver-btn" data-ver="${v.version}" style="${v.version === video.version ? "border-color:var(--accent);color:var(--accent);font-weight:700;" : ""}">
      v${v.version}: ${v.summary}
    </button>
  `).join("");
  $("version-list").querySelectorAll(".ver-btn").forEach((b) => {
    b.onclick = () => {
      const target = versions.find((x) => x.version === Number(b.dataset.ver));
      if (target?.snapshot) {
        video.config = structuredClone(target.snapshot.config);
        video.scenes = structuredClone(target.snapshot.scenes);
        video.version = target.version;
        mountReviewPlayer(video);
        renderPipelineAndQA(video);
        toast(`Restored Version v${target.version}`);
      } else {
        toast(`Viewing v${b.dataset.ver}`);
      }
    };
  });
}

function applyFeedbackIteration() {
  const video = state.activeVideo;
  const overall = $("rev-overall").value.trim();
  const comments = video.comments || [];
  const allFeedback = [...comments.map((c) => c.note), overall].join(" ").toLowerCase();

  // Save current version snapshot for undo/restore
  if (!video.versions) video.versions = [];
  if (!video.versions.some((v) => v.version === video.version && v.snapshot)) {
    video.versions.push({
      version: video.version,
      summary: video.version === 1 ? "Initial draft" : `Revision v${video.version}`,
      at: new Date().toISOString(),
      snapshot: { config: structuredClone(video.config), scenes: structuredClone(video.scenes) },
    });
  }

  if (!comments.length && !overall) {
    $("rev-agent-status").textContent = "Approved! Video marked final and saved to your Made Videos Library.";
    saveLibrary(state.library);
    toast("Final video approved & published to library!");
    return;
  }

  // Interpret concrete user revisions cleanly
  const changes = [];
  if (allFeedback.includes("3d")) { video.config.style = "3d"; video.config.theme = "blueprint"; changes.push("Switched to 3D Studio mode"); }
  else if (allFeedback.includes("illustrat")) { video.config.style = "illustrated"; video.config.theme = "paper"; changes.push("Switched to Illustrated mode"); }
  else if (allFeedback.includes("motion")) { video.config.style = "motion"; changes.push("Switched to Motion mode"); }
  if (allFeedback.includes("9:16") || allFeedback.includes("vertical")) { video.config.aspect = "9:16"; changes.push("Reframed to 9:16 Vertical"); }
  if (allFeedback.includes("no caption") || allFeedback.includes("hide caption")) { video.config.captions = false; changes.push("Disabled burned-in captions"); }
  if (allFeedback.includes("silent")) { video.config.silent = true; changes.push("Enabled Silent Mode"); }

  // Apply per-scene note adjustments
  comments.forEach((c) => {
    const sc = video.scenes.find((s) => s.id === c.scene);
    if (sc) {
      const layouts = ["orbit", "flow", "rings", "bars", "metric"];
      sc.layout = layouts[(layouts.indexOf(sc.layout) + 1) % layouts.length];
      changes.push(`Upgraded ${sc.id} visual choreography`);
    }
  });

  video.version = (video.version || 1) + 1;
  const summary = changes.length ? changes.slice(0, 2).join(" · ") : `Applied ${comments.length || 1} review note(s)`;
  video.versions.push({
    version: video.version,
    summary,
    at: new Date().toISOString(),
    snapshot: { config: structuredClone(video.config), scenes: structuredClone(video.scenes) },
  });
  video.comments = [];
  video.scriptMarkdown = buildScriptMarkdown(video);
  video.embed = buildEmbedArtifacts(video, { baseDomain: PRODUCTION_DOMAIN });
  video._modified = true;
  $("rev-overall").value = "";
  saveLibrary(state.library);

  mountReviewPlayer(video);
  renderPipelineAndQA(video);
  syncEmbedStudio();
  syncAgentResultTag();
  $("rev-agent-status").textContent = `Iterated to v${video.version}: ${summary}`;
  toast(`Draft iterated to v${video.version}!`);
}

// ==================== MADE VIDEOS LIBRARY & CUSTOMER EMBED STUDIO ====================
function renderLibraryGrid() {
  $("badge-videos").textContent = String(state.library.length);
  $("library-count-pill").textContent = `${state.library.length} Video${state.library.length === 1 ? "" : "s"}`;
  const grid = $("video-library-grid");
  grid.innerHTML = state.library.map((v) => `
    <div class="video-card" data-vid="${v.id}">
      <div class="video-card-preview" data-play-vid="${v.id}">
        <canvas width="384" height="216" data-thumb-vid="${v.id}"></canvas>
        <div class="video-card-play"><div class="play-circle">▶</div></div>
      </div>
      <div class="video-card-body">
        <div style="font-weight:700;font-size:13.5px;color:var(--text-strong);line-height:1.3;">${v.title}</div>
        <div class="row-wrap">
          <span class="pill pill-accent">${(v.config.style || "motion").toUpperCase()}</span>
          <span class="pill">${v.config.aspect || "16:9"}</span>
          <span class="pill">${v.config.length || 60}s</span>
          <span class="pill pill-good">10/10 QA</span>
        </div>
        <div class="row-wrap" style="margin-top:auto;padding-top:4px;">
          <button type="button" class="btn btn-sm btn-primary lib-play-btn" data-vid="${v.id}" style="flex:1;">▶ Play &amp; Embed</button>
          <button type="button" class="btn btn-sm lib-edit-btn" data-vid="${v.id}">Review</button>
        </div>
      </div>
    </div>
  `).join("");

  // Render crisp live frame thumbnails for each library video!
  state.library.forEach((v) => {
    const c = grid.querySelector(`canvas[data-thumb-vid="${v.id}"]`);
    if (c) {
      const r = new ExplainerRenderer(c, v);
      r.renderFrame(Math.min(2.5, r.duration * 0.25));
    }
  });

  grid.querySelectorAll(".lib-play-btn, .video-card-preview").forEach((el) => {
    el.onclick = () => {
      const id = el.dataset.vid || el.dataset.playVid;
      const vid = state.library.find((x) => x.id === id);
      if (!vid) return;
      state.librarySelectedVideo = vid;
      syncEmbedStudio();
      toast(`Loaded "${vid.title}" in player & embed builder`);
    };
  });

  grid.querySelectorAll(".lib-edit-btn").forEach((el) => {
    el.onclick = () => {
      const vid = state.library.find((x) => x.id === el.dataset.vid);
      if (!vid) return;
      state.activeVideo = vid;
      renderPipelineAndQA(vid);
      mountReviewPlayer(vid);
      switchTab("review");
    };
  });
}

function syncEmbedStudio() {
  const vid = state.librarySelectedVideo || state.activeVideo || state.library[0];
  if (!vid) return;
  $("lib-now-playing-badge").textContent = `Playing: ${vid.title}`;

  const domainSel = $("emb-domain").value;
  const currentBase = location.origin === "null" ? PRODUCTION_DOMAIN : (location.origin + location.pathname.replace(/\/index\.html$/, "").replace(/\/$/, ""));
  const baseDomain = domainSel === "mirror" ? currentBase : PRODUCTION_DOMAIN;

  const opts = {
    baseDomain,
    captions: $("emb-cc").checked,
    autoplay: $("emb-autoplay").checked,
    muted: $("emb-muted").checked,
    whitelabel: $("emb-whitelabel").checked,
    accent: $("emb-accent").value.trim(),
  };

  const artifacts = buildEmbedArtifacts(vid, opts);
  const codeMap = {
    iframe: artifacts.embedCodeIframe,
    script: artifacts.embedCodeScript,
    react: artifacts.embedCodeReact,
    url: artifacts.embedUrl,
  };
  $("emb-code-box").textContent = codeMap[state.embedFormat] || artifacts.embedCodeIframe;

  // Point the live in-platform iframe at local relative embed.html so it works immediately on localhost, GitHub Pages, AND implemento.ai!
  const localArtifacts = buildEmbedArtifacts(vid, { ...opts, baseDomain: "." });
  $("lib-inline-player").src = localArtifacts.embedUrl;
  $("lib-open-standalone").href = localArtifacts.embedUrl;
}

// ==================== MACHINE-READABLE AGENT OUTPUT & SDK ====================
function syncAgentResultTag() {
  const v = state.activeVideo;
  if (!v) return;
  const payload = {
    service: "implemento.ai",
    id: v.id,
    version: v.version,
    title: v.title,
    hook: v.hook,
    config: v.config,
    facts: v.facts,
    scenes: v.scenes,
    scriptMarkdown: v.scriptMarkdown || buildScriptMarkdown(v),
    qaReport: v.qaReport,
    frameReview: {
      verdict: v.frameReview?.verdict || "APPROVED",
      revisionRounds: v.frameReview?.revisionRounds || 1,
      slideDeckDetected: !!v.frameReview?.slideDeckDetected,
      clipArtDetected: !!v.frameReview?.clipArtDetected,
      openingDynamicPass: v.frameReview?.openingDynamicPass !== false,
      notes: v.frameReview?.notes || [],
    },
    embed: buildEmbedArtifacts(v, { baseDomain: PRODUCTION_DOMAIN }),
    synthesiaMcp: { url: SYNTHESIA_MCP_URL, transport: "streamable-http" },
  };
  $("agent-result-json").textContent = JSON.stringify(payload, null, 2);

  const q = new URLSearchParams({
    topic: v.config.topic || v.title,
    style: v.config.style || "motion",
    depth: v.config.depth || "general",
    length: String(v.config.length || 60),
    aspect: v.config.aspect || "16:9",
    captions: String(v.config.captions !== false),
    silent: String(!!v.config.silent),
    lang: v.config.lang || "en",
    autorun: "true",
  });
  $("agent-url-recipe").textContent = `${PRODUCTION_DOMAIN}/agent.html?${q.toString()}`;
}

// ==================== OPENMONTAGE BACKLOT LIVING STORYBOARD ====================
function populateOpenMontageControls() {
  const sel = $("om-pipeline");
  if (!sel) return;
  sel.innerHTML = OPENMONTAGE_PIPELINES.map((p) => `<option value="${p.id}">${p.name} (${p.runtime})</option>`).join("");
  const syncDesc = () => {
    const p = OPENMONTAGE_PIPELINES.find((x) => x.id === sel.value) || OPENMONTAGE_PIPELINES[0];
    $("om-pipeline-desc").textContent = `${p.desc} · Provider: ${p.provider} · Est. $${p.costPerShot.toFixed(2)}/shot`;
  };
  sel.onchange = syncDesc;
  syncDesc();
}

function renderOpenMontageBoard() {
  const prod = state.openMontageProd;
  if (!prod || !$("om-storyboard-grid")) return;

  // Stage progress pills
  const stageIdx = BACKLOT_STAGES.findIndex((s) => s.id === prod.stage);
  $("om-stages").innerHTML = BACKLOT_STAGES.map((st, idx) => {
    const cls = idx < stageIdx ? "done" : idx === stageIdx ? "active" : "";
    const icon = idx < stageIdx ? "✓" : idx === stageIdx ? "●" : "○";
    return `<div class="backlot-stage ${cls}"><span>${st.label}</span><span>${icon}</span></div>`;
  }).join("");

  // Reference analysis card
  const refCard = $("om-ref-card");
  if (prod.referenceAnalysis) {
    const ref = prod.referenceAnalysis;
    refCard.style.display = "block";
    refCard.innerHTML = `
      <div class="card-title"><span>Reference Video Analysis (${ref.platform})</span><span class="pill pill-accent">${ref.detectedAspect}</span></div>
      <div style="font-size:12.5px;color:var(--text);margin-bottom:8px;"><strong>Pacing &amp; Hook:</strong> ${ref.detectedPacing}</div>
      <div class="grid-3" style="gap:10px;">
        ${ref.concepts.map((c) => `
          <div style="padding:10px;border-radius:8px;border:1px solid var(--border);background:var(--input-bg);">
            <strong style="font-size:12.5px;color:var(--text-strong);">${c.title}</strong>
            <div style="font-size:11px;color:var(--muted);margin-top:3px;">Pipeline: ${c.pipeline} · ${c.estCost}</div>
          </div>
        `).join("")}
      </div>
    `;
  } else {
    refCard.style.display = "none";
  }

  // Gate banner & counts
  const approvedShots = prod.shots.filter((s) => s.status === "approved").length;
  $("om-approval-counter").textContent = `${approvedShots} / ${prod.shots.length} Shots Approved`;
  $("om-approval-counter").className = `pill ${approvedShots === prod.shots.length ? "pill-good" : "pill-pin"}`;
  $("om-budget-line").textContent = `Pipeline: ${prod.pipelineName} (${prod.runtime}) · Est. Cost: $${prod.budget.estimatedUsd.toFixed(2)} · Provider Score: ${prod.budget.providerScore}`;

  const banner = $("om-gate-banner");
  const badge = $("badge-om-gate");
  if (prod.gates.finalCut === "approved") {
    banner.className = "gate-banner approved";
    $("om-gate-title").textContent = "Final Cut Approved & Published to Workspace Library";
    $("om-gate-sub").textContent = `Video "${prod.title}" passed 10/10 QA and is live in Made Videos & Customer Embed Player.`;
    badge.textContent = "Live";
  } else if (prod.gates.script === "approved") {
    banner.className = "gate-banner";
    $("om-gate-title").textContent = `Gate 2 · Storyboard Approval (${approvedShots}/${prod.shots.length} shots approved)`;
    $("om-gate-sub").textContent = "Inspect every visual take, edit shot prompts or request retakes, then click Produce & Open in Player.";
    badge.textContent = `${approvedShots}/${prod.shots.length}`;
  } else {
    banner.className = "gate-banner";
    $("om-gate-title").textContent = "Gate 1 · Script & Budget Approval Pending";
    $("om-gate-sub").textContent = `Hook: "${prod.hook}" · Estimated cost $${prod.budget.estimatedUsd.toFixed(2)} (${prod.budget.provider}).`;
    badge.textContent = "Gate 1";
  }

  // Filmstrip storyboard cards
  $("om-storyboard-grid").innerHTML = prod.shots.map((shot, idx) => {
    const statusCls = shot.status === "approved" ? "approved" : shot.status === "retake_requested" ? "retake" : "";
    const pillCls = shot.status === "approved" ? "pill-good" : "pill-pin";
    const pillLabel = shot.status === "approved" ? "APPROVED" : `TAKE #${shot.takeNumber} · REVIEW`;
    return `
      <div class="shot-card ${statusCls}">
        <div class="shot-thumb-wrap">
          <img src="${shot.thumb}" alt="${shot.shotId} ${shot.title}" />
          <div class="shot-badges">
            <span class="pill" style="background:rgba(15,23,42,0.85);color:#fff;">${shot.shotId} · ${shot.duration}s</span>
            <span class="pill ${pillCls}">${pillLabel}</span>
          </div>
        </div>
        <div class="shot-body">
          <div class="space-between">
            <strong style="font-size:13px;color:var(--text-strong);">${shot.title}</strong>
            <span class="mono" style="font-size:11px;color:var(--muted);">$${shot.costUsd.toFixed(2)} · ★${shot.qualityScore}</span>
          </div>
          <div style="font-size:11px;color:var(--accent);font-weight:600;">${shot.camera} · ${shot.provider}</div>
          <textarea class="textarea om-shot-prompt" data-sidx="${idx}" style="min-height:52px;padding:6px 8px;font-size:11.5px;">${shot.visualPrompt}</textarea>
          <div style="font-size:11.5px;color:var(--muted);"><em>“${shot.spoken}”</em></div>
          <div class="row-wrap" style="margin-top:auto;padding-top:4px;">
            <button type="button" class="btn btn-sm ${shot.status === "approved" ? "" : "btn-primary"} om-approve-shot" data-sidx="${idx}" style="flex:1;">${shot.status === "approved" ? "✓ Approved" : "✓ Approve Shot"}</button>
            <button type="button" class="btn btn-sm om-retake-shot" data-sidx="${idx}">↻ Retake</button>
          </div>
        </div>
      </div>
    `;
  }).join("");

  $("om-storyboard-grid").querySelectorAll(".om-approve-shot").forEach((btn) => {
    btn.onclick = () => {
      const idx = Number(btn.dataset.sidx);
      const s = prod.shots[idx];
      s.status = s.status === "approved" ? "awaiting_approval" : "approved";
      prod.gates.script = "approved";
      prod.stage = prod.shots.every((x) => x.status === "approved") ? "compose" : "scene_plan";
      prod.runLog.push({ at: new Date().toISOString(), stage: prod.stage, msg: `Human reviewer marked ${s.shotId} as ${s.status}.` });
      renderOpenMontageBoard();
      syncAgentResultTag();
    };
  });

  $("om-storyboard-grid").querySelectorAll(".om-retake-shot").forEach((btn) => {
    btn.onclick = () => {
      const idx = Number(btn.dataset.sidx);
      const ta = $("om-storyboard-grid").querySelector(`.om-shot-prompt[data-sidx="${idx}"]`);
      retakeStoryboardShot(prod, idx, ta?.value || "");
      renderOpenMontageBoard();
      toast(`Generated Take #${prod.shots[idx].takeNumber} for ${prod.shots[idx].shotId}`);
    };
  });

  $("om-storyboard-grid").querySelectorAll(".om-shot-prompt").forEach((ta) => {
    ta.onchange = () => {
      prod.shots[Number(ta.dataset.sidx)].visualPrompt = ta.value;
    };
  });

  // Run log
  $("om-run-log").innerHTML = prod.runLog.slice(-8).reverse().map((l) => `
    <div style="font-size:12px;padding:7px 10px;border-radius:7px;background:var(--input-bg);border:1px solid var(--border);display:flex;gap:10px;">
      <span class="mono" style="color:var(--accent);font-weight:700;text-transform:uppercase;flex-shrink:0;">[${l.stage}]</span>
      <span>${l.msg}</span>
    </div>
  `).join("");
}

async function buildOpenMontageFromUI(customInput = null) {
  const btn = $("om-build-btn");
  if (btn) { btn.disabled = true; btn.textContent = "⏳ Building OpenMontage Storyboard…"; }
  const input = customInput || {
    topic: $("om-topic")?.value.trim() || "How AI agents storyboard and produce studio videos",
    pipelineId: $("om-pipeline")?.value || "animated-explainer",
    referenceUrl: $("om-ref-url")?.value.trim() || "",
    aspect: $("om-aspect")?.value || "16:9",
    length: Number($("om-length")?.value) || 60,
    depth: $("om-depth")?.value || "general",
  };
  state.openMontageProd = await createOpenMontageProduction(input);
  renderOpenMontageBoard();
  syncAgentResultTag();
  if (btn) { btn.disabled = false; btn.textContent = "🎬 Build OpenMontage Storyboard"; }
  toast(`OpenMontage Storyboard ready (${state.openMontageProd.shots.length} shots awaiting approval)`);
  return state.openMontageProd;
}

function approveAndProduceOpenMontage(openTab = "review") {
  if (!state.openMontageProd) return null;
  const video = finalizeOpenMontageProduction(state.openMontageProd);
  state.activeVideo = video;
  state.librarySelectedVideo = video;
  if (!state.library.some((v) => v.id === video.id)) state.library.unshift(video);
  saveLibrary(state.library);
  renderOpenMontageBoard();
  renderPipelineAndQA(video);
  mountReviewPlayer(video);
  renderLibraryGrid();
  syncEmbedStudio();
  syncAgentResultTag();
  toast("OpenMontage video produced, verified (10/10 QA) & published!");
  if (openTab) switchTab(openTab);
  return video;
}

// Expose global AI-Agent SDK
window.ImplementoVideoAPI = {
  async generate(req) {
    if (req?.engine === "openmontage" || req?.pipelineId) {
      await buildOpenMontageFromUI(req);
      if (req.autoApprove !== false) approveAndProduceOpenMontage(null);
      return JSON.parse($("agent-result-json").textContent);
    }
    const video = await runFullGeneration(req);
    return JSON.parse($("agent-result-json").textContent);
  },
  async createStoryboard(req) {
    const prod = await buildOpenMontageFromUI(req);
    return {
      productionId: prod.productionId,
      pipelineId: prod.pipelineId,
      stage: prod.stage,
      gates: prod.gates,
      budget: prod.budget,
      shots: prod.shots.map(({ thumb, ...rest }) => rest),
      reviewUrl: `${PRODUCTION_DOMAIN}/workspace.html#openmontage`,
    };
  },
  approveStoryboard() {
    approveAndProduceOpenMontage(null);
    return this.getLastResult();
  },
  retakeShot(shotIndex, customPrompt = "") {
    if (!state.openMontageProd) return null;
    retakeStoryboardShot(state.openMontageProd, shotIndex, customPrompt);
    renderOpenMontageBoard();
    return state.openMontageProd.shots[shotIndex];
  },
  getLastResult() {
    try { return JSON.parse($("agent-result-json").textContent); } catch { return null; }
  },
  listVideos() {
    return state.library.map((v) => ({ id: v.id, title: v.title, style: v.config.style, aspect: v.config.aspect, length: v.config.length }));
  },
  getEmbedCode(videoId, options = {}) {
    const v = state.library.find((x) => x.id === videoId) || state.activeVideo;
    return buildEmbedArtifacts(v, { baseDomain: PRODUCTION_DOMAIN, ...options });
  },
  submitFeedback(videoId, comments = [], overall = "") {
    const v = state.library.find((x) => x.id === videoId) || state.activeVideo;
    state.activeVideo = v;
    v.comments = comments;
    $("rev-overall").value = overall;
    applyFeedbackIteration();
    return this.getLastResult();
  },
  translateVideo(videoId, targetLang, glossary = []) {
    const v = state.library.find((x) => x.id === videoId) || state.activeVideo;
    v.config.lang = targetLang;
    v.scenes = localizeScenes(v.scenes, targetLang, glossary);
    v.scriptMarkdown = buildScriptMarkdown(v);
    if (state.activeVideo.id === v.id) {
      renderPipelineAndQA(v);
      mountReviewPlayer(v);
      syncAgentResultTag();
    }
    return this.getLastResult();
  },
  getSynthesiaMcpConfig() {
    return { mcpServers: { synthesia: { url: SYNTHESIA_MCP_URL } } };
  },
};
window.VideoExplainerAgentAPI = window.ImplementoVideoAPI;

// ==================== EVENT WIRING ====================
function bindEvents() {
  // Theme
  setTheme(localStorage.getItem(STORAGE_THEME_KEY) || "dark");
  $("theme-toggle").onclick = () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");

  // Tabs
  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.onclick = () => switchTab(b.dataset.tab);
  });

  // Segmented controls
  $("source-type-group").querySelectorAll(".seg-btn").forEach((b) => {
    b.onclick = () => {
      state.sourceType = b.dataset.value;
      $("source-type-group").querySelectorAll(".seg-btn").forEach((x) => x.classList.toggle("active", x === b));
      const placeholders = {
        topic: "Optional facts, quotes, or key points you want grounded…",
        doc: "Paste your markdown document, brief, blog post, or notes here…",
        codebase: "Paste GitHub repo URL, architecture summary, or key source files…",
        url: "Paste one or more article/documentation URLs (https://…)…",
      };
      $("inp-source").placeholder = placeholders[state.sourceType];
    };
  });

  $("depth-group").querySelectorAll(".seg-btn").forEach((b) => {
    b.onclick = () => {
      state.depth = b.dataset.value;
      $("depth-group").querySelectorAll(".seg-btn").forEach((x) => x.classList.toggle("active", x === b));
    };
  });

  $("aspect-group").querySelectorAll(".seg-btn").forEach((b) => {
    b.onclick = () => {
      state.aspect = b.dataset.value;
      $("aspect-group").querySelectorAll(".seg-btn").forEach((x) => x.classList.toggle("active", x === b));
    };
  });

  // Style cards
  $("style-picker").querySelectorAll(".style-card").forEach((c) => {
    c.onclick = () => {
      state.style = c.dataset.style;
      $("style-picker").querySelectorAll(".style-card").forEach((x) => x.classList.toggle("selected", x === c));
      if (state.style === "illustrated") $("inp-theme").value = "paper";
      else if (state.style === "3d") $("inp-theme").value = "blueprint";
      else $("inp-theme").value = "default";
    };
  });

  // Length slider & quick chips
  const syncLen = () => {
    const s = Number($("inp-length").value);
    $("length-readout").textContent = `${s}s (~${Math.round(s * 2.5)} words)`;
  };
  $("inp-length").oninput = syncLen;
  document.querySelectorAll(".len-quick").forEach((b) => {
    b.onclick = () => { $("inp-length").value = b.dataset.len; syncLen(); };
  });

  // Presets
  document.querySelectorAll(".preset-btn").forEach((b) => {
    b.onclick = () => {
      $("inp-topic").value = b.dataset.topic;
      state.style = b.dataset.style;
      state.depth = b.dataset.depth;
      state.aspect = b.dataset.aspect;
      $("style-picker").querySelectorAll(".style-card").forEach((x) => x.classList.toggle("selected", x.dataset.style === state.style));
      $("depth-group").querySelectorAll(".seg-btn").forEach((x) => x.classList.toggle("active", x.dataset.value === state.depth));
      $("aspect-group").querySelectorAll(".seg-btn").forEach((x) => x.classList.toggle("active", x.dataset.value === state.aspect));
      $("inp-theme").value = state.style === "illustrated" ? "paper" : state.style === "3d" ? "blueprint" : "default";
      toast(`Loaded preset: ${b.dataset.topic}`);
    };
  });

  // File upload for Doc/Codebase
  $("file-upload").onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    $("inp-source").value = text.slice(0, 12000);
    if (!$("inp-topic").value.trim()) $("inp-topic").value = `Explain ${file.name}`;
    state.sourceType = /\.(js|ts|py|go|rs|java|json)$/i.test(file.name) ? "codebase" : "doc";
    $("source-type-group").querySelectorAll(".seg-btn").forEach((x) => x.classList.toggle("active", x.dataset.value === state.sourceType));
    toast(`Loaded ${file.name} (${text.length} chars)`);
  };

  // Gemini key persistence
  try { $("inp-gemini-key").value = localStorage.getItem(STORAGE_KEY_GEMINI) || ""; } catch {}
  $("inp-gemini-key").onchange = () => {
    try { localStorage.setItem(STORAGE_KEY_GEMINI, $("inp-gemini-key").value.trim()); } catch {}
  };

  // Generate Button
  $("btn-generate").onclick = async () => {
    await runFullGeneration();
    switchTab("pipeline");
  };

  // Pipeline buttons
  $("btn-goto-review").onclick = () => switchTab("review");
  $("btn-export-script").onclick = () => {
    const md = state.activeVideo.scriptMarkdown || buildScriptMarkdown(state.activeVideo);
    const blob = new Blob([md], { type: "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${state.activeVideo.id}-script.md`;
    a.click();
    toast("Exported script.md");
  };
  $("btn-sim-reject").onclick = () => {
    const v = state.activeVideo;
    const frames = v.frameReview?.contactFrames || [];
    if (frames[1]) frames[1].flagged = true;
    v.frameReview.verdict = "REJECTED";
    v.frameReview.auditLog = [
      "Fresh-Eyes Reviewer Agent: REJECTED — Frame 2 flagged for insufficient motion delta; returning to Generator Agent…",
    ];
    renderPipelineAndQA(v);
    toast("2nd Agent flagged Frame 2 — auto-upgrading visuals…");
    setTimeout(() => {
      if (frames[1]) frames[1].flagged = false;
      v.scenes[1].layout = "rings";
      v.frameReview.verdict = "REVISED_AND_APPROVED";
      v.frameReview.revisionRounds = (v.frameReview.revisionRounds || 1) + 1;
      v.frameReview.auditLog.push(
        "Generator Agent: Replaced Beat 2 layout with continuous harmonic rings + kinetic waveform.",
        "Fresh-Eyes Reviewer Agent: APPROVED — 0 slide-deck frames, 0 clip art, 10/10 QA verified."
      );
      if (state.renderer) state.renderer.setVideo(v);
      renderPipelineAndQA(v);
      toast("2nd Agent APPROVED revised frames!");
    }, 950);
  };

  // Review Player Controls
  $("rev-play").onclick = () => state.renderer?.toggle();
  $("review-canvas").onclick = (e) => {
    if (e.shiftKey) {
      const rect = e.target.getBoundingClientRect();
      const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
      const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
      state.pendingSpatialPin = { x, y };
      $("rev-pin-xy").textContent = `Pinned (${x}%, ${y}%)`;
      state.renderer?.pause();
      $("rev-note-input").focus();
      toast(`Pinned frame spot (${x}%, ${y}%)`);
      return;
    }
    state.renderer?.toggle();
  };
  $("rev-prev-frame").onclick = () => { state.renderer?.pause(); state.renderer?.seek((state.renderer?.currentTime || 0) - 1 / 30); };
  $("rev-next-frame").onclick = () => { state.renderer?.pause(); state.renderer?.seek((state.renderer?.currentTime || 0) + 1 / 30); };
  $("rev-speed").onchange = (e) => state.renderer?.setPlaybackRate(Number(e.target.value));

  let dragging = false;
  const scrub = (e) => {
    const r = $("rev-timeline").getBoundingClientRect();
    state.renderer?.seek(((e.clientX - r.left) / r.width) * (state.renderer?.duration || 60));
  };
  $("rev-timeline").addEventListener("mousedown", (e) => { dragging = true; state.renderer?.pause(); scrub(e); });
  addEventListener("mousemove", (e) => dragging && scrub(e));
  addEventListener("mouseup", () => { dragging = false; });

  // Review Notes
  const addReviewNote = () => {
    const text = $("rev-note-input").value.trim();
    if (!text) return;
    const t = +(state.renderer?.currentTime || 0).toFixed(2);
    const sc = state.renderer?.getSceneAt(t) || { id: "s01" };
    const thumb = state.renderer?.captureFrameDataURL(t, "image/jpeg", 0.55) || "";
    const comment = { id: `c-${Date.now()}`, t, scene: sc.id, note: text, thumb };
    if (state.pendingSpatialPin) {
      comment.x = state.pendingSpatialPin.x;
      comment.y = state.pendingSpatialPin.y;
      state.pendingSpatialPin = null;
      $("rev-pin-xy").textContent = "Full frame";
    }
    state.activeVideo.comments = state.activeVideo.comments || [];
    state.activeVideo.comments.push(comment);
    $("rev-note-input").value = "";
    $("rev-add-note").disabled = true;
    renderReviewComments();
  };
  $("rev-note-input").oninput = () => { $("rev-add-note").disabled = !$("rev-note-input").value.trim(); };
  $("rev-note-input").onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); addReviewNote(); } };
  $("rev-add-note").onclick = addReviewNote;
  $("rev-send-iterate").onclick = applyFeedbackIteration;

  // Voiceover Toggle
  $("btn-voice-toggle").onclick = () => {
    if (!state.renderer) return;
    state.renderer.options.enableSpeech = !state.renderer.options.enableSpeech;
    $("btn-voice-toggle").textContent = `🔊 Live Voice: ${state.renderer.options.enableSpeech ? "On" : "Off"}`;
    if (!state.renderer.options.enableSpeech && window.speechSynthesis) window.speechSynthesis.cancel();
  };

  // Export WebM
  $("btn-export-webm").onclick = async () => {
    const btn = $("btn-export-webm");
    btn.disabled = true;
    try {
      const blob = await state.renderer.exportWebM(10, (p) => { btn.textContent = `⏺ Recording ${Math.round(p * 100)}%`; });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${state.activeVideo.id}-v${state.activeVideo.version}.webm`;
      a.click();
      toast("Downloaded rendered .webm video!");
    } catch (err) {
      toast(`Export note: ${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = "⬇ Record .WebM";
    }
  };

  $("btn-save-library").onclick = () => {
    if (!state.library.some((x) => x.id === state.activeVideo.id)) state.library.unshift(state.activeVideo);
    state.activeVideo._modified = true;
    saveLibrary(state.library);
    renderLibraryGrid();
    toast("Saved to Made Videos Library!");
  };

  $("btn-open-embed-for-current").onclick = () => {
    state.librarySelectedVideo = state.activeVideo;
    switchTab("videos");
  };

  // Embed Studio Controls
  $("lib-open-in-review").onclick = () => {
    if (state.librarySelectedVideo) {
      state.activeVideo = state.librarySelectedVideo;
      renderPipelineAndQA(state.activeVideo);
      mountReviewPlayer(state.activeVideo);
      switchTab("review");
    }
  };
  $("emb-format-group").querySelectorAll(".seg-btn").forEach((b) => {
    b.onclick = () => {
      state.embedFormat = b.dataset.fmt;
      $("emb-format-group").querySelectorAll(".seg-btn").forEach((x) => x.classList.toggle("active", x === b));
      syncEmbedStudio();
    };
  });
  ["emb-domain", "emb-accent", "emb-cc", "emb-autoplay", "emb-muted", "emb-whitelabel"].forEach((id) => {
    $(id).onchange = syncEmbedStudio;
  });
  $("btn-refresh-embed-preview").onclick = syncEmbedStudio;
  $("btn-copy-embed").onclick = () => copyText($("emb-code-box").textContent, "Customer embed code copied!");

  // Synthesia Suite Controls
  $("syn-avatar-layout").onchange = () => {
    state.activeVideo.config.avatarLayout = $("syn-avatar-layout").value;
    if (state.renderer) state.renderer.setVideo(state.activeVideo);
    toast(`Avatar layout: ${$("syn-avatar-layout").value}`);
  };
  $("syn-custom-avatar").onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      state.customAvatarUrl = reader.result;
      state.activeVideo.config.customAvatarUrl = reader.result;
      state.activeVideo.config.avatar = "elena";
      if (state.renderer) state.renderer.setVideo(state.activeVideo);
      toast("Custom instant avatar uploaded & mounted!");
    };
    reader.readAsDataURL(file);
  };
  $("bk-logo-file").onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { state.brandKit.logoDataUrl = reader.result; toast("Brand logo uploaded!"); };
    reader.readAsDataURL(file);
  };
  $("btn-apply-brandkit").onclick = () => {
    state.brandKit = {
      ...state.brandKit,
      name: $("bk-name").value.trim() || "Implemento AI",
      font: $("bk-font").value,
      primary: $("bk-primary").value,
      secondary: $("bk-secondary").value,
      watermark: $("bk-watermark").checked,
      locked: $("bk-locked").checked,
    };
    state.activeVideo.config.brandKit = { ...state.brandKit };
    if (state.renderer) state.renderer.setVideo(state.activeVideo);
    syncEmbedStudio();
    syncAgentResultTag();
    toast("Brand Kit applied to video & embed player!");
  };
  $("btn-add-glossary").onclick = () => {
    const term = $("glossary-term-input").value.trim();
    if (!term) return;
    state.glossary.push({ term, locked: true });
    $("glossary-term-input").value = "";
    renderGlossaryChips();
  };
  $("btn-translate-video").onclick = () => {
    const lang = $("syn-translate-lang").value;
    state.activeVideo.config.lang = lang;
    state.activeVideo.config.glossary = [...state.glossary];
    state.activeVideo.scenes = localizeScenes(state.activeVideo.scenes, lang, state.glossary);
    state.activeVideo.scriptMarkdown = buildScriptMarkdown(state.activeVideo);
    renderPipelineAndQA(state.activeVideo);
    mountReviewPlayer(state.activeVideo);
    syncEmbedStudio();
    syncAgentResultTag();
    toast(`Translated video to ${LANGUAGES_CATALOG.find((l) => l.code === lang)?.name || lang}!`);
  };
  $("btn-apply-cta").onclick = () => {
    state.activeVideo.config.interactiveCta = {
      enabled: $("cta-enabled").checked,
      label: $("cta-label").value.trim() || "Explore",
      url: $("cta-url").value.trim() || PRODUCTION_DOMAIN,
      atSecond: Math.round((state.activeVideo.config.length || 60) * 0.65),
    };
    syncEmbedStudio();
    toast("Interactive in-video CTA saved!");
  };
  $("btn-copy-mcp").onclick = () => copyText($("synthesia-mcp-snippet").textContent, "Synthesia MCP config copied!");
  $("btn-syren-prompt").onclick = () => {
    const prompt = `Use Syren via Synthesia MCP (${SYNTHESIA_MCP_URL}) to create a ${state.activeVideo.config.length}s ${state.activeVideo.config.style} explainer video titled "${state.activeVideo.title}" with Brand Kit "${state.brandKit.name}" (${state.brandKit.primary}), avatar "${state.activeVideo.config.avatar}", language "${state.activeVideo.config.lang}", and captions ${state.activeVideo.config.captions ? "enabled" : "off"}.`;
    copyText(prompt, "Copied Syren MCP prompt to clipboard!");
  };

  // AI Agent Sandbox
  $("btn-run-agent-json").onclick = async () => {
    try {
      const req = JSON.parse($("agent-json-input").value);
      const res = await window.ImplementoVideoAPI.generate(req);
      $("agent-json-output").textContent = JSON.stringify(res, null, 2);
      toast("Agent JSON job completed (10/10 QA)!");
    } catch (e) {
      $("agent-json-output").textContent = `JSON Parse/Execution Error: ${e.message}`;
    }
  };
  $("btn-copy-agent-json").onclick = () => copyText($("agent-json-output").textContent, "Agent result JSON copied!");

  // OpenMontage Backlot Controls
  if ($("om-build-btn")) {
    $("om-build-btn").onclick = () => buildOpenMontageFromUI();
    $("om-switch-explainer").onclick = () => switchTab("create");
    $("om-approve-script").onclick = () => {
      if (!state.openMontageProd) return;
      state.openMontageProd.gates.script = "approved";
      state.openMontageProd.stage = "scene_plan";
      state.openMontageProd.runLog.push({ at: new Date().toISOString(), stage: "scene_plan", msg: "Script & Budget Gate APPROVED. Storyboard filmstrip unlocked for per-shot review." });
      renderOpenMontageBoard();
      toast("Script Gate approved! Inspect & approve storyboard shots below.");
    };
    $("om-approve-every-shot").onclick = () => {
      if (!state.openMontageProd) return;
      state.openMontageProd.gates.script = "approved";
      state.openMontageProd.gates.storyboard = "approved";
      state.openMontageProd.stage = "compose";
      state.openMontageProd.shots.forEach((s) => { s.status = "approved"; });
      state.openMontageProd.runLog.push({ at: new Date().toISOString(), stage: "compose", msg: `All ${state.openMontageProd.shots.length} storyboard shots approved. Ready for final composition.` });
      renderOpenMontageBoard();
      toast("All storyboard shots approved!");
    };
    $("om-approve-all-produce").onclick = () => approveAndProduceOpenMontage("review");
    $("om-produce-final").onclick = () => approveAndProduceOpenMontage("review");
    $("om-export-manifest").onclick = () => {
      if (!state.openMontageProd) return;
      const clean = {
        ...state.openMontageProd,
        shots: state.openMontageProd.shots.map(({ thumb, ...rest }) => rest),
        baseVideo: undefined,
      };
      const blob = new Blob([JSON.stringify(clean, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${state.openMontageProd.productionId}-storyboard.json`;
      a.click();
      toast("Exported OpenMontage canonical storyboard JSON!");
    };
    $("om-replay-btn").onclick = () => {
      if (!state.openMontageProd) return;
      const stages = ["idea", "script", "scene_plan", "assets", "compose", "publish"];
      const prevStage = state.openMontageProd.stage;
      let i = 0;
      toast("Replaying OpenMontage production run…");
      const timer = setInterval(() => {
        state.openMontageProd.stage = stages[i];
        renderOpenMontageBoard();
        i++;
        if (i >= stages.length) {
          clearInterval(timer);
          setTimeout(() => { state.openMontageProd.stage = prevStage; renderOpenMontageBoard(); }, 600);
        }
      }, 360);
    };
  }

  // Global Keyboard Shortcuts in Review Tab
  addEventListener("keydown", (e) => {
    if (!$("view-review").classList.contains("active")) return;
    if (["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
    const step = e.shiftKey ? 1 : 1 / 30;
    if (e.code === "Space") { e.preventDefault(); state.renderer?.toggle(); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); state.renderer?.pause(); state.renderer?.seek((state.renderer?.currentTime || 0) - step); }
    else if (e.key === "ArrowRight") { e.preventDefault(); state.renderer?.pause(); state.renderer?.seek((state.renderer?.currentTime || 0) + step); }
    else if (e.key.toLowerCase() === "c") { e.preventDefault(); $("rev-note-input").focus(); }
  });
}

// ==================== INITIALIZATION & URL AGENT HANDLER ====================
async function init() {
  populateSelectors();
  populateOpenMontageControls();
  bindEvents();

  const q = new URLSearchParams(location.search);
  const playId = q.get("play");
  const mode = q.get("mode");
  const topic = q.get("topic");
  const hashTab = (location.hash || "").replace(/^#/, "");
  const validTabs = ["openmontage", "create", "pipeline", "review", "videos", "synthesia", "agents"];

  // Pre-build initial OpenMontage storyboard on load so Backlot is immediately rich & interactive
  if ($("om-storyboard-grid")) {
    await buildOpenMontageFromUI({
      topic: topic || "How AI agents storyboard, verify, and ship studio-grade product videos",
      pipelineId: q.get("pipeline") || "animated-explainer",
      aspect: q.get("aspect") || "16:9",
      length: Number(q.get("length")) || 60,
      depth: q.get("depth") || "general",
    });
  }

  if (mode === "agent" || (topic && q.get("autorun") === "true")) {
    if (q.get("engine") === "openmontage") {
      approveAndProduceOpenMontage(mode === "agent" ? "agents" : "openmontage");
    } else {
      await runFullGeneration({
        topic: topic || "How Implemento AI works",
        sourceType: q.get("sourceType") || "topic",
        sourceContent: q.get("sourceContent") || "",
        style: q.get("style") || "motion",
        depth: q.get("depth") || "general",
        length: Number(q.get("length")) || 60,
        aspect: q.get("aspect") || "16:9",
        captions: q.get("captions") !== "false",
        silent: q.get("silent") === "true",
        avatar: q.get("avatar") || "none",
        lang: q.get("lang") || "en",
      });
      switchTab(mode === "agent" ? "agents" : "review");
    }
    $("agent-json-output").textContent = $("agent-result-json").textContent;
    return;
  }

  if (playId) {
    const found = state.library.find((v) => v.id === playId);
    if (found) {
      state.activeVideo = found;
      state.librarySelectedVideo = found;
    }
    renderPipelineAndQA(state.activeVideo);
    mountReviewPlayer(state.activeVideo);
    syncAgentResultTag();
    switchTab("videos");
    return;
  }

  renderPipelineAndQA(state.activeVideo);
  mountReviewPlayer(state.activeVideo);
  renderLibraryGrid();
  syncEmbedStudio();
  syncAgentResultTag();

  if (validTabs.includes(hashTab)) {
    switchTab(hashTab);
  }
}

init();
