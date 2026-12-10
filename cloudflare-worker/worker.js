/**
 * Implemento AI — Cloudflare Worker Secure Gemini 4 + Voice Transcription Proxy
 * Keeps GEMINI_API_KEY encrypted inside Cloudflare Secrets (NEVER exposed in public GitHub!).
 *
 * 1-Minute Setup:
 *   1. Cloudflare Dashboard -> Workers & Pages -> Create Worker -> paste this file -> Deploy
 *   2. Worker Settings -> Variables & Secrets -> Add Secret: GEMINI_API_KEY = <your key>
 *   3. Paste the Worker URL into js/booking-config.js -> API_BASE_URL
 */

const ALLOWED_ORIGINS = [
  "https://implemento.ai",
  "https://www.implemento.ai",
  "http://localhost:8787",
  "http://127.0.0.1:8787",
];

const IDEA_SYSTEM = `You are I.D.E.A. (Implemento Design Execution Agent), an elite autonomous AI design, engineering, growth, data, video, and operations execution agent built for implemento.ai.
Execute ANY user request thoroughly, concretely, and accurately in crisp Markdown with production-ready code, architecture, tables, checklists, or scripts.
You know implemento.ai deeply: portable AI workflows ($4.99-$999 or $199/mo All-Access), I.D.E.A. ($1 7-day trial, $19/mo Starter, $99/mo Expert, Free with All-Access), Contributor Marketplace (/sell: $9/mo Basic, $49/mo Pro), Blog & 3D Briefings (/blog), and Done-For-You 3D SaaS Explainers (/funnel).`;

function corsHeaders(origin) {
  const allow = ALLOWED_ORIGINS.includes(origin) ? origin : "https://implemento.ai";
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-User-Api-Key",
    "Content-Type": "application/json; charset=utf-8",
  };
}

function extractText(data) {
  if (!data) return "";
  if (typeof data.output_text === "string" && data.output_text.trim()) return data.output_text.trim();
  if (Array.isArray(data.outputs)) {
    const t = data.outputs.filter((o) => o && (o.type === "text" || typeof o.text === "string")).map((o) => o.text).filter(Boolean).join("\n");
    if (t) return t.trim();
  }
  const parts = data?.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) return parts.map((p) => p?.text || "").filter(Boolean).join("\n").trim();
  return "";
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const headers = corsHeaders(origin);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });

    const url = new URL(request.url);
    const apiKey = request.headers.get("X-User-Api-Key") || env.GEMINI_API_KEY;

    if (url.pathname === "/api/health") {
      return new Response(JSON.stringify({ ok: true, service: "implemento-idea-edge", geminiReady: Boolean(env.GEMINI_API_KEY) }), { headers });
    }

    if (url.pathname === "/api/idea/transcribe" && request.method === "POST") {
      if (!apiKey) return new Response(JSON.stringify({ ok: false, error: "Missing GEMINI_API_KEY secret" }), { status: 500, headers });
      const { audioBase64, mimeType } = await request.json();
      const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [
            { text: "Transcribe this spoken audio cleanly into plain text only." },
            { inline_data: { mime_type: mimeType || "audio/webm", data: audioBase64 } },
          ] }],
        }),
      });
      const d = await r.json();
      return new Response(JSON.stringify({ ok: r.ok, transcript: extractText(d) }), { status: r.ok ? 200 : r.status, headers });
    }

    if (url.pathname === "/api/idea/chat" && request.method === "POST") {
      if (!apiKey) return new Response(JSON.stringify({ ok: false, error: "Missing GEMINI_API_KEY secret" }), { status: 500, headers });
      const t0 = Date.now();
      const { messages = [], modelId = "gemini-4-neon", thinkingLevel, attachedWorkflows = [] } = await request.json();
      const cleanModel = modelId.includes("/") ? modelId.split("/").slice(1).join("/") : modelId.split(":")[0];
      const wfCtx = attachedWorkflows.length ? `\n\nActive Workflows:\n${attachedWorkflows.map((w) => `- ${w.title}: ${w.summary || w.tagline}`).join("\n")}` : "";
      const sys = IDEA_SYSTEM + wfCtx;
      const conv = messages.map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`).join("\n\n");

      let text = "";
      try {
        const r = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify({
            model: cleanModel,
            input: conv,
            system_instruction: sys,
            store: false,
            ...(thinkingLevel ? { generation_config: { thinking_level: thinkingLevel } } : {}),
          }),
        });
        if (r.ok) text = extractText(await r.json());
      } catch {}

      if (!text) {
        const r2 = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: sys }] },
            contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: String(m.content || "") }] })),
          }),
        });
        if (r2.ok) text = extractText(await r2.json());
      }

      return new Response(JSON.stringify({
        ok: Boolean(text),
        mode: "live",
        text,
        providerUsed: "Google Gemini 4 Edge",
        modelUsed: cleanModel,
        latencyMs: Date.now() - t0,
      }), { status: text ? 200 : 502, headers });
    }

    return new Response(JSON.stringify({ ok: false, error: "Not found" }), { status: 404, headers });
  },
};
