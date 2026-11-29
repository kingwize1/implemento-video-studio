---
name: video-explainer-implemento
description: "Implemento AI hosted & local explainer video skill (cloned from petergyang/video-explainer + Synthesia MCP integration). Turn any topic, doc, codebase, or URL into a verified Motion, Illustrated, or 3D explainer video with 10 QA checks, dual-agent visual review, frame-pinned browser review, and customer-embeddable player."
---

# Implemento AI Video Explainer Skill (`implemento.ai`)

- **Full Cloned Skill Source**: [`skills/video-explainer/SKILL.md`](./skills/video-explainer/SKILL.md)
- **Live AI-Agent Headless Endpoint**: `https://implemento.ai/agent.html?topic=<TOPIC>&style=motion&depth=general&aspect=16:9&captions=true&autorun=true`
- **Customer-Embeddable Player**: `https://implemento.ai/embed.html?id=<VIDEO_ID>`
- **Connected Synthesia MCP**: `https://mcp.synthesia.io/mcp`

## Synthesia MCP Configuration (`~/.gemini/config/mcp_config.json`)
```json
{
  "mcpServers": {
    "synthesia": {
      "url": "https://mcp.synthesia.io/mcp"
    }
  }
}
```
