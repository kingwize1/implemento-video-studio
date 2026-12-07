/**
 * Implemento AI Hidden Executive Admin Dashboard Logic
 * - Strict Admin Gate: darien@implemento.ai & coachg@vfoxisland.com
 * - Full Business Analytics + Live User DB Management + Google MCP Toolbox Status
 * - Interactive Glass Studio (Light/Dark, 3D Mode, Transparency/Blur/Radius, Accent Orbs, 3D Skyline)
 */
import {
  loginAdmin,
  getAdminSession,
  clearAdminSession,
  fetchAdminAnalytics,
  adminUpdateUserTier,
} from "./platform-api.js";

const loginScreen = document.getElementById("adminLoginScreen");
const dashViewport = document.getElementById("dashViewport");
const loginForm = document.getElementById("adminLoginForm");
const loginErr = document.getElementById("adminLoginErr");
const viewMount = document.getElementById("adminViewMount");
const cmdSearch = document.getElementById("cmdSearch");

let ANALYTICS = null;
let activeView = "overview";
let activeTierFilter = "all";
let chartMode = "trend"; // 'trend' | 'skyline'

function fmtMoney(n) {
  return "$" + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function updateClockNow() {
  const now = new Date();
  const cEl = document.getElementById("liveClock");
  const dEl = document.getElementById("liveDate");
  if (cEl) cEl.textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
  if (dEl) dEl.textContent = now.toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}
let clockTimerStarted = false;
function startClock() {
  updateClockNow();
  if (!clockTimerStarted) {
    clockTimerStarted = true;
    setInterval(updateClockNow, 15000);
  }
}

async function bootDashboard() {
  const sess = getAdminSession();
  if (!sess) {
    loginScreen.style.display = "flex";
    dashViewport.style.display = "none";
    return;
  }
  loginScreen.style.display = "none";
  dashViewport.style.display = "flex";

  const name = sess.user.name || "Admin";
  const initials = name.split(/\s+/).map((s) => s[0]).join("").slice(0, 2).toUpperCase();
  document.getElementById("admAvatar").textContent = initials;
  document.getElementById("admWelcome").textContent = `Welcome back, ${name}!`;

  ANALYTICS = await fetchAdminAnalytics();
  renderCurrentView();
  startClock();
}

function exportUsersCsv() {
  if (!ANALYTICS?.users) return;
  const rows = [["ID", "Name", "Email", "Company", "Tier", "TasksUsed", "Status", "CreatedAt"]];
  ANALYTICS.users.forEach((u) => rows.push([u.id, u.name, u.email, u.company || "", u.tier, u.tasksUsed || 0, u.status || "active", u.createdAt || ""]));
  const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "implemento-users-database.csv";
  a.click();
}

function renderOverview() {
  const k = ANALYTICS.kpis;
  const qTarget = 25000;
  const pct = Math.min(100, Math.max(8, Math.round((k.totalRevenue / qTarget) * 100)));
  const dashOffset = 283 - (283 * pct) / 100;

  // 12-month revenue series culminating in current live total
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const vals = [32, 41, 48, 52, 60, 55, 67, 72, 78, 84, 88, 98];

  // Revenue by tier for donut
  const tb = ANALYTICS.tierBreakdown || [];
  const totalTierRev = tb.reduce((s, r) => s + Number(r.total_usd || 0), 0) || 1;
  const tierLabels = {
    all199: "$199 All-Access",
    expert99: "$99 Expert Tier",
    starter19: "$19 Starter",
    trial1: "$1 7-Day Trial",
    workflow: "A La Carte Workflows",
  };
  const tierColors = ["#8B5CF6", "#38BDF8", "#EC4899", "#10B981", "#F59E0B"];

  viewMount.innerHTML = `
    <div class="row-hero">
      <!-- Card 1: Live Clock & Today's Revenue -->
      <div class="g-card">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span id="liveDate" style="font-size:12px;color:var(--muted);"></span>
          <span class="live-pill"><span class="live-dot"></span>Live</span>
        </div>
        <div class="clock-big" id="liveClock">00:00</div>
        <div style="font-size:12px;color:var(--muted);margin-bottom:4px;">Today's revenue (24h)</div>
        <div style="display:flex;align-items:center;gap:10px;">
          <span class="rev-big">${fmtMoney(k.todayRevenue)}</span>
          <span class="delta-pill">↗ +14.2%</span>
        </div>
        <svg viewBox="0 0 260 44" style="width:100%;height:38px;margin-top:10px;">
          <path d="M2,38 Q70,36 130,26 T256,8" fill="none" stroke="#818CF8" stroke-width="2.6" stroke-linecap="round"/>
          <circle cx="256" cy="8" r="3.5" fill="#A78BFA"/>
        </svg>
      </div>

      <!-- Card 2: Monthly MRR & Q4 Target Ring -->
      <div class="g-card">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-weight:700;font-size:14px;">◎ Monthly Target</span>
          <span class="kbd-pill">${ANALYTICS.mcpToolboxConnected ? "MCP Toolbox Live" : "SQLite + MCP Schema"}</span>
        </div>
        <div class="ring-wrap">
          <svg class="ring-svg" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="45" fill="none" stroke="rgba(148,163,184,0.22)" stroke-width="8"/>
            <circle cx="50" cy="50" r="45" fill="none" stroke="url(#ringGrad)" stroke-width="8" stroke-linecap="round"
              stroke-dasharray="283" stroke-dashoffset="${dashOffset}" transform="rotate(-90 50 50)"/>
            <defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#818CF8"/><stop offset="100%" stop-color="#38BDF8"/></linearGradient></defs>
            <text x="50" y="48" text-anchor="middle" fill="currentColor" font-size="18" font-weight="800">${pct}%</text>
            <text x="50" y="62" text-anchor="middle" fill="currentColor" opacity="0.65" font-size="8.5">achieved</text>
          </svg>
          <div style="display:flex;flex-direction:column;gap:10px;font-size:13px;">
            <div><div style="font-weight:800;font-size:18px;">${fmtMoney(k.mrr)}/mo</div><div style="font-size:11.5px;color:var(--muted);">Active MRR (${fmtMoney(k.arr)} ARR)</div></div>
            <div><div style="font-weight:800;font-size:16px;">${fmtMoney(k.totalRevenue)}</div><div style="font-size:11.5px;color:var(--muted);">Gross Closed Revenue</div></div>
          </div>
        </div>
      </div>

      <!-- Card 3: Monthly Revenue Bars -->
      <div class="g-card">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-weight:700;font-size:14px;">⚡ Monthly Revenue Trajectory</span>
          <span style="font-weight:800;font-size:18px;">${fmtMoney(k.totalRevenue)} <span style="font-size:11px;color:var(--muted);font-weight:600;">GROSS</span></span>
        </div>
        <div class="bars-12">
          ${months.map((m, i) => `
            <div class="bar-col">
              <div class="bar-pill ${i === 11 ? "active" : ""}" style="height:${vals[i]}%;"></div>
              <span class="bar-lbl">${m}</span>
            </div>`).join("")}
        </div>
      </div>
    </div>

    <!-- Row 2: 4 Sparkline KPI Cards -->
    <div class="row-kpis">
      <div class="g-card">
        <div class="kpi-top"><span>👥 Registered Users</span><span class="delta-pill">↗ Live DB</span></div>
        <div class="kpi-bottom">
          <div><div class="kpi-val">${k.totalUsers}</div><div class="kpi-sub">${k.activeSubscribers} active paid/trial</div></div>
          <svg class="spark-svg" viewBox="0 0 90 36"><path d="M2,30 L18,24 L34,26 L52,14 L70,18 L88,6" fill="none" stroke="#818CF8" stroke-width="2.4" stroke-linecap="round"/></svg>
        </div>
      </div>
      <div class="g-card">
        <div class="kpi-top"><span>💳 Avg. Revenue / User</span><span class="delta-pill">↗ +8.4%</span></div>
        <div class="kpi-bottom">
          <div><div class="kpi-val">${fmtMoney(k.arpu)}</div><div class="kpi-sub">across ${k.totalOrders} orders</div></div>
          <svg class="spark-svg" viewBox="0 0 90 36"><path d="M2,26 L20,28 L38,16 L54,20 L72,10 L88,8" fill="none" stroke="#38BDF8" stroke-width="2.4" stroke-linecap="round"/></svg>
        </div>
      </div>
      <div class="g-card">
        <div class="kpi-top"><span>🎯 /start Conversion</span><span class="delta-pill">↗ Funnel</span></div>
        <div class="kpi-bottom">
          <div><div class="kpi-val">${k.funnelConversionRate}%</div><div class="kpi-sub">${ANALYTICS.leads.length} captured leads</div></div>
          <svg class="spark-svg" viewBox="0 0 90 36"><path d="M2,24 L22,18 L40,22 L58,12 L74,14 L88,7" fill="none" stroke="#EC4899" stroke-width="2.4" stroke-linecap="round"/></svg>
        </div>
      </div>
      <div class="g-card">
        <div class="kpi-top"><span>🤖 I.D.E.A. Tasks Run</span><span class="delta-pill">↗ Gemini 4</span></div>
        <div class="kpi-bottom">
          <div><div class="kpi-val">${k.totalTasks}</div><div class="kpi-sub">${(ANALYTICS.modelUsage || []).length} active models</div></div>
          <svg class="spark-svg" viewBox="0 0 90 36"><path d="M2,28 L20,20 L38,22 L56,11 L74,14 L88,5" fill="none" stroke="#10B981" stroke-width="2.4" stroke-linecap="round"/></svg>
        </div>
      </div>
    </div>

    <!-- Row 3: Revenue Trend / 3D Skyline + Revenue by Tier Donut -->
    <div class="row-bottom">
      <div class="g-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div>
            <div style="font-weight:700;font-size:15px;">${chartMode === "skyline" ? "Revenue Skyline (3D)" : "Revenue vs Target"}</div>
            <div style="font-size:11.5px;color:var(--muted);">Filtered by: ${activeTierFilter === "all" ? "All Implemento Tiers" : (tierLabels[activeTierFilter] || activeTierFilter)}</div>
          </div>
          <div class="glass-pill-ctrl" style="padding:3px;">
            <button type="button" class="seg-btn ${chartMode === "trend" ? "active" : ""}" id="btnTrend">Trend</button>
            <button type="button" class="seg-btn ${chartMode === "skyline" ? "active" : ""}" id="btnSkyline">✦ Skyline 3D</button>
          </div>
        </div>

        ${chartMode === "skyline" ? `
          <div class="skyline-3d">
            ${[42, 58, 52, 74, 68, 86, 94, 78, 108, 122, 138, 165].map((h) => `<div class="sky-bar" style="height:${h}px;"></div>`).join("")}
          </div>
        ` : `
          <svg viewBox="0 0 640 200" style="width:100%;height:200px;margin-top:12px;">
            <defs>
              <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#6366F1" stop-opacity="0.45"/>
                <stop offset="100%" stop-color="#6366F1" stop-opacity="0.02"/>
              </linearGradient>
            </defs>
            <path d="M10,165 C100,150 180,128 280,115 C380,102 470,74 630,30 L630,192 L10,192 Z" fill="url(#areaFill)"/>
            <path d="M10,165 C100,150 180,128 280,115 C380,102 470,74 630,30" fill="none" stroke="#818CF8" stroke-width="3"/>
            <path d="M10,175 C140,158 300,120 630,48" fill="none" stroke="rgba(148,163,184,0.55)" stroke-width="2" stroke-dasharray="6 6"/>
          </svg>
        `}

        <div class="float-filter-bar">
          ${[["all", "Global / All"], ["all199", "$199 All-Access"], ["expert99", "$99 Expert"], ["starter19", "$19 Starter"], ["trial1", "$1 Trial"], ["workflow", "Workflows"]].map(([kId, lbl]) => `
            <button type="button" class="ff-btn ${activeTierFilter === kId ? "active" : ""}" data-tf="${kId}">${lbl}</button>
          `).join("")}
        </div>
      </div>

      <div class="g-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <span style="font-weight:700;font-size:15px;">Revenue by Tier</span>
          <button type="button" class="seg-btn active" id="exportCsvBtn">⬇ CSV</button>
        </div>
        <div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap;">
          <svg viewBox="0 0 120 120" style="width:132px;height:132px;flex-shrink:0;">
            <circle cx="60" cy="60" r="46" fill="none" stroke="#8B5CF6" stroke-width="14" stroke-dasharray="145 289" transform="rotate(-90 60 60)"/>
            <circle cx="60" cy="60" r="46" fill="none" stroke="#38BDF8" stroke-width="14" stroke-dasharray="72 289" stroke-dashoffset="-145" transform="rotate(-90 60 60)"/>
            <circle cx="60" cy="60" r="46" fill="none" stroke="#EC4899" stroke-width="14" stroke-dasharray="42 289" stroke-dashoffset="-217" transform="rotate(-90 60 60)"/>
            <circle cx="60" cy="60" r="46" fill="none" stroke="#10B981" stroke-width="14" stroke-dasharray="30 289" stroke-dashoffset="-259" transform="rotate(-90 60 60)"/>
            <text x="60" y="56" text-anchor="middle" fill="currentColor" font-size="14" font-weight="800">${fmtMoney(k.totalRevenue)}</text>
            <text x="60" y="70" text-anchor="middle" fill="currentColor" opacity="0.65" font-size="8.5">${tb.length} channels</text>
          </svg>
          <div style="flex:1;display:flex;flex-direction:column;gap:9px;font-size:12.5px;">
            ${tb.map((r, i) => `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <span style="display:inline-flex;align-items:center;gap:7px;">
                  <span style="width:8px;height:8px;border-radius:50%;background:${tierColors[i % tierColors.length]};"></span>
                  ${tierLabels[r.product_type] || r.product_type}
                </span>
                <strong>${Math.round((Number(r.total_usd) / totalTierRev) * 100)}% (${fmtMoney(r.total_usd)})</strong>
              </div>`).join("")}
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById("btnTrend").addEventListener("click", () => { chartMode = "trend"; renderOverview(); });
  document.getElementById("btnSkyline").addEventListener("click", () => { chartMode = "skyline"; renderOverview(); });
  document.getElementById("exportCsvBtn").addEventListener("click", exportUsersCsv);
  viewMount.querySelectorAll("[data-tf]").forEach((b) => b.addEventListener("click", () => {
    activeTierFilter = b.dataset.tf; renderOverview();
  }));
  updateClockNow();
}

function renderUsersTable() {
  const q = (cmdSearch.value || "").trim().toLowerCase();
  const list = (ANALYTICS.users || []).filter((u) => !q || `${u.name} ${u.email} ${u.company} ${u.tier}`.toLowerCase().includes(q));
  viewMount.innerHTML = `
    <div class="g-card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:8px;">
        <div>
          <h2 style="font-size:20px;font-weight:800;">User Accounts &amp; Subscription Database</h2>
          <p style="font-size:12.5px;color:var(--muted);">Engine: ${ANALYTICS.databaseEngine} · Showing ${list.length} records (upgrade/downgrade tiers inline)</p>
        </div>
        <button type="button" class="seg-btn active" id="expUsersBtn">⬇ Export Users CSV</button>
      </div>
      <div class="db-table-wrap">
        <table class="db-table">
          <thead><tr><th>User</th><th>Email</th><th>Company</th><th>Plan Tier</th><th>Tasks</th><th>Joined</th></tr></thead>
          <tbody>
            ${list.map((u) => `
              <tr>
                <td><strong>${u.name}</strong> ${u.role === "admin" ? '<span class="kbd-pill">ADMIN</span>' : ""}</td>
                <td>${u.email}</td>
                <td>${u.company || "—"}</td>
                <td>
                  <select class="tier-sel" data-uid="${u.id}">
                    ${["guest", "trial1", "starter19", "expert99", "all199"].map((t) => `<option value="${t}" ${u.tier === t ? "selected" : ""}>${t}</option>`).join("")}
                  </select>
                </td>
                <td>${u.tasksUsed || 0}</td>
                <td style="color:var(--muted);font-size:12px;">${String(u.createdAt || "").slice(0, 10)}</td>
              </tr>`).join("")}
          </tbody>
        </table>
      </div>
    </div>`;
  document.getElementById("expUsersBtn").addEventListener("click", exportUsersCsv);
  viewMount.querySelectorAll("[data-uid]").forEach((sel) => {
    sel.addEventListener("change", async () => {
      await adminUpdateUserTier(Number(sel.dataset.uid), sel.value);
      ANALYTICS = await fetchAdminAnalytics();
    });
  });
}

function renderOrdersTable() {
  const list = ANALYTICS.orders || [];
  viewMount.innerHTML = `
    <div class="g-card">
      <h2 style="font-size:20px;font-weight:800;margin-bottom:4px;">Revenue &amp; Checkout Orders Ledger</h2>
      <p style="font-size:12.5px;color:var(--muted);margin-bottom:10px;">Live checkout records across /start smart funnel, /register, and Workflow Marketplace.</p>
      <div class="db-table-wrap">
        <table class="db-table">
          <thead><tr><th>Customer</th><th>Product</th><th>Amount</th><th>Channel</th><th>Status</th><th>Timestamp</th></tr></thead>
          <tbody>
            ${list.map((o) => `
              <tr>
                <td><strong>${o.customer_name}</strong><div style="font-size:11px;color:var(--muted);">${o.email}</div></td>
                <td>${o.product_name}</td>
                <td><strong>${fmtMoney(o.amount_usd)}</strong></td>
                <td><span class="kbd-pill">${o.channel}</span></td>
                <td><span class="delta-pill">${o.status}</span></td>
                <td style="color:var(--muted);font-size:12px;">${String(o.created_at || "").slice(0, 16).replace("T", " ")}</td>
              </tr>`).join("")}
          </tbody>
        </table>
      </div>
    </div>`;
}

function renderLeadsTable() {
  const list = ANALYTICS.leads || [];
  viewMount.innerHTML = `
    <div class="g-card">
      <h2 style="font-size:20px;font-weight:800;margin-bottom:4px;">implemento.ai/start Smart Funnel Leads</h2>
      <p style="font-size:12.5px;color:var(--muted);margin-bottom:10px;">Qualification answers, selected plans, and live conversion tracking.</p>
      <div class="db-table-wrap">
        <table class="db-table">
          <thead><tr><th>Lead</th><th>Goal</th><th>Hours Lost</th><th>Plan</th><th>Converted</th></tr></thead>
          <tbody>
            ${list.map((l) => `
              <tr>
                <td><strong>${l.name}</strong><div style="font-size:11px;color:var(--muted);">${l.email} · ${l.company || ""}</div></td>
                <td>${l.goal || "—"}</td>
                <td>${l.weekly_hours_lost || "—"}</td>
                <td><span class="kbd-pill">${l.selected_plan}</span></td>
                <td>${l.converted ? '<span class="delta-pill">✓ Paid</span>' : '<span class="kbd-pill">Lead</span>'}</td>
              </tr>`).join("")}
          </tbody>
        </table>
      </div>
    </div>`;
}

function renderModelsTable() {
  const list = ANALYTICS.modelUsage || [];
  viewMount.innerHTML = `
    <div class="g-card">
      <h2 style="font-size:20px;font-weight:800;margin-bottom:4px;">I.D.E.A. LLM Usage &amp; Google MCP Toolbox Database</h2>
      <p style="font-size:12.5px;color:var(--muted);margin-bottom:12px;">Database Control Plane: <strong>${ANALYTICS.databaseEngine}</strong> (config: <code>server/mcp-toolbox/tools.yaml</code>)</p>
      <div class="db-table-wrap">
        <table class="db-table">
          <thead><tr><th>Model ID (Gemini 4 &amp; models.dev)</th><th>Provider</th><th>Total Runs</th><th>Avg Latency</th></tr></thead>
          <tbody>
            ${list.map((m) => `
              <tr>
                <td><strong>${m.model_id}</strong></td>
                <td><span class="kbd-pill">${m.provider}</span></td>
                <td><strong>${m.run_count}</strong></td>
                <td>${m.avg_latency_ms || 1400} ms</td>
              </tr>`).join("")}
          </tbody>
        </table>
      </div>
    </div>`;
}

function renderCurrentView() {
  if (!ANALYTICS) return;
  if (activeView === "overview") renderOverview();
  else if (activeView === "users") renderUsersTable();
  else if (activeView === "orders") renderOrdersTable();
  else if (activeView === "leads") renderLeadsTable();
  else if (activeView === "models") renderModelsTable();
}

// Left Rail Navigation
document.querySelectorAll(".rail-btn[data-view]").forEach((btn) => {
  btn.addEventListener("click", () => {
    activeView = btn.dataset.view;
    document.querySelectorAll(".rail-btn[data-view]").forEach((b) => b.classList.toggle("active", b === btn));
    renderCurrentView();
  });
});

cmdSearch.addEventListener("input", () => {
  if (cmdSearch.value.trim() && activeView === "overview") {
    activeView = "users";
    document.querySelectorAll(".rail-btn[data-view]").forEach((b) => b.classList.toggle("active", b.dataset.view === "users"));
  }
  renderCurrentView();
});

// Top Controls: Light / Dark / 3D / Transparency Slider
document.getElementById("btnLight").addEventListener("click", () => {
  document.body.classList.add("theme-light");
  document.getElementById("btnLight").classList.add("active");
  document.getElementById("btnDark").classList.remove("active");
});
document.getElementById("btnDark").addEventListener("click", () => {
  document.body.classList.remove("theme-light");
  document.getElementById("btnDark").classList.add("active");
  document.getElementById("btnLight").classList.remove("active");
});
document.getElementById("toggle3dBtn").addEventListener("click", () => {
  const on = document.body.classList.toggle("mode-3d");
  if (on && activeView === "overview") { chartMode = "skyline"; renderOverview(); }
});
const topAlpha = document.getElementById("topAlphaSlider");
const topAlphaVal = document.getElementById("topAlphaVal");
function applyAlpha(pct) {
  topAlphaVal.textContent = pct + "%";
  const a = (100 - pct) / 100 * 0.72 + 0.08;
  document.documentElement.style.setProperty("--glass-alpha", a.toFixed(2));
}
topAlpha.addEventListener("input", () => applyAlpha(Number(topAlpha.value)));

// Glass Studio Drawer (Presets + Sliders + Accent Orbs)
const studioDrawer = document.getElementById("studioDrawer");
document.getElementById("openStudioBtn").addEventListener("click", () => studioDrawer.classList.toggle("open"));
document.getElementById("closeStudioBtn").addEventListener("click", () => studioDrawer.classList.remove("open"));

document.getElementById("sBlur").addEventListener("input", (e) => {
  document.documentElement.style.setProperty("--glass-blur", e.target.value + "px");
  document.getElementById("sBlurV").textContent = e.target.value + "px";
});
document.getElementById("sRad").addEventListener("input", (e) => {
  document.documentElement.style.setProperty("--glass-radius", e.target.value + "px");
  document.getElementById("sRadV").textContent = e.target.value + "px";
});
document.getElementById("sShine").addEventListener("input", (e) => {
  document.documentElement.style.setProperty("--edge-shine", (e.target.value / 100).toFixed(2));
  document.getElementById("sShineV").textContent = e.target.value + "%";
});
document.querySelectorAll("[data-preset]").forEach((b) => b.addEventListener("click", () => {
  const map = {
    crystal: [72, 10, 22, 75],
    frosted: [58, 22, 26, 48],
    liquid: [66, 18, 28, 65],
    porcelain: [24, 14, 20, 35],
  };
  const [al, bl, rd, sh] = map[b.dataset.preset];
  topAlpha.value = al; applyAlpha(al);
  document.documentElement.style.setProperty("--glass-blur", bl + "px");
  document.documentElement.style.setProperty("--glass-radius", rd + "px");
  document.documentElement.style.setProperty("--edge-shine", (sh / 100).toFixed(2));
}));
const ACCENTS = {
  aurora: ["#7C3AED", "#38BDF8", "#EC4899", "#10B981"],
  solar: ["#F97316", "#FACC15", "#EF4444", "#FB923C"],
  lagoon: ["#0EA5E9", "#14B8A6", "#6366F1", "#34D399"],
  rose: ["#EC4899", "#F43F5E", "#A855F7", "#FB7185"],
  emerald: ["#059669", "#10B981", "#06B6D4", "#34D399"],
  midnight: ["#1E3A8A", "#3B82F6", "#4F46E5", "#0EA5E9"],
};
document.querySelectorAll("[data-accent]").forEach((b) => b.addEventListener("click", () => {
  const [c1, c2, c3, c4] = ACCENTS[b.dataset.accent];
  document.documentElement.style.setProperty("--accent-1", c1);
  document.documentElement.style.setProperty("--accent-2", c2);
  document.documentElement.style.setProperty("--accent-3", c3);
  document.documentElement.style.setProperty("--accent-4", c4);
}));

// Login & Logout
loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  loginErr.classList.remove("show");
  const res = await loginAdmin({
    email: document.getElementById("admEmail").value,
    password: document.getElementById("admPass").value,
  });
  if (res.error) {
    loginErr.textContent = res.error;
    loginErr.classList.add("show");
    return;
  }
  bootDashboard();
});

document.getElementById("admLogoutBtn").addEventListener("click", () => {
  clearAdminSession();
  bootDashboard();
});

bootDashboard();
