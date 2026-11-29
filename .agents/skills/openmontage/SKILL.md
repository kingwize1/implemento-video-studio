---
name: openmontage
description: >-
  OpenMontage agentic video production & Backlot Living Storyboard skill
  (cloned from OpenMontageInc/OpenMontage). Use when an AI agent or user wants
  to plan a multi-stage video production across 12 pipelines (animated-explainer,
  cinematic, documentary-montage, animation, avatar-spokesperson, screen-demo,
  etc.), analyze a reference video URL, generate shot-by-shot storyboards with
  cost/provider scoring, pause at Script & Storyboard Approval Gates, and
  compose & publish videos inside the Implemento AI Intelligent Video Workspace.
---

# OpenMontage — Agentic Video Production & Backlot Storyboard Skill

Source: `https://github.com/OpenMontageInc/OpenMontage`
Hosted Workspace: `https://implemento.ai/workspace.html#openmontage`
Headless Agent Endpoint: `https://implemento.ai/agent.html?engine=openmontage&pipeline=animated-explainer&topic=<TOPIC>&autorun=true`

## Rule Zero — Pipeline-Driven Production

Every video production goes through a structured state machine:

```text
idea -> script (Gate 1) -> scene_plan / storyboard (Gate 2) -> assets -> edit -> compose (Gate 3) -> publish
```

## 1. Select a Pipeline (`references/pipeline_defs/`)
Choose the matching manifest before writing scripts or generating assets:
- `animated-explainer.yaml` — Narrated animated explainers (HyperFrames / Remotion)
- `cinematic.yaml` — Trailers, short films, AI motion clips + soundtrack
- `documentary-montage.yaml` — Real archival/stock footage + motion graphics
- `animation.yaml` — Character & stylized animated shorts
- `avatar-spokesperson.yaml` — Presenter/spokesperson video (Synthesia / HeyGen / Implemento Avatar)
- `character-animation.yaml` — Rigged character action timelines
- `clip-factory.yaml` — High-volume social vertical clips (9:16)
- `hybrid.yaml` — Live footage + AI visuals + kinetic graphics
- `localization-dub.yaml` — Multi-language dubbing & caption localization
- `podcast-repurpose.yaml` — Turn audio/video podcasts into visual clips
- `screen-demo.yaml` — Product UI / codebase walkthroughs
- `talking-head.yaml` — Direct-to-camera speaker explainers

## 2. Reference Video Entry Point
When a user provides a reference video URL (YouTube, Short, Reel, TikTok), analyze transcript, pacing, hook style, scene cadence, and tone first (`references/meta/video-reference-analyst.md`), then propose 2–3 differentiated concepts with transparent cost estimates before spending credits.

## 3. Canonical Production Artifacts & Backlot Approval Gates
Generate and persist canonical artifacts for inspection and human sign-off inside the workspace:
1. **`brief` & `script` (Script Approval Gate)** — Screenplay beats, hook, pacing, target runtime, and provider/cost budget. Pause for approval.
2. **`scene_plan` & `asset_manifest` (Storyboard Filmstrip Approval Gate)** — Scene-by-scene contact sheet with shot framing, visual prompt, asset provider (`HyperFrames`, `Remotion`, `Veo`, `Kling`, `Blender`, `Stock Footage`), per-shot estimated cost, and quality score. Reviewers approve or request retakes per scene BEFORE final render.
3. **`edit_decisions`, `render_report` & `publish_log` (Final Cut Approval Gate)** — Multi-point self-review (ffprobe, frame sampling, loudness, subtitle sync, anti-slide-deck check), playable preview inside the workspace, and 1-click publish to the Made Videos Library & customer embed player (`https://implemento.ai/embed.html`).

## 4. Deep References
- Full Agent Operating Contract: [AGENT_GUIDE.md](./references/AGENT_GUIDE.md)
- Architecture & Artifacts: [PROJECT_CONTEXT.md](./references/PROJECT_CONTEXT.md)
- Skill & Tool Registry Index: [SKILLS_INDEX.md](./references/SKILLS_INDEX.md)
- Meta Skills (Reviewer, Checkpoint Protocol, Reference Analyst): `./references/meta/`
- Pipeline Manifests: `./references/pipeline_defs/`
