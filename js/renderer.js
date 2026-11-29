// Implemento AI — Multi-Engine 30fps Explainer Video Renderer (Motion, Illustrated, 3D + Synthesia Avatars & Brand Kit)
import { VISUAL_THEMES, AVATAR_CATALOG } from "./catalog.js";

function seededRand(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - clamp(t, 0, 1), 3);
}

function hexToRgba(hex, alpha = 1) {
  if (!hex || !hex.startsWith("#")) return `rgba(59,130,246,${alpha})`;
  let h = hex.slice(1);
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const num = parseInt(h, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

export function getDimensions(aspect) {
  if (aspect === "9:16") return { w: 720, h: 1280, fullW: 1080, fullH: 1920 };
  if (aspect === "1:1") return { w: 800, h: 800, fullW: 1080, fullH: 1080 };
  return { w: 1280, h: 720, fullW: 1920, fullH: 1080 };
}

export class ExplainerRenderer {
  constructor(canvas, videoData, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { willReadFrequently: true });
    this.video = videoData;
    this.options = {
      enableSpeech: false,
      enableMusic: false,
      whitelabel: false,
      accentOverride: "",
      captionsOverride: null,
      ...options,
    };
    this.currentTime = 0;
    this.playing = false;
    this.playbackRate = 1;
    this._raf = null;
    this._lastTs = 0;
    this._spokenSceneId = null;
    this._audioCtx = null;
    this._avatarImg = null;
    this._logoImg = null;
    this.listeners = { timeupdate: [], ended: [], scenechange: [], playstate: [] };
    this.setVideo(videoData);
  }

  on(event, fn) {
    if (this.listeners[event]) this.listeners[event].push(fn);
  }

  emit(event, payload) {
    (this.listeners[event] || []).forEach((fn) => fn(payload));
  }

  setVideo(videoData) {
    this.video = videoData;
    const dims = getDimensions(videoData?.config?.aspect || "16:9");
    this.canvas.width = dims.w;
    this.canvas.height = dims.h;
    this.duration = this.getDuration();
    this._spokenSceneId = null;
    this._loadCustomAssets();
    this.renderFrame(this.currentTime);
  }

  _loadCustomAssets() {
    this._avatarImg = null;
    this._logoImg = null;
    const customAvatar = this.video?.config?.customAvatarUrl;
    if (customAvatar) {
      const img = new Image();
      img.onload = () => { this._avatarImg = img; this.renderFrame(this.currentTime); };
      img.src = customAvatar;
    }
    const logoUrl = this.video?.config?.brandKit?.logoDataUrl;
    if (logoUrl) {
      const img = new Image();
      img.onload = () => { this._logoImg = img; this.renderFrame(this.currentTime); };
      img.src = logoUrl;
    }
  }

  getDuration() {
    const scenes = this.video?.scenes || [];
    if (!scenes.length) return 30;
    return Math.max(1, scenes[scenes.length - 1].end);
  }

  getSceneAt(t) {
    const scenes = this.video?.scenes || [];
    return scenes.find((s) => t >= s.start && t < s.end) || scenes[scenes.length - 1] || {
      id: "s01", start: 0, end: 10, title: "Scene 1", layout: "orbit", callout: "EXPLAINER", metric: "LIVE", spoken: "",
    };
  }

  seek(t) {
    this.currentTime = clamp(t, 0, Math.max(0.01, this.duration - 0.001));
    this._spokenSceneId = null;
    if (window.speechSynthesis) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
    this.renderFrame(this.currentTime);
    this.emit("timeupdate", { currentTime: this.currentTime, duration: this.duration, scene: this.getSceneAt(this.currentTime) });
  }

  play() {
    if (this.playing) return;
    if (this.currentTime >= this.duration - 0.05) this.currentTime = 0;
    this.playing = true;
    this._lastTs = performance.now();
    this.emit("playstate", { playing: true });
    this._tick(this._lastTs);
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
    if (window.speechSynthesis) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
    this.emit("playstate", { playing: false });
  }

  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }

  setPlaybackRate(rate) {
    this.playbackRate = clamp(Number(rate) || 1, 0.25, 2.5);
  }

  _maybeSpeak(scene) {
    if (!this.options.enableSpeech || this.video?.config?.silent) return;
    if (!window.speechSynthesis || !scene?.spoken) return;
    if (this._spokenSceneId === scene.id) return;
    this._spokenSceneId = scene.id;
    try {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(scene.spoken);
      utt.rate = clamp(1.04 * this.playbackRate, 0.7, 1.8);
      const langMap = { es: "es-ES", fr: "fr-FR", de: "de-DE", pt: "pt-BR", ja: "ja-JP", zh: "zh-CN", ko: "ko-KR", hi: "hi-IN", ar: "ar-SA", it: "it-IT", nl: "nl-NL" };
      utt.lang = langMap[this.video?.config?.lang] || "en-US";
      window.speechSynthesis.speak(utt);
    } catch {}
  }

  _tick(now) {
    if (!this.playing) return;
    const dt = Math.min(0.1, (now - this._lastTs) / 1000) * this.playbackRate;
    this._lastTs = now;
    const prevScene = this.getSceneAt(this.currentTime);
    this.currentTime += dt;
    if (this.currentTime >= this.duration) {
      this.currentTime = this.duration;
      this.renderFrame(this.duration - 0.01);
      this.pause();
      this.emit("ended", { videoId: this.video?.id });
      return;
    }
    const curScene = this.getSceneAt(this.currentTime);
    if (curScene.id !== prevScene.id) {
      this.emit("scenechange", { scene: curScene });
    }
    this._maybeSpeak(curScene);
    this.renderFrame(this.currentTime);
    this.emit("timeupdate", { currentTime: this.currentTime, duration: this.duration, scene: curScene });
    this._raf = requestAnimationFrame((ts) => this._tick(ts));
  }

  renderFrame(t) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const cfg = this.video?.config || {};
    const style = cfg.style || "motion";
    const themeBase = VISUAL_THEMES[cfg.theme || "default"] || VISUAL_THEMES.default;
    const accent = this.options.accentOverride || cfg.brandKit?.primary || themeBase.accent;
    const accent2 = cfg.brandKit?.secondary || themeBase.accent2;
    const scene = this.getSceneAt(t);
    const sceneDur = Math.max(0.5, scene.end - scene.start);
    const localT = clamp((t - scene.start) / sceneDur, 0, 1);
    const sceneIdx = Math.max(0, (this.video?.scenes || []).findIndex((s) => s.id === scene.id));
    const isVertical = H > W;
    const showCaptions = this.options.captionsOverride !== null ? this.options.captionsOverride : cfg.captions !== false;

    // 1. Background per visual style
    ctx.save();
    if (style === "illustrated") {
      this._drawIllustratedBg(ctx, W, H, themeBase, t);
    } else if (style === "3d") {
      this._draw3DBg(ctx, W, H, themeBase, accent, t);
    } else {
      this._drawMotionBg(ctx, W, H, themeBase, accent, t);
    }

    // Visual safe area (upper 78% so captions never collide)
    const stageH = showCaptions ? H * (isVertical ? 0.72 : 0.78) : H * 0.92;
    const cx = W * 0.5;
    const cy = stageH * 0.53;
    const scale = Math.min(W, stageH) / 620;

    // 2. Hero visual choreography (60–85% of viewport, transforming continuously!)
    if (style === "3d") {
      this._draw3DHero(ctx, cx, cy, W, stageH, scale, scene, sceneIdx, t, localT, accent, accent2, themeBase);
    } else if (style === "illustrated") {
      this._drawIllustratedHero(ctx, cx, cy, W, stageH, scale, scene, sceneIdx, t, localT, accent, accent2, themeBase);
    } else {
      this._drawMotionHero(ctx, cx, cy, W, stageH, scale, scene, sceneIdx, t, localT, accent, accent2, themeBase);
    }

    // 3. Top Header Ribbon (Scene pill + Brand Kit Watermark)
    this._drawTopHUD(ctx, W, H, scene, sceneIdx, accent, themeBase, cfg, t);

    // 4. Synthesia-parity AI Avatar Presenter Overlay
    if (cfg.avatar && cfg.avatar !== "none") {
      this._drawAvatarOverlay(ctx, W, H, cfg, scene, t, localT, accent);
    }

    // 5. Word-by-word Synchronized Captions (in dedicated safe band)
    if (showCaptions && scene.spoken) {
      this._drawCaptions(ctx, W, H, scene, localT, themeBase, accent, isVertical);
    }

    // 6. Progress micro-bar at bottom edge
    ctx.fillStyle = hexToRgba(accent, 0.25);
    ctx.fillRect(0, H - 4, W, 4);
    ctx.fillStyle = accent;
    ctx.fillRect(0, H - 4, W * clamp(t / Math.max(1, this.duration), 0, 1), 4);
    ctx.restore();
  }

  _drawMotionBg(ctx, W, H, theme, accent, t) {
    const grad = ctx.createRadialGradient(
      W * (0.5 + 0.14 * Math.sin(t * 0.45)),
      H * (0.36 + 0.08 * Math.cos(t * 0.35)),
      20,
      W * 0.5,
      H * 0.5,
      Math.max(W, H) * 0.85
    );
    grad.addColorStop(0, hexToRgba(accent, theme.id === "paper" ? 0.13 : 0.2));
    grad.addColorStop(1, theme.background);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle kinetic dot matrix shifting with camera motion
    const gap = 46;
    const ox = (t * 14) % gap;
    const oy = (t * 8) % gap;
    ctx.fillStyle = theme.id === "paper" ? "rgba(24,24,27,0.06)" : "rgba(255,255,255,0.055)";
    for (let x = -gap + ox; x < W + gap; x += gap) {
      for (let y = -gap + oy; y < H + gap; y += gap) {
        ctx.beginPath();
        ctx.arc(x, y, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  _drawIllustratedBg(ctx, W, H, theme, t) {
    ctx.fillStyle = theme.id === "default" ? "#F7F2E7" : theme.background;
    ctx.fillRect(0, 0, W, H);
    // Warm watercolor wash
    const wash = ctx.createRadialGradient(W * 0.3, H * 0.3, 40, W * 0.5, H * 0.5, Math.max(W, H) * 0.8);
    wash.addColorStop(0, "rgba(245, 194, 107, 0.16)");
    wash.addColorStop(0.6, "rgba(59, 130, 246, 0.07)");
    wash.addColorStop(1, "rgba(24, 24, 27, 0.03)");
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, W, H);

    // Paper grain strokes (10fps subtle boil)
    const boil = Math.floor(t * 10);
    ctx.strokeStyle = "rgba(120, 105, 85, 0.07)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 26; i++) {
      const x = seededRand(i + 1) * W;
      const y = seededRand(i + 91) * H;
      const len = 18 + seededRand(i + 41) * 44;
      const jx = (seededRand(i * 7 + boil) - 0.5) * 2;
      ctx.beginPath();
      ctx.moveTo(x + jx, y);
      ctx.lineTo(x + len + jx, y + (seededRand(i + 12) - 0.5) * 6);
      ctx.stroke();
    }
  }

  _draw3DBg(ctx, W, H, theme, accent, t) {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, theme.id === "paper" ? "#0f172a" : theme.background);
    grad.addColorStop(0.55, "#0d1629");
    grad.addColorStop(1, "#060912");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Volumetric studio rim glow
    const glow = ctx.createRadialGradient(W * 0.5, H * 0.42, 10, W * 0.5, H * 0.42, Math.max(W, H) * 0.55);
    glow.addColorStop(0, hexToRgba(accent, 0.28));
    glow.addColorStop(0.5, hexToRgba("#818cf8", 0.08));
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // 3D perspective floor grid flying toward camera
    const horizonY = H * 0.62;
    ctx.strokeStyle = hexToRgba(accent, 0.18);
    ctx.lineWidth = 1;
    for (let i = -8; i <= 8; i++) {
      ctx.beginPath();
      ctx.moveTo(W * 0.5 + i * 24, horizonY);
      ctx.lineTo(W * 0.5 + i * 210, H);
      ctx.stroke();
    }
    const zOffset = (t * 0.7) % 1;
    for (let j = 0; j < 9; j++) {
      const p = Math.pow((j + zOffset) / 9, 2.1);
      const y = horizonY + p * (H - horizonY);
      ctx.strokeStyle = hexToRgba(accent, 0.06 + p * 0.22);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
  }

  _drawMotionHero(ctx, cx, cy, W, stageH, scale, scene, idx, t, localT, accent, accent2, theme) {
    const enter = easeOutCubic(localT * 3.2);
    const layout = scene.layout || ["orbit", "flow", "rings", "bars", "metric"][idx % 5];
    const fg = theme.id === "paper" ? "#18181B" : "#F8FAFC";
    const subFg = theme.id === "paper" ? "#52525B" : "#94A3B8";

    ctx.save();
    // Dynamic kinetic hero choreography filling 65–80% of canvas
    if (layout === "orbit" || layout === "collapse" || layout === "horizon") {
      const rings = 4;
      const pulse = layout === "collapse" ? 1 - 0.35 * Math.sin(localT * Math.PI) : 1 + 0.05 * Math.sin(t * 3.1);
      for (let r = 1; r <= rings; r++) {
        const rad = (58 + r * 48) * scale * pulse * enter;
        ctx.strokeStyle = hexToRgba(r % 2 ? accent : accent2, 0.2 + r * 0.12);
        ctx.lineWidth = (r === 2 ? 3.5 : 1.8) * scale;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, t * (0.4 + r * 0.18), t * (0.4 + r * 0.18) + Math.PI * 1.45);
        ctx.stroke();

        // Orbiting kinetic nodes
        const ang = t * (0.85 * (r % 2 ? 1 : -1)) + r * 1.7;
        const nx = cx + Math.cos(ang) * rad;
        const ny = cy + Math.sin(ang) * rad;
        ctx.fillStyle = r % 2 ? accent : accent2;
        ctx.beginPath();
        ctx.arc(nx, ny, (6 + r * 1.3) * scale, 0, Math.PI * 2);
        ctx.fill();
      }

      // Central core energy sphere
      const coreR = (54 + 6 * Math.sin(t * 4)) * scale * enter;
      const coreG = ctx.createRadialGradient(cx, cy, 4, cx, cy, coreR * 1.5);
      coreG.addColorStop(0, layout === "horizon" ? "#050507" : "#ffffff");
      coreG.addColorStop(0.45, accent);
      coreG.addColorStop(1, hexToRgba(accent2, 0));
      ctx.fillStyle = coreG;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR * 1.45, 0, Math.PI * 2);
      ctx.fill();
    } else if (layout === "flow") {
      const nodes = 5;
      const span = Math.min(W * 0.72, 760 * scale);
      const startX = cx - span / 2;
      const pts = [];
      for (let i = 0; i < nodes; i++) {
        const px = startX + (span / (nodes - 1)) * i;
        const py = cy + Math.sin(t * 2.2 + i * 1.15) * 58 * scale;
        pts.push({ x: px, y: py });
      }
      // Animated Bezier conduit
      ctx.strokeStyle = hexToRgba(accent, 0.32);
      ctx.lineWidth = 6 * scale;
      ctx.lineCap = "round";
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      // Traveling signal pulse
      const seg = clamp(localT * (nodes - 1), 0, nodes - 1.001);
      const si = Math.floor(seg);
      const sf = seg - si;
      const pulseX = pts[si].x + (pts[si + 1].x - pts[si].x) * sf;
      const pulseY = pts[si].y + (pts[si + 1].y - pts[si].y) * sf;
      ctx.fillStyle = accent2;
      ctx.shadowColor = accent2;
      ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.arc(pulseX, pulseY, 13 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      pts.forEach((p, i) => {
        const active = i <= si + 0.3;
        ctx.fillStyle = active ? accent : theme.surface2;
        ctx.strokeStyle = active ? "#fff" : hexToRgba(accent, 0.5);
        ctx.lineWidth = 2.5 * scale;
        ctx.beginPath();
        ctx.arc(p.x, p.y, (active ? 22 : 17) * scale * enter, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#fff";
        ctx.font = `700 ${Math.round(14 * scale)}px Inter, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`0${i + 1}`, p.x, p.y);
      });
    } else if (layout === "bars") {
      const count = 8;
      const chartW = Math.min(W * 0.72, 700 * scale);
      const barW = (chartW / count) * 0.62;
      const baseLine = cy + 125 * scale;
      for (let i = 0; i < count; i++) {
        const bx = cx - chartW / 2 + i * (chartW / count) + barW * 0.25;
        const hNorm = 0.3 + 0.65 * Math.abs(Math.sin(i * 0.75 + t * 1.45 + idx));
        const bh = hNorm * 245 * scale * enter;
        const g = ctx.createLinearGradient(bx, baseLine - bh, bx, baseLine);
        g.addColorStop(0, i % 2 ? accent2 : accent);
        g.addColorStop(1, hexToRgba(accent, 0.25));
        ctx.fillStyle = g;
        this._roundRect(ctx, bx, baseLine - bh, barW, bh, 8 * scale);
        ctx.fill();
      }
      // Animated trend line across tops
      ctx.strokeStyle = accent2;
      ctx.lineWidth = 3.5 * scale;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const bx = cx - chartW / 2 + i * (chartW / count) + barW * 0.75;
        const hNorm = 0.3 + 0.65 * Math.abs(Math.sin(i * 0.75 + t * 1.45 + idx));
        const by = baseLine - hNorm * 245 * scale * enter - 12 * scale;
        if (i === 0) ctx.moveTo(bx, by);
        else ctx.lineTo(bx, by);
      }
      ctx.stroke();
    } else if (layout === "rings") {
      // Concentric expanding harmonic telemetry rings
      for (let i = 0; i < 6; i++) {
        const prog = (localT * 1.5 + i / 6) % 1;
        const rad = (40 + prog * 230) * scale;
        ctx.strokeStyle = hexToRgba(i % 2 ? accent : accent2, (1 - prog) * 0.75);
        ctx.lineWidth = (4 - prog * 2.5) * scale;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Kinetic waveform ribbon
      ctx.strokeStyle = fg;
      ctx.lineWidth = 3 * scale;
      ctx.beginPath();
      const waveW = Math.min(W * 0.74, 720 * scale);
      for (let x = -waveW / 2; x <= waveW / 2; x += 8) {
        const norm = x / (waveW / 2);
        const env = 1 - norm * norm;
        const wy = cy + Math.sin(x * 0.032 + t * 6.5) * 62 * scale * env * enter;
        if (x === -waveW / 2) ctx.moveTo(cx + x, wy);
        else ctx.lineTo(cx + x, wy);
      }
      ctx.stroke();
    } else {
      // Hero metric / kinetic spotlight ring
      const rad = 148 * scale * enter;
      ctx.strokeStyle = hexToRgba(accent, 0.25);
      ctx.lineWidth = 14 * scale;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = accent;
      ctx.lineWidth = 14 * scale;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(cx, cy, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (0.25 + 0.72 * easeOutCubic(localT * 1.4)));
      ctx.stroke();

      // Orbiting sparks
      for (let k = 0; k < 12; k++) {
        const a = t * 0.9 + (k / 12) * Math.PI * 2;
        const sr = (182 + 12 * Math.sin(t * 3 + k)) * scale;
        ctx.fillStyle = hexToRgba(k % 2 ? accent2 : accent, 0.7);
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * sr, cy + Math.sin(a) * sr, 4 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Crisp 1–4 word Hero Callout + Metric (high contrast, above caption band)
    const callout = (scene.callout || scene.title || "EXPLAINER").toUpperCase();
    const metric = (scene.metric || "").toUpperCase();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const fontFamily = this.video?.config?.brandKit?.font || "Inter";
    if (metric) {
      ctx.fillStyle = accent2;
      ctx.font = `800 ${Math.round(54 * scale)}px ${fontFamily}, sans-serif`;
      ctx.fillText(metric, cx, cy - 12 * scale + (1 - enter) * 16);
    }
    ctx.fillStyle = fg;
    ctx.font = `800 ${Math.round((metric ? 26 : 38) * scale)}px ${fontFamily}, sans-serif`;
    ctx.fillText(callout, cx, cy + (metric ? 36 : 0) * scale + (1 - enter) * 12);

    ctx.fillStyle = subFg;
    ctx.font = `600 ${Math.round(14 * scale)}px ${fontFamily}, sans-serif`;
    ctx.fillText(scene.title || "", cx, stageH - 26 * scale);
    ctx.restore();
  }

  _drawIllustratedHero(ctx, cx, cy, W, stageH, scale, scene, idx, t, localT, accent, accent2) {
    // 10fps hand-drawn line boil just like petergyang/video-explainer illustrated.js!
    const boil = Math.floor(t * 10);
    const enter = easeOutCubic(localT * 3);
    const ink = "#1E1B18";
    const jitter = (seed, amp = 3.2) => (seededRand(seed + boil * 13) - 0.5) * amp * scale;

    ctx.save();
    // Gouache pastel backing blob
    ctx.fillStyle = hexToRgba(accent, 0.17);
    ctx.beginPath();
    for (let i = 0; i <= 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const r = (155 + 18 * Math.sin(a * 3 + t * 1.2 + idx) + jitter(i * 11, 5)) * scale * enter;
      const px = cx + Math.cos(a) * r * 1.28;
      const py = cy + Math.sin(a) * r * 0.92;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    // Second warm pastel accent blob
    ctx.fillStyle = hexToRgba(accent2, 0.22);
    ctx.beginPath();
    ctx.arc(cx + Math.cos(t * 0.9) * 110 * scale, cy - 35 * scale + Math.sin(t * 1.4) * 28 * scale, 68 * scale * enter, 0, Math.PI * 2);
    ctx.fill();

    // Hand-drawn sketchy double-stroke frame + story elements
    const drawSketchCircle = (x, y, r, stroke = ink) => {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 3 * scale;
      for (let pass = 0; pass < 2; pass++) {
        ctx.beginPath();
        for (let i = 0; i <= 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          const rr = r + jitter(i * 19 + pass * 100, 4.5);
          const px = x + Math.cos(a) * rr;
          const py = y + Math.sin(a) * rr;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    };

    // Animated hand-drawn storytelling gears / nodes / journey arrows
    const leftX = cx - 155 * scale;
    const rightX = cx + 155 * scale;
    const bob = Math.sin(t * 2.5) * 14 * scale;
    drawSketchCircle(leftX, cy + bob, 46 * scale * enter, ink);
    drawSketchCircle(cx, cy - bob * 0.7, 68 * scale * enter, accent);
    drawSketchCircle(rightX, cy + bob * 0.6, 46 * scale * enter, ink);

    // Wobbly hand-drawn connecting arcs
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3 * scale;
    ctx.setLineDash([10 * scale, 7 * scale]);
    ctx.beginPath();
    ctx.moveTo(leftX + 48 * scale, cy + bob);
    ctx.quadraticCurveTo(cx - 75 * scale, cy - 85 * scale + jitter(5, 6), cx - 68 * scale, cy - bob * 0.7);
    ctx.moveTo(cx + 68 * scale, cy - bob * 0.7);
    ctx.quadraticCurveTo(cx + 75 * scale, cy + 85 * scale + jitter(9, 6), rightX - 48 * scale, cy + bob * 0.6);
    ctx.stroke();
    ctx.setLineDash([]);

    // Moving ink traveler dot along the story path
    const tx = leftX + (rightX - leftX) * ((localT * 1.2) % 1);
    const ty = cy + Math.sin(localT * Math.PI * 3) * 44 * scale;
    ctx.fillStyle = accent2;
    ctx.beginPath();
    ctx.arc(tx, ty, 12 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.5 * scale;
    ctx.stroke();

    // Hand-lettered hero callout
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = ink;
    ctx.font = `800 ${Math.round(38 * scale)}px Georgia, serif`;
    ctx.fillText((scene.callout || scene.title || "").toUpperCase(), cx + jitter(31, 1.8), cy - bob * 0.7 - 6 * scale);
    if (scene.metric) {
      ctx.fillStyle = accent;
      ctx.font = `700 ${Math.round(20 * scale)}px Inter, sans-serif`;
      ctx.fillText(scene.metric.toUpperCase(), cx, cy - bob * 0.7 + 30 * scale);
    }
    ctx.fillStyle = "#57534E";
    ctx.font = `italic 600 ${Math.round(15 * scale)}px Georgia, serif`;
    ctx.fillText(scene.title || "", cx, stageH - 26 * scale);
    ctx.restore();
  }

  _draw3DHero(ctx, cx, cy, W, stageH, scale, scene, idx, t, localT, accent, accent2) {
    // True perspective 3D camera flythrough with rotating polyhedron + orbital satellites + bloom
    const enter = easeOutCubic(localT * 2.8);
    const yaw = t * 0.72 + idx * 0.9;
    const pitch = 0.42 + Math.sin(t * 0.65) * 0.22;
    const dolly = 4.2 - 0.55 * Math.sin(localT * Math.PI);
    const fov = 560 * scale;

    const project = (x, y, z) => {
      // Rotate Y
      const x1 = x * Math.cos(yaw) - z * Math.sin(yaw);
      const z1 = x * Math.sin(yaw) + z * Math.cos(yaw);
      // Rotate X
      const y2 = y * Math.cos(pitch) - z1 * Math.sin(pitch);
      const z2 = y * Math.sin(pitch) + z1 * Math.cos(pitch) + dolly;
      const p = fov / Math.max(0.8, z2);
      return { x: cx + x1 * p, y: cy + y2 * p, z: z2, p };
    };

    ctx.save();
    // 3D Cube / Octahedron nested assembly
    const s = 1.05 * enter;
    const verts = [
      [-s, -s, -s], [s, -s, -s], [s, s, -s], [-s, s, -s],
      [-s, -s, s], [s, -s, s], [s, s, s], [-s, s, s],
    ].map(([x, y, z]) => project(x, y, z));

    const faces = [
      [0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4],
      [2, 3, 7, 6], [0, 3, 7, 4], [1, 2, 6, 5],
    ];
    // Painter's depth sort
    faces
      .map((f) => ({ f, z: f.reduce((acc, i) => acc + verts[i].z, 0) / 4 }))
      .sort((a, b) => b.z - a.z)
      .forEach(({ f, z }) => {
        ctx.beginPath();
        f.forEach((vi, k) => (k === 0 ? ctx.moveTo(verts[vi].x, verts[vi].y) : ctx.lineTo(verts[vi].x, verts[vi].y)));
        ctx.closePath();
        const shade = clamp(1 - (z - 2.6) / 3.2, 0.14, 0.52);
        ctx.fillStyle = hexToRgba(accent, shade * 0.55);
        ctx.fill();
        ctx.strokeStyle = hexToRgba(accent2, 0.78);
        ctx.lineWidth = 2 * scale;
        ctx.stroke();
      });

    // Inner glowing 3D energy core + orbiting 3D telemetry rings
    const ringPts = 40;
    ctx.strokeStyle = hexToRgba("#38bdf8", 0.55);
    ctx.lineWidth = 2.2 * scale;
    ctx.beginPath();
    for (let i = 0; i <= ringPts; i++) {
      const a = (i / ringPts) * Math.PI * 2;
      const p = project(Math.cos(a) * 1.95, Math.sin(a * 2 + t) * 0.25, Math.sin(a) * 1.95);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();

    // Floating 3D satellites with specular bloom
    for (let k = 0; k < 6; k++) {
      const a = t * 1.1 + (k / 6) * Math.PI * 2;
      const p = project(Math.cos(a) * 1.95, Math.sin(a * 2 + t) * 0.25, Math.sin(a) * 1.95);
      ctx.fillStyle = k % 2 ? accent2 : "#38bdf8";
      ctx.shadowColor = accent;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(4, 0.08 * p.p), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    // Camera-facing floating 3D label callout
    const labelY = cy - 155 * scale;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#F8FAFC";
    ctx.font = `800 ${Math.round(34 * scale)}px Inter, sans-serif`;
    ctx.fillText((scene.callout || scene.title || "").toUpperCase(), cx, labelY);
    if (scene.metric) {
      ctx.fillStyle = "#38BDF8";
      ctx.font = `700 ${Math.round(18 * scale)}px JetBrains Mono, monospace`;
      ctx.fillText(scene.metric.toUpperCase(), cx, labelY + 34 * scale);
    }
    ctx.fillStyle = "rgba(226,232,240,0.72)";
    ctx.font = `600 ${Math.round(13.5 * scale)}px Inter, sans-serif`;
    ctx.fillText(`3D STUDIO FLYTHROUGH · ${scene.title || ""}`, cx, stageH - 24 * scale);
    ctx.restore();
  }

  _drawTopHUD(ctx, W, H, scene, idx, accent, theme, cfg) {
    const pad = Math.round(Math.min(W, H) * 0.032);
    const isLight = (cfg.style === "illustrated" && cfg.theme !== "blueprint") || cfg.theme === "paper";
    // Scene badge top-left
    const label = `${scene.id.replace(/^s0+/, "S")} · ${(cfg.style || "motion").toUpperCase()}${cfg.lang && cfg.lang !== "en" ? " · " + cfg.lang.toUpperCase() : ""}`;
    ctx.font = "700 13px JetBrains Mono, monospace";
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = isLight ? "rgba(24,24,27,0.08)" : "rgba(255,255,255,0.1)";
    this._roundRect(ctx, pad, pad, tw + 20, 28, 999);
    ctx.fill();
    ctx.fillStyle = isLight ? "#18181B" : "#F8FAFC";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(label, pad + 10, pad + 14);

    // Brand Kit Watermark top-right (unless white-labeled)
    const bk = cfg.brandKit || {};
    if (!this.options.whitelabel && bk.watermark !== false) {
      const bName = bk.name || "implemento.ai";
      ctx.font = "700 13px Inter, sans-serif";
      const bw = ctx.measureText(bName).width + (this._logoImg ? 28 : 16);
      const bx = W - pad - bw - 10;
      ctx.fillStyle = isLight ? "rgba(24,24,27,0.08)" : "rgba(15,23,42,0.68)";
      this._roundRect(ctx, bx, pad, bw + 10, 28, 8);
      ctx.fill();
      if (this._logoImg) {
        ctx.drawImage(this._logoImg, bx + 6, pad + 5, 18, 18);
      } else {
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(bx + 12, pad + 14, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = isLight ? "#18181B" : "#F8FAFC";
      ctx.textAlign = "left";
      ctx.fillText(bName, bx + (this._logoImg ? 28 : 22), pad + 14);
    }
  }

  _drawAvatarOverlay(ctx, W, H, cfg, scene, t, localT, accent) {
    const av = AVATAR_CATALOG.find((a) => a.id === cfg.avatar) || AVATAR_CATALOG[1];
    const layout = cfg.avatarLayout || "pip";
    const isVertical = H > W;
    const speaking = !cfg.silent && scene.spoken && localT > 0.03 && localT < 0.96;
    const mouthOpen = speaking ? Math.abs(Math.sin(t * 15)) * 6 + 2 : 1.5;
    const blink = (t % 3.8) > 3.66;
    const sway = Math.sin(t * 2.1) * 2.5;

    const r = layout === "full" ? Math.min(W, H) * 0.22 : layout === "split" ? Math.min(W, H) * 0.14 : Math.min(W, H) * (isVertical ? 0.1 : 0.095);
    const ax = layout === "full" ? W * 0.5 : layout === "split" ? W * 0.82 : W - r - 24;
    const ay = layout === "full" ? H * 0.44 : H * (isVertical ? 0.64 : 0.65);

    ctx.save();
    // Avatar halo & circular mask
    ctx.beginPath();
    ctx.arc(ax, ay, r + 4, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(accent, speaking ? 0.55 : 0.25);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(ax, ay, r, 0, Math.PI * 2);
    ctx.clip();

    // Backdrop gradient
    const bg = ctx.createLinearGradient(ax - r, ay - r, ax + r, ay + r);
    bg.addColorStop(0, av.color);
    bg.addColorStop(1, "#0f172a");
    ctx.fillStyle = bg;
    ctx.fillRect(ax - r, ay - r, r * 2, r * 2);

    if (this._avatarImg) {
      ctx.drawImage(this._avatarImg, ax - r, ay - r, r * 2, r * 2);
    } else {
      // Stylized vector studio presenter with animated lip-sync & blink
      ctx.fillStyle = av.outfit;
      ctx.beginPath();
      ctx.ellipse(ax + sway * 0.4, ay + r * 0.85, r * 0.72, r * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();

      // Head
      ctx.fillStyle = av.skin;
      ctx.beginPath();
      ctx.ellipse(ax + sway, ay - r * 0.05, r * 0.36, r * 0.43, 0, 0, Math.PI * 2);
      ctx.fill();

      // Hair cap
      ctx.fillStyle = av.hair;
      ctx.beginPath();
      ctx.arc(ax + sway, ay - r * 0.14, r * 0.37, Math.PI, Math.PI * 2);
      ctx.fill();

      // Eyes
      ctx.fillStyle = "#111827";
      const eyeY = ay - r * 0.1;
      const eyeH = blink ? 1.2 : r * 0.055;
      ctx.beginPath();
      ctx.ellipse(ax + sway - r * 0.13, eyeY, r * 0.045, eyeH, 0, 0, Math.PI * 2);
      ctx.ellipse(ax + sway + r * 0.13, eyeY, r * 0.045, eyeH, 0, 0, Math.PI * 2);
      ctx.fill();

      // Lip-synced mouth
      ctx.fillStyle = "#7f1d1d";
      ctx.beginPath();
      ctx.ellipse(ax + sway, ay + r * 0.14, r * 0.1, Math.max(1.5, mouthOpen * (r / 65)), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Nameplate pill under avatar
    ctx.save();
    ctx.font = "700 11px Inter, sans-serif";
    const tag = `${av.name}${speaking ? " ●" : ""}`;
    const tw = ctx.measureText(tag).width + 16;
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    this._roundRect(ctx, ax - tw / 2, ay + r + 7, tw, 20, 999);
    ctx.fill();
    ctx.fillStyle = "#F8FAFC";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tag, ax, ay + r + 17);
    ctx.restore();
  }

  _drawCaptions(ctx, W, H, scene, localT, theme, accent, isVertical) {
    const words = (scene.spoken || "").trim().split(/\s+/).filter(Boolean);
    if (!words.length) return;
    const chunkSize = isVertical ? 5 : 6;
    const wordIdx = Math.min(words.length - 1, Math.floor(localT * words.length));
    const chunkStart = Math.floor(wordIdx / chunkSize) * chunkSize;
    const chunk = words.slice(chunkStart, chunkStart + chunkSize);
    const activeInChunk = wordIdx - chunkStart;

    const fontSize = Math.round(isVertical ? 28 : 26);
    ctx.save();
    ctx.font = `700 ${fontSize}px Inter, sans-serif`;
    const spaceW = ctx.measureText(" ").width;
    const widths = chunk.map((w) => ctx.measureText(w).width);
    const totalW = widths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, chunk.length - 1);
    const boxPadX = 20;
    const boxPadY = 12;
    const boxW = Math.min(W - 40, totalW + boxPadX * 2);
    const boxH = fontSize + boxPadY * 2;
    const y = H * (isVertical ? 0.84 : 0.875) - boxH / 2;
    const x = (W - boxW) / 2;

    ctx.fillStyle = theme.captionBg || "rgba(11,11,13,0.88)";
    this._roundRect(ctx, x, y, boxW, boxH, 12);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 1;
    ctx.stroke();

    let curX = (W - totalW) / 2;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    chunk.forEach((word, i) => {
      ctx.fillStyle = i === activeInChunk ? accent : "#FFFFFF";
      ctx.fillText(word, curX, y + boxH / 2 + 1);
      curX += widths[i] + spaceW;
    });
    ctx.restore();
  }

  _roundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  captureFrameDataURL(t, mime = "image/jpeg", quality = 0.78) {
    const saved = this.currentTime;
    this.renderFrame(t);
    const url = this.canvas.toDataURL(mime, quality);
    this.renderFrame(saved);
    return url;
  }

  // Real upper-80% canvas pixel-diff analysis matching qa.py motion_liveliness!
  measureMotionLiveliness() {
    const off = document.createElement("canvas");
    off.width = 80;
    off.height = 45;
    const octx = off.getContext("2d", { willReadFrequently: true });
    const upperRows = 36; // upper 80%, excluding caption band
    const sampleCount = Math.min(24, Math.max(8, Math.floor(this.duration / 2)));
    const diffs = [];
    let prev = null;
    const savedT = this.currentTime;

    for (let i = 0; i < sampleCount; i++) {
      const t = (i / Math.max(1, sampleCount - 1)) * Math.max(0.5, this.duration - 0.1);
      this.renderFrame(t);
      octx.drawImage(this.canvas, 0, 0, 80, 45);
      const data = octx.getImageData(0, 0, 80, upperRows).data;
      const gray = new Float32Array(80 * upperRows);
      for (let p = 0; p < gray.length; p++) {
        gray[p] = 0.299 * data[p * 4] + 0.587 * data[p * 4 + 1] + 0.114 * data[p * 4 + 2];
      }
      if (prev) {
        let sum = 0;
        for (let p = 0; p < gray.length; p++) sum += Math.abs(gray[p] - prev[p]);
        diffs.push(sum / gray.length);
      }
      prev = gray;
    }
    this.renderFrame(savedT);

    const active = diffs.filter((d) => d >= 0.25).length;
    const activeRatio = diffs.length ? active / diffs.length : 1;
    const meanDiff = diffs.length ? diffs.reduce((a, b) => a + b, 0) / diffs.length : 12;
    let maxRun = 0;
    let cur = 0;
    diffs.forEach((d) => {
      if (d < 0.25) { cur++; if (cur > maxRun) maxRun = cur; }
      else cur = 0;
    });
    const stepSec = this.duration / Math.max(1, sampleCount - 1);
    const maxFrozenSec = maxRun * stepSec;
    return {
      activeRatio,
      meanDiff,
      maxFrozenSec,
      passed: activeRatio >= 0.65 && maxFrozenSec < 4.0,
    };
  }

  async exportWebM(maxSeconds = 12, onProgress = null) {
    if (!this.canvas.captureStream || typeof MediaRecorder === "undefined") {
      throw new Error("MediaRecorder is not supported in this browser.");
    }
    const wasPlaying = this.playing;
    this.pause();
    const stream = this.canvas.captureStream(30);
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_500_000 });
    const chunks = [];
    recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };

    const recDur = Math.min(this.duration, maxSeconds);
    return new Promise((resolve, reject) => {
      recorder.onerror = reject;
      recorder.onstop = () => {
        if (wasPlaying) this.play();
        resolve(new Blob(chunks, { type: mimeType }));
      };
      recorder.start();
      const startWall = performance.now();
      const step = (now) => {
        const elapsed = (now - startWall) / 1000;
        if (elapsed >= recDur) {
          recorder.stop();
          return;
        }
        const simT = (elapsed / recDur) * this.duration;
        this.renderFrame(simT);
        if (onProgress) onProgress(elapsed / recDur);
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }
}
