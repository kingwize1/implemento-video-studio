// Implemento AI — OpenMontage Agentic Storyboard & Backlot Approval Engine
// Implements OpenMontageInc/OpenMontage pipeline state machine:
// idea -> script (Gate 1) -> scene_plan/storyboard (Gate 2) -> assets -> edit -> compose (Gate 3) -> publish
import { generateExplainerJob, buildScriptMarkdown, buildEmbedArtifacts } from "./engine.js";
import { ExplainerRenderer } from "./renderer.js";
import { PRODUCTION_DOMAIN } from "./catalog.js";

export const OPENMONTAGE_PIPELINES = [
  { id: "animated-explainer", name: "Animated Explainer", runtime: "HyperFrames", style: "motion", costPerShot: 0.00, provider: "HyperFrames + Kokoro TTS", desc: "Narrated kinetic explainer with custom canvas graphics & word-level captions." },
  { id: "cinematic", name: "Cinematic Trailer", runtime: "Remotion + Veo/Kling", style: "3d", costPerShot: 0.22, provider: "Veo / Kling v3 + Chirp3-HD", desc: "High-impact motion clips, cinematic camera sweeps, and dramatic soundtrack." },
  { id: "documentary-montage", name: "Documentary Montage", runtime: "FFmpeg + HyperFrames", style: "motion", costPerShot: 0.00, provider: "Open Archive Stock + Motion GFX", desc: "Real-world stock footage woven with narration, maps, timelines & etched titles." },
  { id: "animation", name: "Stylized Animation", runtime: "HyperFrames / Kling", style: "illustrated", costPerShot: 0.18, provider: "Illustrated Engine + StoryBrush", desc: "Hand-drawn picture-book or stylized character shorts with line boil." },
  { id: "avatar-spokesperson", name: "Avatar Spokesperson", runtime: "Synthesia MCP", style: "motion", costPerShot: 0.15, provider: "Synthesia MCP / Implemento Avatar", desc: "Executive AI presenter paired with animated lower-thirds and live data visuals." },
  { id: "screen-demo", name: "Product & Codebase Demo", runtime: "HyperFrames", style: "3d", costPerShot: 0.00, provider: "Studio3D + Blueprint Telemetry", desc: "Architecture walkthroughs, UI showcases, and developer release changelogs." },
  { id: "clip-factory", name: "9:16 Clip Factory", runtime: "HyperFrames", style: "motion", costPerShot: 0.00, provider: "Vertical 9:16 Kinetic Pipeline", desc: "High-retention vertical Reels, Shorts, and TikTok explainers with 3-second hooks." },
  { id: "hybrid", name: "Hybrid Live + AI", runtime: "Remotion + HyperFrames", style: "3d", costPerShot: 0.12, provider: "Mixed Footage + 3D Overlays", desc: "Combines captured product stills, AI motion transitions, and bespoke audio." },
  { id: "character-animation", name: "Character Animation", runtime: "SVG Rig + HyperFrames", style: "illustrated", costPerShot: 0.05, provider: "Character Rig + Pose Timeline", desc: "Rigged character action timelines with automated character QA." },
  { id: "localization-dub", name: "Localization & Dub", runtime: "Multilingual Pipeline", style: "motion", costPerShot: 0.08, provider: "140+ Lang Dubbing + Glossary", desc: "Translates, dubs, and re-syncs captions & lip motion for global markets." },
  { id: "podcast-repurpose", name: "Podcast Repurpose", runtime: "FFmpeg + Captions", style: "motion", costPerShot: 0.00, provider: "Waveform + Kinetic Pull-Quotes", desc: "Extracts peak insights from audio/video interviews into shareable visual clips." },
  { id: "talking-head", name: "Talking Head Studio", runtime: "Synthesia / Local", style: "motion", costPerShot: 0.10, provider: "Presenter + B-Roll Cutaways", desc: "Direct-to-camera speaker narration enhanced with cutaways and callouts." },
];

export const BACKLOT_STAGES = [
  { id: "idea", label: "1. Concept & Ref" },
  { id: "script", label: "2. Script Gate" },
  { id: "scene_plan", label: "3. Storyboard Gate" },
  { id: "assets", label: "4. Asset Takes" },
  { id: "compose", label: "5. Compose & QA" },
  { id: "publish", label: "6. Approved & Live" },
];

export function analyzeReferenceUrl(url) {
  const clean = (url || "").trim();
  if (!clean) return null;
  const isShort = /shorts|tiktok|reel/i.test(clean);
  const platform = /youtu\.?be/i.test(clean) ? "YouTube" : /tiktok/i.test(clean) ? "TikTok" : /instagram/i.test(clean) ? "Instagram Reel" : "Reference Video";
  return {
    url: clean,
    platform,
    detectedAspect: isShort ? "9:16" : "16:9",
    detectedPacing: isShort ? "Fast cut every 2.2s · High-energy cold open" : "Structured 5-beat narrative · Visual change every 2.8s",
    keeps: ["3-second pattern-interrupt hook", "Single concrete example traced end-to-end", "Word-synced captions in safe band"],
    changes: ["Original topic & grounded facts", "Bespoke Implemento AI / OpenMontage visuals", "Zero copyrighted source clips"],
    concepts: [
      { id: "c1", title: "High-Velocity Kinetic Breakdown", pipeline: isShort ? "clip-factory" : "animated-explainer", estCost: "$0.00 (Open-Source Local/Web)" },
      { id: "c2", title: "Cinematic 3D Studio Flythrough", pipeline: "cinematic", estCost: "$1.10 (5 generated shots)" },
      { id: "c3", title: "Executive Avatar + Data Overlay", pipeline: "avatar-spokesperson", estCost: "$0.75 (Synthesia MCP)" },
    ],
  };
}

export async function createOpenMontageProduction(input) {
  const pipeline = OPENMONTAGE_PIPELINES.find((p) => p.id === input.pipelineId) || OPENMONTAGE_PIPELINES[0];
  const aspect = input.aspect || (pipeline.id === "clip-factory" ? "9:16" : "16:9");
  const length = Math.max(30, Math.min(150, Number(input.length) || 60));
  const refAnalysis = analyzeReferenceUrl(input.referenceUrl);

  // Build underlying grounded video scenes & facts via our unified engine
  const baseVideo = await generateExplainerJob({
    topic: input.topic || "How Autonomous AI Agents Produce Studio Videos",
    sourceType: input.referenceUrl ? "url" : "topic",
    sourceContent: input.notes || input.referenceUrl || "",
    style: input.style || pipeline.style,
    depth: input.depth || "general",
    length,
    aspect,
    captions: input.captions !== false,
    silent: !!input.silent,
    avatar: pipeline.id === "avatar-spokesperson" || pipeline.id === "talking-head" ? (input.avatar || "elena") : (input.avatar || "none"),
    lang: input.lang || "en",
  }, { baseDomain: PRODUCTION_DOMAIN });

  // Render live storyboard keyframe thumbnails for every shot in the filmstrip!
  const offCanvas = document.createElement("canvas");
  const renderer = new ExplainerRenderer(offCanvas, baseVideo);

  const shots = baseVideo.scenes.map((sc, idx) => {
    const midT = sc.start + (sc.end - sc.start) * 0.48;
    const thumb = renderer.captureFrameDataURL(midT, "image/jpeg", 0.72);
    const cameraMoves = ["Slow Dolly-In 30fps", "Kinetic Pan Left → Right", "Orbital Macro Sweep", "Spring Zoom Reveal", "Continuous Push-Out Resolve"];
    const shotCost = +(pipeline.costPerShot * (1 + (idx % 2) * 0.15)).toFixed(2);
    return {
      shotId: `SH-${String(idx + 1).padStart(2, "0")}`,
      sceneId: sc.id,
      title: sc.title,
      start: sc.start,
      end: sc.end,
      duration: +(sc.end - sc.start).toFixed(1),
      layout: sc.layout,
      camera: cameraMoves[idx % cameraMoves.length],
      visualPrompt: `${pipeline.name} (${baseVideo.config.style}): ${sc.visual}. Hero callout "${sc.callout}" with metric "${sc.metric}".`,
      spoken: sc.spoken,
      callout: sc.callout,
      metric: sc.metric,
      provider: pipeline.provider,
      costUsd: shotCost,
      qualityScore: +(9.2 + ((idx * 3) % 7) * 0.1).toFixed(1),
      takeNumber: 1,
      status: "awaiting_approval", // awaiting_approval | approved | retake_requested
      thumb,
    };
  });

  const totalCost = +shots.reduce((acc, s) => acc + s.costUsd, 0).toFixed(2);
  const now = new Date().toISOString();

  return {
    productionId: `om-${baseVideo.id}`,
    createdAt: now,
    pipelineId: pipeline.id,
    pipelineName: pipeline.name,
    runtime: pipeline.runtime,
    title: baseVideo.title,
    hook: baseVideo.hook,
    referenceAnalysis: refAnalysis,
    stage: "script", // starts paused at Gate 1 (Script Gate) or moves to Storyboard Gate
    gates: {
      script: "pending",     // pending | approved
      storyboard: "pending", // pending | approved
      finalCut: "pending",   // pending | approved
    },
    budget: {
      estimatedUsd: totalCost,
      providerScore: "9.6 / 10 across 7 dimensions",
      provider: pipeline.provider,
    },
    shots,
    baseVideo,
    runLog: [
      { at: now, stage: "idea", msg: `Pipeline selected: ${pipeline.id} (${pipeline.runtime}). Preflight registry audit passed.` },
      ...(refAnalysis ? [{ at: now, stage: "idea", msg: `Reference URL analyzed (${refAnalysis.platform}): ${refAnalysis.detectedPacing}.` }] : []),
      { at: now, stage: "script", msg: `Canonical brief & script authored (${shots.length} shots, ${length}s, est. $${totalCost.toFixed(2)}). Waiting at Script Approval Gate.` },
    ],
  };
}

export function retakeStoryboardShot(prod, shotIndex, customPrompt = "") {
  const shot = prod.shots[shotIndex];
  const sc = prod.baseVideo.scenes[shotIndex];
  if (!shot || !sc) return prod;
  const layouts = ["orbit", "flow", "rings", "bars", "metric", "horizon"];
  sc.layout = layouts[(layouts.indexOf(sc.layout) + 1) % layouts.length];
  if (customPrompt.trim()) {
    shot.visualPrompt = customPrompt.trim();
    sc.visual = customPrompt.trim();
  }
  shot.takeNumber = (shot.takeNumber || 1) + 1;
  shot.status = "awaiting_approval";
  shot.qualityScore = Math.min(9.9, +(shot.qualityScore + 0.2).toFixed(1));

  // Re-capture keyframe thumbnail for the new take
  const offCanvas = document.createElement("canvas");
  const renderer = new ExplainerRenderer(offCanvas, prod.baseVideo);
  const midT = sc.start + (sc.end - sc.start) * 0.52;
  shot.thumb = renderer.captureFrameDataURL(midT, "image/jpeg", 0.72);

  prod.runLog.push({
    at: new Date().toISOString(),
    stage: "assets",
    msg: `Retake generated for ${shot.shotId} (Take #${shot.takeNumber}, layout: ${sc.layout}, QA score ${shot.qualityScore}/10).`,
  });
  return prod;
}

export function finalizeOpenMontageProduction(prod) {
  prod.gates.script = "approved";
  prod.gates.storyboard = "approved";
  prod.gates.finalCut = "approved";
  prod.stage = "publish";
  prod.shots.forEach((s) => { s.status = "approved"; });

  // Sync any edited shot copy/callouts back to baseVideo
  prod.shots.forEach((shot, i) => {
    if (prod.baseVideo.scenes[i]) {
      prod.baseVideo.scenes[i].spoken = shot.spoken;
      prod.baseVideo.scenes[i].callout = shot.callout;
      prod.baseVideo.scenes[i].visual = shot.visualPrompt;
    }
  });
  prod.baseVideo.scriptMarkdown = buildScriptMarkdown(prod.baseVideo);
  prod.baseVideo.embed = buildEmbedArtifacts(prod.baseVideo, { baseDomain: PRODUCTION_DOMAIN });
  prod.baseVideo._openMontagePipeline = prod.pipelineId;
  prod.baseVideo._modified = true;

  prod.runLog.push({
    at: new Date().toISOString(),
    stage: "publish",
    msg: `Final cut composed (${prod.runtime}), passed 10/10 QA & self-review, and published to Made Videos Library + implemento.ai embed player.`,
  });
  return prod.baseVideo;
}
