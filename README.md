# Implemento AI — Video Explainer Studio (`implemento.ai`)

An AI-agent-friendly explainer video workspace built on the cloned [`petergyang/video-explainer`](https://github.com/petergyang/video-explainer) skill, enhanced with full **Synthesia.io Studio parity**, **Synthesia MCP** (`https://mcp.synthesia.io/mcp`), an **in-platform video library & player**, and a **universal customer-embeddable video player** ready for **`implemento.ai`**.

## Key Capabilities

### 1. Core `video-explainer` Skill Workflow
- **Any Input**: Topic prompt, pasted/uploaded document (`.md`, `.txt`, `.json`), codebase/repo, or web URL.
- **3 Visual Engines**: **Motion** (default 2D kinetic graphics), **Illustrated** (paper grain + 10fps hand-drawn line boil), and **3D Studio** (single-take 3D camera flythroughs + bloom).
- **Flexible Format Controls**: Word-synced **Captions**, **ELI5 / General / Technical Depth**, custom length (`30s–150s`), **Silent Mode**, and **16:9 / 9:16 Vertical / 1:1** aspect ratios.
- **Fact Verification + 10 Automated QA Checks (`qa.py` parity)**: Resolution, 30fps, Audio stream, A/V sync (`≤ 1 frame`), Duration cap, Loudness (`-15 to -13 LUFS`), Peak (`≤ -1.0 dBFS`), Zero black gaps, real pixel-diff **Motion Liveliness**, and HyperFrames lint/layout/contrast/caption-band check.
- **Second-Agent Fresh-Eyes Visual Review**: Inspects rendered `contact.jpg` & `opening.jpg` thumbnails and sends back anything resembling a slide deck or clip art before delivery.
- **Iterate & Browser Review Loop**: Frame-accurate scrubber (`Space`, `←`/`→` 1 frame, `Shift+arrows` 1s, `0.25×–2×`, `C` comment), Shift+Click spatial frame pinning, version history & Syren-style rollback, `.webm` video export, and `script.md` export.

### 2. In-Platform Video Player & Universal Website Embed (`implemento.ai`)
- Watch all made & showcase videos directly inside **Tab 4: Made Videos & Embed**.
- Embed any video on any customer website via:
  - **Responsive HTML `<iframe>`**: `https://implemento.ai/embed.html?id=<videoId>` (or stateless `?data=<payload>`)
  - **Drop-In Web Component (`embed.js`)**: `<implemento-player src="..." aspect="16:9"></implemento-player>`
  - **React / Next.js Snippet** + Host `window.postMessage` player API (`implemento:play`, `pause`, `seek`, `setCaptions`, `setLanguage`).

### 3. Synthesia.io Feature Parity + Hosted MCP (`https://mcp.synthesia.io/mcp`)
- **AI Avatars**: Stock presenters with animated lip-sync, instant custom avatar photo upload, PiP/Corner/Split/Full placement, Interactive Conversational Avatar config.
- **Enterprise Templates**: 6 templates with live `{{variable}}` bindings.
- **Brand Kits & Governance**: Colors, typography, logo/watermark upload, Governance lock.
- **140+ Languages, AI Dubbing & Localization Glossaries**: 1-click localization preserving locked brand terms.
- **Interactive Video CTAs & Synthesia MCP**: Clickable in-video CTAs + Syren prompt generator + preconfigured `mcp_config.json`.

### 4. Built for Autonomous AI Agents
Other AI agents can discover and use the service directly and bring results back to their users:
- [`/llms.txt`](./llms.txt) & [`/llms-full.txt`](./llms-full.txt)
- [`/.well-known/agent.json`](./.well-known/agent.json) (A2A Agent Card)
- [`/.well-known/ai-plugin.json`](./.well-known/ai-plugin.json)
- [`/openapi.json`](./openapi.json) (OpenAPI 3.1)
- [`/schema/job-request.schema.json`](./schema/job-request.schema.json) & [`/schema/job-result.schema.json`](./schema/job-result.schema.json)
- [`/skills/video-explainer/SKILL.md`](./skills/video-explainer/SKILL.md)
- **Headless URL Endpoint**: `/agent.html?topic=...&style=motion&depth=eli5&aspect=9:16&captions=true&autorun=true` -> read JSON from `#agent-result-json`
- **Browser JS SDK**: `window.ImplementoVideoAPI.generate(...)`
- **Local HyperFrames/FFmpeg Bridge**: `node server/mcp-bridge.mjs`

## Pointing `implemento.ai` to GitHub Pages
1. In GitHub repo **Settings → Pages → Custom domain**, enter `implemento.ai` and enable **Enforce HTTPS**.
2. At your DNS registrar for `implemento.ai`, add `A` records pointing `@` to GitHub Pages IPs (`185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`) and a `CNAME` for `www` pointing to `<owner>.github.io`.
