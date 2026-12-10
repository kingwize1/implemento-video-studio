/**
 * Implemento AI Full-Stack Backend Server
 * - Persistent SQL Database + Google MCP Toolbox for Databases bridge
 * - Real Multi-LLM Execution Gateway:
 *     * Gemini 4 Neon High / Carbon / Argon / Hydrogen (Current Gemini Interactions API v1)
 *     * Multi-provider routing for models selected from https://models.dev/ (Anthropic, OpenAI, xAI, DeepSeek, Groq, Mistral, OpenRouter)
 * - VC-Grade Auth (scrypt + HMAC-SHA256 bearer tokens), /start funnel checkout, & hidden /admin analytics API
 * - Serves the static implemento.ai frontend on the same origin when run locally or in Docker
 */
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  createUser,
  getAdminAnalytics,
  getUserByEmail,
  getUserById,
  publicUser,
  recordFunnelLead,
  recordIdeaTask,
  recordOrder,
  updateUserTier,
  verifyPassword,
} from "./db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.env.PORT || 8787);
const JWT_SECRET = process.env.JWT_SECRET || "implemento_ai_hmac_secret_2026_change_me";

// Load optional server/.env if present
const envPath = path.join(__dirname, ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
  }
}

// HMAC-SHA256 Token Sign/Verify (Zero external deps)
function signToken(payload) {
  const body = Buffer.from(JSON.stringify({ ...payload, iat: Date.now() })).toString("base64url");
  const sig = crypto.createHmac("sha256", JWT_SECRET).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function verifyToken(token) {
  if (!token || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  const expected = crypto.createHmac("sha256", JWT_SECRET).update(body).digest("base64url");
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try { return JSON.parse(Buffer.from(body, "base64url").toString("utf8")); } catch { return null; }
}

function getAuthUser(req) {
  const auth = req.headers.authorization || "";
  const tok = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const decoded = verifyToken(tok);
  if (!decoded?.uid) return null;
  return getUserById(decoded.uid);
}

function json(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-User-Api-Key",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  });
  res.end(JSON.stringify(data));
}

async function readJson(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 2_000_000) throw new Error("Payload too large");
  }
  return raw ? JSON.parse(raw) : {};
}

// Live models.dev cache (refreshed every 30 min)
let cachedModelsDev = null;
let cachedModelsAt = 0;

async function fetchModelsDevCatalog() {
  if (cachedModelsDev && Date.now() - cachedModelsAt < 30 * 60 * 1000) {
    return cachedModelsDev;
  }
  try {
    const r = await fetch("https://models.dev/api.json", { signal: AbortSignal.timeout(8000) });
    if (r.ok) {
      cachedModelsDev = await r.json();
      cachedModelsAt = Date.now();
      return cachedModelsDev;
    }
  } catch {}
  return null;
}

// =========================================================================
// REAL MULTI-LLM EXECUTION GATEWAY (Gemini 4 Interactions API + models.dev)
// =========================================================================
const IDEA_SYSTEM_PROMPT = `You are I.D.E.A. (Implemento Design Execution Agent), an elite autonomous AI design, engineering, growth, data, video, and operations execution agent built for implemento.ai.

Core Capabilities:
- You execute ANY real user request thoroughly, accurately, and directly — just like a senior principal engineer, designer, strategist, and operator: full-stack production code, system architecture, marketing/SEO/AEO/GEO playbooks, financial models, 3D video scripts, SQL/ClickHouse schemas, browser automation, debugging, uploaded file analysis, and voice-dictated tasks.
- You are deeply knowledgeable about implemento.ai: our growing Marketplace of portable AI workflows ($4.99–$999 individually, $19/mo Starter unlocking 3 core skills, $99/mo Expert unlocking 15 skills, $199/mo All-Access unlocking all workflows + I.D.E.A. free), our Contributor Marketplace at implemento.ai/sell ($9/mo Basic Seller up to 10 workflows, $49/mo Pro Seller unlimited + Homepage 3D Carousel + AI Suggested Checkout), our Done-For-You 3D SaaS Product Explainers at implemento.ai/funnel, and our Blog & 3D Briefings at implemento.ai/blog.
- Always deliver concrete, production-ready, structured output in crisp Markdown with actionable code, tables, checklists, or step-by-step plans — never vague filler.
- Never mention internal backend infrastructure or external product names as your identity; you are I.D.E.A. by implemento.ai.`;

function extractGeminiText(data) {
  if (!data) return "";
  if (typeof data.output_text === "string" && data.output_text.trim()) return data.output_text.trim();
  if (Array.isArray(data.outputs)) {
    const texts = data.outputs
      .filter((o) => o && (o.type === "text" || typeof o.text === "string"))
      .map((o) => o.text)
      .filter(Boolean);
    if (texts.length) return texts.join("\n").trim();
  }
  const candParts = data?.candidates?.[0]?.content?.parts;
  if (Array.isArray(candParts)) {
    const texts = candParts.map((p) => p?.text || "").filter(Boolean);
    if (texts.length) return texts.join("\n").trim();
  }
  return "";
}

async function callGeminiInteractions({ modelId, thinkingLevel, messages, systemInstruction, apiKey }) {
  const safeModel = modelId || "gemini-4-neon";
  const conversationText = messages
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
    .join("\n\n");

  // 1. Primary: Current Gemini Interactions API (v1beta)
  const interBody = {
    model: safeModel,
    input: conversationText,
    system_instruction: systemInstruction,
    store: false,
  };
  if (thinkingLevel) {
    interBody.generation_config = { thinking_level: thinkingLevel };
  }

  try {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(interBody),
      signal: AbortSignal.timeout(60000),
    });
    if (r.ok) {
      const data = await r.json();
      const txt = extractGeminiText(data);
      if (txt) return txt;
    }
  } catch {}

  // 2. Resilient Fallback: Gemini generateContent API (supports multi-turn contents & all Gemini 3.x / 4.x models)
  const contents = messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: String(m.content || "") }],
  }));
  const gcRes = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(safeModel)}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemInstruction }] },
        contents,
      }),
      signal: AbortSignal.timeout(60000),
    }
  );
  if (!gcRes.ok) {
    const errText = await gcRes.text();
    throw new Error(`Gemini API (${gcRes.status}): ${errText.slice(0, 300)}`);
  }
  const gcData = await gcRes.json();
  const text = extractGeminiText(gcData);
  if (!text) throw new Error("Gemini returned empty response");
  return text;
}

async function transcribeWithGemini({ audioBase64, mimeType, apiKey }) {
  const r = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              { text: "Transcribe the spoken user audio accurately into plain text only. Do not add commentary or quotes." },
              { inline_data: { mime_type: mimeType || "audio/webm", data: audioBase64 } },
            ],
          },
        ],
      }),
      signal: AbortSignal.timeout(30000),
    }
  );
  if (!r.ok) throw new Error(`Gemini transcribe (${r.status})`);
  const d = await r.json();
  return extractGeminiText(d);
}

async function callOpenAICompatible({ endpoint, modelId, messages, systemInstruction, apiKey, extraHeaders = {} }) {
  const r = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      ...extraHeaders,
    },
    body: JSON.stringify({
      model: modelId,
      messages: [{ role: "system", content: systemInstruction }, ...messages],
      temperature: 0.4,
    }),
    signal: AbortSignal.timeout(60000),
  });
  if (!r.ok) throw new Error(`Provider API (${r.status}): ${(await r.text()).slice(0, 300)}`);
  const data = await r.json();
  return data?.choices?.[0]?.message?.content || "";
}

async function callAnthropic({ modelId, messages, systemInstruction, apiKey }) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: modelId,
      max_tokens: 4096,
      system: systemInstruction,
      messages: messages.map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content })),
    }),
    signal: AbortSignal.timeout(60000),
  });
  if (!r.ok) throw new Error(`Anthropic API (${r.status}): ${(await r.text()).slice(0, 300)}`);
  const data = await r.json();
  return (data.content || []).map((c) => c.text || "").join("\n");
}

async function routeLlmRequest({ modelId, provider, thinkingLevel, messages, attachedWorkflows, userApiKey }) {
  const wfCtx = attachedWorkflows?.length
    ? `\n\nActive Attached Implemento Workflows for this task:\n${attachedWorkflows.map((w) => `- ${w.title}: ${w.summary || w.tagline}`).join("\n")}`
    : "";
  const sys = IDEA_SYSTEM_PROMPT + wfCtx;

  const cleanModel = modelId.includes("/") ? modelId.split("/").slice(1).join("/") : modelId.split(":")[0];

  // 1. Google Gemini 4 Core / Google models
  if (provider === "implemento" || provider === "google") {
    const key = userApiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    if (key) {
      const targetModel = cleanModel.startsWith("gemini-2.") || cleanModel.startsWith("gemini-1.") ? "gemini-4-hydrogen" : cleanModel;
      const text = await callGeminiInteractions({
        modelId: targetModel,
        thinkingLevel: thinkingLevel || (modelId.endsWith(":high") ? "high" : undefined),
        messages,
        systemInstruction: sys,
        apiKey: key,
      });
      return { text, mode: "live", providerUsed: "Google Gemini 4 Interactions API", modelUsed: targetModel };
    }
  }

  // 2. Anthropic
  if (provider === "anthropic") {
    const key = userApiKey || process.env.ANTHROPIC_API_KEY;
    if (key) {
      const text = await callAnthropic({ modelId: cleanModel, messages, systemInstruction: sys, apiKey: key });
      return { text, mode: "live", providerUsed: "Anthropic", modelUsed: cleanModel };
    }
  }

  // 3. OpenAI / xAI / DeepSeek / Groq / Mistral / OpenRouter
  const compatMap = {
    openai: { url: "https://api.openai.com/v1/chat/completions", env: "OPENAI_API_KEY" },
    xai: { url: "https://api.x.ai/v1/chat/completions", env: "XAI_API_KEY" },
    deepseek: { url: "https://api.deepseek.com/chat/completions", env: "DEEPSEEK_API_KEY" },
    groq: { url: "https://api.groq.com/openai/v1/chat/completions", env: "GROQ_API_KEY" },
    mistral: { url: "https://api.mistral.ai/v1/chat/completions", env: "MISTRAL_API_KEY" },
    openrouter: { url: "https://openrouter.ai/api/v1/chat/completions", env: "OPENROUTER_API_KEY" },
  };
  if (compatMap[provider]) {
    const key = userApiKey || process.env[compatMap[provider].env] || process.env.OPENROUTER_API_KEY;
    if (key) {
      const useOR = !userApiKey && !process.env[compatMap[provider].env] && Boolean(process.env.OPENROUTER_API_KEY);
      const text = await callOpenAICompatible({
        endpoint: useOR ? compatMap.openrouter.url : compatMap[provider].url,
        modelId: useOR ? `${provider}/${cleanModel}` : cleanModel,
        messages,
        systemInstruction: sys,
        apiKey: key,
        extraHeaders: useOR ? { "HTTP-Referer": "https://implemento.ai", "X-Title": "I.D.E.A. by implemento.ai" } : {},
      });
      return { text, mode: "live", providerUsed: useOR ? "OpenRouter (models.dev)" : provider, modelUsed: cleanModel };
    }
  }

  // 4. Fallback to OpenRouter if configured globally for ANY models.dev provider
  if (process.env.OPENROUTER_API_KEY) {
    const text = await callOpenAICompatible({
      endpoint: "https://openrouter.ai/api/v1/chat/completions",
      modelId: modelId.includes("/") ? modelId : `google/${cleanModel}`,
      messages,
      systemInstruction: sys,
      apiKey: process.env.OPENROUTER_API_KEY,
      extraHeaders: { "HTTP-Referer": "https://implemento.ai", "X-Title": "I.D.E.A. by implemento.ai" },
    });
    return { text, mode: "live", providerUsed: "OpenRouter Gateway", modelUsed: cleanModel };
  }

  return { text: null, mode: "needs_key", providerUsed: provider, modelUsed: cleanModel };
}

// Static MIME types
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".ico": "image/x-icon",
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const p = url.pathname;

    if (req.method === "OPTIONS") {
      return json(res, 204, {});
    }

    // ---- API ROUTES ----
    if (p === "/api/health" && req.method === "GET") {
      return json(res, 200, {
        ok: true,
        service: "implemento-ai-platform",
        llmProvidersConfigured: {
          gemini: Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY),
          openai: Boolean(process.env.OPENAI_API_KEY),
          anthropic: Boolean(process.env.ANTHROPIC_API_KEY),
          openrouter: Boolean(process.env.OPENROUTER_API_KEY),
        },
      });
    }

    if (p === "/api/models" && req.method === "GET") {
      const live = await fetchModelsDevCatalog();
      return json(res, 200, { ok: true, source: "https://models.dev/api.json", liveAvailable: Boolean(live), providers: live ? Object.keys(live).length : 0 });
    }

    if (p === "/api/auth/register" && req.method === "POST") {
      const body = await readJson(req);
      const { name, email, password, tier = "guest", company = "", purchasedSlugs = [], amountUsd = 0, productName = "" } = body;
      if (!name || !email || !password || password.length < 6) {
        return json(res, 400, { error: "Name, valid email, and password (6+ characters) are required." });
      }
      const created = createUser({ name, email, password, tier, company, purchasedSlugs });
      if (created.error) return json(res, 409, { error: created.error });
      if (Number(amountUsd) > 0) {
        recordOrder({
          userId: created.user.id,
          email,
          customerName: name,
          productType: tier,
          productName: productName || `Implemento Plan (${tier})`,
          amountUsd: Number(amountUsd),
          billingCycle: tier === "trial1" ? "trial" : "monthly",
          channel: "register",
        });
      }
      const token = signToken({ uid: created.user.id, role: created.user.role });
      return json(res, 201, { token, user: created.user });
    }

    if (p === "/api/auth/login" && req.method === "POST") {
      const { email, password } = await readJson(req);
      const row = getUserByEmail(email || "");
      if (!row || !verifyPassword(password || "", row.password_hash)) {
        return json(res, 401, { error: "Invalid email or password." });
      }
      const token = signToken({ uid: row.id, role: row.role });
      return json(res, 200, { token, user: publicUser(row) });
    }

    if (p === "/api/auth/admin-login" && req.method === "POST") {
      const { email, password } = await readJson(req);
      const row = getUserByEmail(email || "");
      if (!row || row.role !== "admin" || !verifyPassword(password || "", row.password_hash)) {
        return json(res, 401, { error: "Unauthorized admin credentials." });
      }
      const token = signToken({ uid: row.id, role: "admin" });
      return json(res, 200, { token, user: publicUser(row) });
    }

    if (p === "/api/auth/me" && req.method === "GET") {
      const u = getAuthUser(req);
      if (!u) return json(res, 401, { error: "Not authenticated" });
      return json(res, 200, { user: publicUser(u) });
    }

    if (p === "/api/funnel/start-submit" && req.method === "POST") {
      const body = await readJson(req);
      const { name, email, password, company = "", goal = "", teamSize = "", weeklyHoursLost = "", selectedPlan = "trial1", amountUsd = 1, productName = "I.D.E.A. 7-Day Trial ($1)" } = body;
      if (!name || !email) return json(res, 400, { error: "Name and email are required." });

      let userRow = getUserByEmail(email);
      let userPub;
      if (!userRow) {
        const resC = createUser({
          name,
          email,
          password: password && password.length >= 6 ? password : crypto.randomBytes(8).toString("hex"),
          tier: selectedPlan,
          company,
        });
        userPub = resC.user;
      } else {
        userPub = updateUserTier(userRow.id, selectedPlan);
      }

      recordFunnelLead({ name, email, company, goal, teamSize, weeklyHoursLost, selectedPlan, converted: 1, source: "start_funnel" });
      recordOrder({
        userId: userPub.id,
        email,
        customerName: name,
        productType: selectedPlan,
        productName,
        amountUsd: Number(amountUsd),
        billingCycle: selectedPlan === "trial1" ? "trial" : "monthly",
        channel: "start_funnel",
      });

      const token = signToken({ uid: userPub.id, role: userPub.role });
      return json(res, 200, { ok: true, token, user: userPub });
    }

    if (p === "/api/idea/chat" && req.method === "POST") {
      const t0 = Date.now();
      const body = await readJson(req);
      const { messages = [], modelId = "gemini-4-neon:high", provider = "implemento", thinkingLevel = "high", attachedWorkflows = [], sessionKey = "" } = body;
      const authUser = getAuthUser(req);
      const userApiKey = (req.headers["x-user-api-key"] || "").toString().trim();
      const lastUserMsg = [...messages].reverse().find((m) => m.role === "user")?.content || "";

      const llmRes = await routeLlmRequest({ modelId, provider, thinkingLevel, messages, attachedWorkflows, userApiKey });
      const latencyMs = Date.now() - t0;

      recordIdeaTask({
        userId: authUser?.id || null,
        sessionKey,
        modelId,
        provider,
        promptPreview: lastUserMsg,
        attachedWorkflows: attachedWorkflows.map((w) => w.slug || w.title),
        tokensEst: Math.max(450, Math.round((lastUserMsg.length + (llmRes.text?.length || 1200)) / 3.5)),
        latencyMs,
      });

      return json(res, 200, {
        ok: true,
        mode: llmRes.mode,
        text: llmRes.text,
        providerUsed: llmRes.providerUsed,
        modelUsed: llmRes.modelUsed,
        latencyMs,
      });
    }

    if (p === "/api/idea/transcribe" && req.method === "POST") {
      const body = await readJson(req);
      const { audioBase64 = "", mimeType = "audio/webm" } = body;
      const userApiKey = (req.headers["x-user-api-key"] || "").toString().trim();
      const apiKey = userApiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
      if (!apiKey) return json(res, 400, { ok: false, error: "Gemini API key not configured." });
      if (!audioBase64) return json(res, 400, { ok: false, error: "Missing audio payload." });
      const transcript = await transcribeWithGemini({ audioBase64, mimeType, apiKey });
      return json(res, 200, { ok: true, transcript });
    }

    if (p === "/api/admin/analytics" && req.method === "GET") {
      const authUser = getAuthUser(req);
      if (!authUser || authUser.role !== "admin") {
        return json(res, 403, { error: "Admin access required." });
      }
      const analytics = await getAdminAnalytics();
      return json(res, 200, analytics);
    }

    if (p.startsWith("/api/admin/users/") && req.method === "PATCH") {
      const authUser = getAuthUser(req);
      if (!authUser || authUser.role !== "admin") {
        return json(res, 403, { error: "Admin access required." });
      }
      const uid = Number(p.split("/").pop());
      const { tier } = await readJson(req);
      const updated = updateUserTier(uid, tier);
      return json(res, 200, { user: updated });
    }

    // ---- STATIC FRONTEND FALLBACK (serves implemento.ai site directly on same origin) ----
    let relPath = decodeURIComponent(p);
    if (relPath.startsWith("/server")) {
      res.writeHead(403);
      return res.end("Forbidden");
    }
    let filePath = path.join(SITE_ROOT, relPath);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      filePath = path.join(filePath, "index.html");
    }
    if (!fs.existsSync(filePath)) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      return res.end("Not Found");
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    console.error("Server error:", err);
    return json(res, 500, { error: err.message || "Internal server error" });
  }
});

server.listen(PORT, () => {
  console.log(`Implemento AI Platform Server listening on http://127.0.0.1:${PORT}`);
});
