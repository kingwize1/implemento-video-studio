#!/usr/bin/env node
/**
 * Implemento AI — Local HyperFrames + Video Explainer REST/MCP Bridge
 * Connects the web workspace & external AI agents to the cloned petergyang/video-explainer
 * Python/HyperFrames/FFmpeg scripts and Synthesia MCP (https://mcp.synthesia.io/mcp).
 *
 * Run: node server/mcp-bridge.mjs
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const PORT = Number(process.env.PORT || 4175);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const SKILL_DIR = path.join(ROOT, "skills", "video-explainer");

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj, null, 2);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    return res.end();
  }

  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);

  if (url.pathname === "/api/v1/health") {
    return sendJson(res, 200, {
      ok: true,
      service: "implemento-video-explainer-bridge",
      domain: "https://implemento.ai",
      skillPath: SKILL_DIR,
      skillInstalled: fs.existsSync(path.join(SKILL_DIR, "SKILL.md")),
      synthesiaMcp: "https://mcp.synthesia.io/mcp",
    });
  }

  if (url.pathname === "/api/v1/skill") {
    const skillMd = fs.readFileSync(path.join(SKILL_DIR, "SKILL.md"), "utf-8");
    return sendJson(res, 200, { name: "video-explainer", skillMd });
  }

  if (url.pathname === "/api/v1/write-project" && req.method === "POST") {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    try {
      const payload = JSON.parse(raw);
      const slug = String(payload.slug || "explainer").replace(/[^a-z0-9-_]/gi, "-");
      const projDir = path.join(ROOT, "projects", slug);
      fs.mkdirSync(path.join(projDir, "graphics"), { recursive: true });
      fs.mkdirSync(path.join(projDir, "media"), { recursive: true });
      fs.writeFileSync(path.join(projDir, "script.md"), payload.scriptMarkdown || "", "utf-8");
      if (payload.styleJson) {
        fs.writeFileSync(path.join(projDir, "style.json"), JSON.stringify(payload.styleJson, null, 2), "utf-8");
      }
      return sendJson(res, 200, {
        ok: true,
        projectDir: projDir,
        nextCommands: [
          `python "${path.join(SKILL_DIR, "scripts", "narrate.py")}" "${projDir}"`,
          `python "${path.join(SKILL_DIR, "scripts", "render.py")}" "${projDir}" --draft`,
          `python "${path.join(SKILL_DIR, "scripts", "qa.py")}" "${projDir}"`,
          `python "${path.join(SKILL_DIR, "scripts", "review.py")}" "${projDir}"`,
        ],
      });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (url.pathname === "/api/v1/run-qa" && req.method === "POST") {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    try {
      const { projectDir } = JSON.parse(raw);
      const child = spawn("python", [path.join(SKILL_DIR, "scripts", "qa.py"), projectDir]);
      let out = "";
      let err = "";
      child.stdout.on("data", (d) => (out += d.toString()));
      child.stderr.on("data", (d) => (err += d.toString()));
      child.on("close", (code) => sendJson(res, 200, { ok: code === 0, exitCode: code, stdout: out, stderr: err }));
    } catch (e) {
      sendJson(res, 400, { ok: false, error: e.message });
    }
    return;
  }

  sendJson(res, 404, { error: "Not found", endpoints: ["/api/v1/health", "/api/v1/skill", "/api/v1/write-project", "/api/v1/run-qa"] });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Implemento AI Local Bridge running at http://127.0.0.1:${PORT}`);
});
