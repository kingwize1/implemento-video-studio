/**
 * Implemento AI Persistent Relational Database Layer
 * - Powered by built-in SQLite (node:sqlite) out-of-the-box
 * - Bridges seamlessly to Google MCP Toolbox for Databases (server/mcp-toolbox/tools.yaml)
 *   for MySQL 8.4 / SQLite parameterized agent & analytics tool execution.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { McpToolboxClient } from "./mcp-toolbox/client.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "data");
fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = process.env.SQLITE_DATABASE
  ? path.resolve(process.env.SQLITE_DATABASE)
  : path.join(DATA_DIR, "implemento.db");

const SCHEMA_SQL = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");

export const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL;");
db.exec(SCHEMA_SQL);

export const toolbox = new McpToolboxClient(process.env.MCP_TOOLBOX_URL || "");

// Password hashing (scrypt + 16-byte random salt)
export function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString("hex");
  const key = crypto.scryptSync(plain, salt, 64).toString("hex");
  return `scrypt:${salt}:${key}`;
}

export function verifyPassword(plain, stored) {
  if (!stored || !stored.startsWith("scrypt:")) return false;
  const [, salt, hex] = stored.split(":");
  const derived = crypto.scryptSync(plain, salt, 64);
  const expected = Buffer.from(hex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

// Seed exact required Admin Accounts & initial database records if empty
function seedDatabase() {
  const admins = [
    { name: "Darien", email: "darien@implemento.ai", pass: "Wealthiest7$" },
    { name: "Coach G", email: "coachg@vfoxisland.com", pass: "Wealthiest7$" },
  ];

  const findUser = db.prepare("SELECT id FROM users WHERE lower(email) = lower(?)");
  const insertUser = db.prepare(
    `INSERT INTO users (name, email, password_hash, role, tier, company, purchased_slugs, tasks_used, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active')`
  );

  for (const a of admins) {
    if (!findUser.get(a.email)) {
      insertUser.run(a.name, a.email.toLowerCase(), hashPassword(a.pass), "admin", "all199", "implemento.ai", "[]", 0);
    }
  }

  // Seed realistic starter cohort only on first-ever database initialization
  const countUsers = db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'user'").get().c;
  if (countUsers === 0) {
    const sampleUsers = [
      ["Marcus Vance", "marcus@apexflow.io", "all199", "ApexFlow SaaS", "[]", 42],
      ["Elena Rostova", "elena@northstarvc.com", "all199", "NorthStar Growth", "[]", 37],
      ["Devon Brooks", "devon@scaleops.co", "expert99", "ScaleOps Agency", "[]", 29],
      ["Priya Nair", "priya@kineticanalytics.ai", "expert99", "Kinetic Analytics", "[]", 24],
      ["Jordan Patel", "jordan@cloudforge.dev", "starter19", "CloudForge", "[\"scrapling\"]", 18],
      ["Hannah Lin", "hannah@vergecreative.co", "starter19", "Verge Creative", "[]", 14],
      ["Carlos Mendez", "carlos@meridiancapital.io", "trial1", "Meridian Multifamily", "[\"multifamily-financial-analysis\"]", 9],
      ["Tessa Wright", "tessa@brightfunnel.io", "all199", "BrightFunnel", "[]", 51],
    ];
    for (const [n, em, tier, comp, slugs, tasks] of sampleUsers) {
      insertUser.run(n, em, hashPassword("ImplementoDemo2026!"), "user", tier, comp, slugs, tasks);
    }

    const insertOrder = db.prepare(
      `INSERT INTO orders (email, customer_name, product_type, product_name, amount_usd, billing_cycle, channel, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'paid', datetime('now', ?))`
    );
    const seedOrders = [
      ["marcus@apexflow.io", "Marcus Vance", "all199", "All-Access Membership ($199/mo)", 199, "monthly", "start_funnel", "-1 days"],
      ["elena@northstarvc.com", "Elena Rostova", "all199", "All-Access Membership ($199/mo)", 199, "monthly", "register", "-2 days"],
      ["tessa@brightfunnel.io", "Tessa Wright", "all199", "All-Access Membership ($199/mo)", 199, "monthly", "start_funnel", "-3 hours"],
      ["devon@scaleops.co", "Devon Brooks", "expert99", "I.D.E.A. Expert Tier ($99/mo)", 99, "monthly", "start_funnel", "-5 hours"],
      ["priya@kineticanalytics.ai", "Priya Nair", "expert99", "I.D.E.A. Expert Tier ($99/mo)", 99, "monthly", "idea_paywall", "-2 days"],
      ["jordan@cloudforge.dev", "Jordan Patel", "starter19", "I.D.E.A. Starter ($19/mo)", 19, "monthly", "start_funnel", "-4 days"],
      ["hannah@vergecreative.co", "Hannah Lin", "starter19", "I.D.E.A. Starter ($19/mo)", 19, "monthly", "register", "-6 days"],
      ["carlos@meridiancapital.io", "Carlos Mendez", "trial1", "I.D.E.A. 7-Day Trial ($1)", 1, "trial", "start_funnel", "-1 hours"],
      ["carlos@meridiancapital.io", "Carlos Mendez", "workflow", "Multifamily Financial Analysis", 299, "one_time", "marketplace", "-1 hours"],
      ["marcus@apexflow.io", "Marcus Vance", "workflow", "SaaS 3D Explainer Video Factory", 899, "one_time", "marketplace", "-8 days"],
    ];
    for (const o of seedOrders) insertOrder.run(...o);

    const insertLead = db.prepare(
      `INSERT INTO funnel_leads (name, email, company, goal, team_size, weekly_hours_lost, selected_plan, converted, source, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'start_funnel', datetime('now', ?))`
    );
    const seedLeads = [
      ["Tessa Wright", "tessa@brightfunnel.io", "BrightFunnel", "SEO, Content & 3D Video", "10-25", "25+ hours/wk", "all199", 1, "-3 hours"],
      ["Devon Brooks", "devon@scaleops.co", "ScaleOps Agency", "Software, Websites & AI Apps", "5-10", "10-25 hours/wk", "expert99", 1, "-5 hours"],
      ["Carlos Mendez", "carlos@meridiancapital.io", "Meridian Multifamily", "Full Business & Finance Ops", "2-5", "10-25 hours/wk", "trial1", 1, "-1 hours"],
      ["Liam Carter", "liam@vectorlabs.co", "Vector Labs", "Data, Scraping & Automation", "10-25", "10-25 hours/wk", "expert99", 0, "-9 hours"],
      ["Sophia Grant", "sophia@harborhealth.io", "Harbor Health", "SEO, Content & 3D Video", "2-5", "5-10 hours/wk", "trial1", 0, "-14 hours"],
    ];
    for (const l of seedLeads) insertLead.run(...l);

    const insertTask = db.prepare(
      `INSERT INTO idea_tasks (model_id, provider, prompt_preview, attached_workflows, tokens_est, latency_ms, created_at)
       VALUES (?, ?, ?, ?, ?, ?, datetime('now', ?))`
    );
    const seedTasks = [
      ["gemini-4-neon:high", "implemento", "Build a 13-section high-converting SaaS product page with Stripe cart", "[\"product-page-builder\"]", 3420, 1420, "-20 minutes"],
      ["gemini-4-neon:high", "implemento", "Architect ClickHouse MergeTree DDL for 50M telemetry events", "[\"clickhouse-architecture-advisor\"]", 2890, 1380, "-1 hours"],
      ["gemini-4-carbon:high", "implemento", "Audit Express auth middleware for OWASP security issues with TDD tests", "[\"ecc-engineering-excellence\"]", 4120, 1890, "-2 hours"],
      ["anthropic/claude-fable-5-2", "anthropic", "Draft 2026 SEO + GEO comparison guide with Quick Answer bullets", "[\"listicle-blog-writer\"]", 3150, 1650, "-3 hours"],
      ["openai/gpt-5", "openai", "Generate multifamily 120-unit IRR sensitivity waterfall model", "[\"multifamily-financial-analysis\"]", 2950, 1510, "-5 hours"],
    ];
    for (const t of seedTasks) insertTask.run(...t);
  }
}
seedDatabase();

// Safe user projection (never returns password_hash)
export function publicUser(row) {
  if (!row) return null;
  let purchasedSlugs = [];
  try { purchasedSlugs = JSON.parse(row.purchased_slugs || "[]"); } catch {}
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    tier: row.tier,
    company: row.company || "",
    purchasedSlugs,
    tasksUsed: row.tasks_used || 0,
    status: row.status || "active",
    createdAt: row.created_at,
    lastActiveAt: row.last_active_at,
  };
}

export function getUserByEmail(email) {
  return db.prepare("SELECT * FROM users WHERE lower(email) = lower(?) LIMIT 1").get(email.trim());
}

export function getUserById(id) {
  return db.prepare("SELECT * FROM users WHERE id = ? LIMIT 1").get(id);
}

export function createUser({ name, email, password, tier = "guest", company = "", purchasedSlugs = [] }) {
  const existing = getUserByEmail(email);
  if (existing) return { error: "An account with this email already exists." };
  const hash = hashPassword(password);
  const res = db.prepare(
    `INSERT INTO users (name, email, password_hash, role, tier, company, purchased_slugs, tasks_used, status)
     VALUES (?, ?, ?, 'user', ?, ?, ?, 0, 'active')`
  ).run(name.trim(), email.trim().toLowerCase(), hash, tier, company.trim(), JSON.stringify(purchasedSlugs));
  return { user: publicUser(getUserById(res.lastInsertRowid)) };
}

export function updateUserTier(userId, tier, purchasedSlugs = null) {
  if (purchasedSlugs !== null) {
    db.prepare("UPDATE users SET tier = ?, purchased_slugs = ?, last_active_at = CURRENT_TIMESTAMP WHERE id = ?")
      .run(tier, JSON.stringify(purchasedSlugs), userId);
  } else {
    db.prepare("UPDATE users SET tier = ?, last_active_at = CURRENT_TIMESTAMP WHERE id = ?")
      .run(tier, userId);
  }
  return publicUser(getUserById(userId));
}

export function incrementUserTasks(userId) {
  if (!userId) return;
  db.prepare("UPDATE users SET tasks_used = tasks_used + 1, last_active_at = CURRENT_TIMESTAMP WHERE id = ?").run(userId);
}

export function recordOrder({ userId = null, email, customerName, productType, productName, amountUsd, billingCycle = "monthly", channel = "direct" }) {
  const r = db.prepare(
    `INSERT INTO orders (user_id, email, customer_name, product_type, product_name, amount_usd, billing_cycle, channel, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'paid')`
  ).run(userId, email.trim().toLowerCase(), customerName.trim(), productType, productName, Number(amountUsd), billingCycle, channel);
  return r.lastInsertRowid;
}

export function recordFunnelLead({ name, email, company = "", goal = "", teamSize = "", weeklyHoursLost = "", selectedPlan = "trial1", converted = 0, source = "start_funnel" }) {
  const r = db.prepare(
    `INSERT INTO funnel_leads (name, email, company, goal, team_size, weekly_hours_lost, selected_plan, converted, source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(name.trim(), email.trim().toLowerCase(), company.trim(), goal, teamSize, weeklyHoursLost, selectedPlan, converted ? 1 : 0, source);
  return r.lastInsertRowid;
}

export function recordIdeaTask({ userId = null, sessionKey = "", modelId, provider, promptPreview, attachedWorkflows = [], tokensEst = 0, latencyMs = 0 }) {
  db.prepare(
    `INSERT INTO idea_tasks (user_id, session_key, model_id, provider, prompt_preview, attached_workflows, tokens_est, latency_ms)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(userId, sessionKey, modelId, provider, promptPreview.slice(0, 260), JSON.stringify(attachedWorkflows), tokensEst, latencyMs);
  if (userId) incrementUserTasks(userId);
}

export async function getAdminAnalytics() {
  // Attempt MCP Toolbox ping/invocation first so admin panel reflects live MCP Toolbox connectivity
  const toolboxActive = await toolbox.ping();

  let usersRows = toolboxActive ? await toolbox.invoke("list-all-users", { limit_rows: 200 }) : null;
  if (!Array.isArray(usersRows)) {
    usersRows = db.prepare("SELECT id, name, email, role, tier, company, purchased_slugs, tasks_used, status, created_at, last_active_at FROM users ORDER BY id DESC LIMIT 200").all();
  }

  let ordersRows = toolboxActive ? await toolbox.invoke("list-recent-orders", { limit_rows: 100 }) : null;
  if (!Array.isArray(ordersRows)) {
    ordersRows = db.prepare("SELECT * FROM orders ORDER BY id DESC LIMIT 100").all();
  }

  let leadsRows = toolboxActive ? await toolbox.invoke("list-funnel-leads", { limit_rows: 100 }) : null;
  if (!Array.isArray(leadsRows)) {
    leadsRows = db.prepare("SELECT * FROM funnel_leads ORDER BY id DESC LIMIT 100").all();
  }

  let modelRows = toolboxActive ? await toolbox.invoke("get-idea-model-usage", {}) : null;
  if (!Array.isArray(modelRows)) {
    modelRows = db.prepare("SELECT model_id, provider, COUNT(*) AS run_count, ROUND(AVG(latency_ms), 0) AS avg_latency_ms FROM idea_tasks GROUP BY model_id, provider ORDER BY run_count DESC LIMIT 15").all();
  }

  const tierRevRows = db.prepare("SELECT product_type, COUNT(*) AS order_count, ROUND(SUM(amount_usd), 2) AS total_usd FROM orders WHERE status = 'paid' GROUP BY product_type").all();
  const totalUsers = db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'user'").get().c;
  const totalTasks = db.prepare("SELECT COUNT(*) AS c FROM idea_tasks").get().c;
  const totalLeads = db.prepare("SELECT COUNT(*) AS c FROM funnel_leads").get().c;
  const convertedLeads = db.prepare("SELECT COUNT(*) AS c FROM funnel_leads WHERE converted = 1").get().c;
  const totalRevenue = db.prepare("SELECT COALESCE(SUM(amount_usd), 0) AS s FROM orders WHERE status = 'paid'").get().s;
  const todayRevenue = db.prepare("SELECT COALESCE(SUM(amount_usd), 0) AS s FROM orders WHERE status = 'paid' AND created_at >= datetime('now', '-24 hours')").get().s;

  const tierCounts = db.prepare("SELECT tier, COUNT(*) AS c FROM users WHERE role = 'user' GROUP BY tier").all();
  const tierMap = Object.fromEntries(tierCounts.map((r) => [r.tier, r.c]));
  const mrr = (tierMap.all199 || 0) * 199 + (tierMap.expert99 || 0) * 99 + (tierMap.starter19 || 0) * 19;

  return {
    databaseEngine: toolboxActive ? "Google MCP Toolbox (SQLite/MySQL)" : "SQLite (MCP Toolbox Ready)",
    mcpToolboxConnected: toolboxActive,
    kpis: {
      todayRevenue: Number(todayRevenue.toFixed(2)),
      totalRevenue: Number(totalRevenue.toFixed(2)),
      mrr,
      arr: mrr * 12,
      totalUsers,
      totalOrders: ordersRows.length,
      arpu: totalUsers ? Number((totalRevenue / totalUsers).toFixed(2)) : 0,
      funnelConversionRate: totalLeads ? Number(((convertedLeads / totalLeads) * 100).toFixed(1)) : 0,
      totalTasks,
      activeSubscribers: (tierMap.all199 || 0) + (tierMap.expert99 || 0) + (tierMap.starter19 || 0) + (tierMap.trial1 || 0),
    },
    tierBreakdown: tierRevRows,
    tierCounts: tierMap,
    modelUsage: modelRows,
    users: usersRows.map(publicUser),
    orders: ordersRows,
    leads: leadsRows,
  };
}
