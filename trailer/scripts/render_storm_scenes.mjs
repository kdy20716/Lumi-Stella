import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const BYEOL_PNG = path.join(ROOT, 'client/public/assets/lumi/illust/byeolmuri.png');

const OUT_BASE = process.env.TRAILER_WORK_DIR
  ? path.resolve(process.env.TRAILER_WORK_DIR)
  : path.resolve('C:/Users/VR26/.gemini/antigravity/brain/ee8757e4-7ab9-461c-ae3d-c9ff05695c17/scratch/trailer_v3_edit');
const FRAMES_DIR = path.join(OUT_BASE, 'frames_storm');
const CLIPS_DIR = path.join(OUT_BASE, 'clips');
fs.mkdirSync(FRAMES_DIR, { recursive: true });
fs.mkdirSync(CLIPS_DIR, { recursive: true });

const IS_4K = process.env.TRAILER_4K === '1';
const OUT_W = IS_4K ? 3840 : 1920;
const OUT_H = IS_4K ? 2160 : 1080;
const SCALE = IS_4K ? 2 : 1;
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 4211;

const RENDER_HTML = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  html, body { margin: 0; padding: 0; background: #000; overflow: hidden; }
  canvas { display: block; width: ${OUT_W}px; height: ${OUT_H}px; }
</style>
</head>
<body>
<canvas id="c" width="${OUT_W}" height="${OUT_H}"></canvas>
<script>
const W = 1920, H = 1080;
const CW = 480, CH = 270; // 1/4 res offscreen storm clouds for 16x speed
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d', { alpha: false });

const cloudC = document.createElement('canvas');
cloudC.width = CW; cloudC.height = CH;
const cloudCtx = cloudC.getContext('2d');

const frontMistC = document.createElement('canvas');
frontMistC.width = CW; frontMistC.height = CH;
const frontMistCtx = frontMistC.getContext('2d');

// Deterministic PRNG
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Pre-generate cloud puffs
const rngC = makeRng(424242);
const CLOUDS = [];
for (let i = 0; i < 64; i++) {
  CLOUDS.push({
    x: rngC() * CW * 1.6 - CW * 0.3,
    y: rngC() * CH * 1.25 - CH * 0.12,
    rx: 55 + rngC() * 115,
    ry: 24 + rngC() * 52,
    vx: (rngC() * 0.6 + 0.35) * (rngC() > 0.35 ? 1 : -0.6) * 26,
    vy: (rngC() - 0.5) * 4,
    phase: rngC() * Math.PI * 2,
    layer: i < 24 ? 0 : (i < 48 ? 1 : 2),
    bright: 0.55 + rngC() * 0.45,
  });
}

// Pre-generate rain drops
const rngR = makeRng(987654);
const RAINS = [];
for (let i = 0; i < 260; i++) {
  RAINS.push({
    x: rngR() * (W + 400) - 200,
    y: rngR() * (H + 200) - 100,
    len: 26 + rngR() * 44,
    spd: 1150 + rngR() * 650,
    a: 0.14 + rngR() * 0.28,
    w: 1.0 + rngR() * 1.1,
  });
}

// Pre-generate jagged mountain ridge
const MTNS = [];
{
  const rngM = makeRng(13579);
  const pts = [
    [-40, 1080], [-40, 975],
    [130, 932], [290, 965], [440, 898], [610, 945],
    [760, 908], [940, 958], [1120, 912], [1290, 942],
    [1470, 892], [1640, 948], [1810, 908], [1960, 956],
    [1960, 1080]
  ];
  for (const p of pts) MTNS.push([p[0] + (rngM() - 0.5) * 14, p[1] + (rngM() - 0.5) * 10]);
}

// Build jagged lightning polyline recursively
function buildBolt(x1, y1, x2, y2, disp, depth, rng) {
  if (depth === 0) return [[x1, y1], [x2, y2]];
  const mx = (x1 + x2) * 0.5 + (rng() - 0.5) * disp;
  const my = (y1 + y2) * 0.5 + (rng() - 0.5) * disp * 0.35;
  const left = buildBolt(x1, y1, mx, my, disp * 0.56, depth - 1, rng);
  const right = buildBolt(mx, my, x2, y2, disp * 0.56, depth - 1, rng);
  return left.slice(0, -1).concat(right);
}

function drawBoltSet(ctx, bolts, intensity) {
  if (intensity <= 0.01) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighter';
  const passes = [
    { w: 28, color: \`rgba(85, 165, 255, \${(0.16 * intensity).toFixed(3)})\` },
    { w: 13, color: \`rgba(145, 210, 255, \${(0.36 * intensity).toFixed(3)})\` },
    { w: 5.5, color: \`rgba(215, 240, 255, \${(0.75 * intensity).toFixed(3)})\` },
    { w: 2.2, color: \`rgba(255, 255, 255, \${Math.min(1, 0.98 * intensity).toFixed(3)})\` },
  ];
  for (const pass of passes) {
    ctx.strokeStyle = pass.color;
    for (const b of bolts) {
      ctx.lineWidth = pass.w * b.scale;
      ctx.beginPath();
      for (let i = 0; i < b.pts.length; i++) {
        if (i === 0) ctx.moveTo(b.pts[i][0], b.pts[i][1]);
        else ctx.lineTo(b.pts[i][0], b.pts[i][1]);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

function makeLightningGroup(seed, mainSpecs) {
  const rng = makeRng(seed);
  const bolts = [];
  for (const sp of mainSpecs) {
    const pts = buildBolt(sp.x1, sp.y1, sp.x2, sp.y2, sp.disp || 170, 5, rng);
    bolts.push({ pts, scale: sp.scale || 1.0 });
    // Fork branches
    const branches = sp.branches || 4;
    for (let k = 0; k < branches; k++) {
      const idx = Math.floor((0.18 + rng() * 0.62) * (pts.length - 1));
      const p0 = pts[idx];
      const ang = (rng() > 0.5 ? 1 : -1) * (0.45 + rng() * 0.75);
      const len = 130 + rng() * 230;
      const bx2 = p0[0] + Math.sin(ang) * len;
      const by2 = p0[1] + Math.cos(ang * 0.45) * len * 0.85;
      const bpts = buildBolt(p0[0], p0[1], bx2, by2, 75, 4, rng);
      bolts.push({ pts: bpts, scale: (sp.scale || 1.0) * 0.52 });
    }
  }
  return bolts;
}

// Prepare offscreen Byeolmuri variants ONCE at startup (zero per-frame filter overhead!)
function buildByeolLayers(img) {
  const S = 768;
  const pad = 64;
  const drawSz = S - pad * 2;

  // 1) Pure dark silhouette + crisp icy-blue electric rim (for Cold Open & dark moments)
  const sil = document.createElement('canvas');
  sil.width = S; sil.height = S;
  const sctx = sil.getContext('2d');
  // Rim glow (shifted multi-offset draw in pale cyan-white, no shadowBlur!)
  const rimTmp = document.createElement('canvas');
  rimTmp.width = S; rimTmp.height = S;
  const rctx = rimTmp.getContext('2d');
  rctx.drawImage(img, pad, pad, drawSz, drawSz);
  rctx.globalCompositeOperation = 'source-in';
  rctx.fillStyle = '#c8e4ff';
  rctx.fillRect(0, 0, S, S);
  sctx.save();
  sctx.filter = 'blur(5px)';
  sctx.globalAlpha = 0.88;
  for (const [ox, oy] of [[-4,0],[4,0],[0,-4],[0,4],[-3,-3],[3,3],[-3,3],[3,-3]]) {
    sctx.drawImage(rimTmp, ox, oy);
  }
  sctx.restore();
  // Pure dark body silhouette on top
  const darkBody = document.createElement('canvas');
  darkBody.width = S; darkBody.height = S;
  const dctx = darkBody.getContext('2d');
  dctx.drawImage(img, pad, pad, drawSz, drawSz);
  dctx.globalCompositeOperation = 'source-in';
  dctx.fillStyle = '#070b15';
  dctx.fillRect(0, 0, S, S);
  sctx.drawImage(darkBody, 0, 0);

  // 2) Dark silhouette WITHOUT bright rim (for dark storm sky between flashes)
  const silSoft = document.createElement('canvas');
  silSoft.width = S; silSoft.height = S;
  const ssctx = silSoft.getContext('2d');
  ssctx.filter = 'blur(2.5px)';
  ssctx.drawImage(darkBody, 0, 0);

  // 3) HAZY / BLURRY DETAILED BYEOLMURI (for Mid-Climax 1-second lightning reveal!)
  // "실루엣보다 더 보이게 마치 흐릿하게 보이게"
  // Combines: ethereal outer rim bloom + soft-blurred detailed illustration + atmospheric storm-mist veil
  const hazy = document.createElement('canvas');
  hazy.width = S; hazy.height = S;
  const hctx = hazy.getContext('2d');

  // Ethereal cyan-blue back aura glow
  hctx.save();
  hctx.filter = 'blur(16px)';
  hctx.globalAlpha = 0.72;
  hctx.drawImage(rimTmp, 0, 0);
  hctx.restore();

  // Base softly-blurred illustration (clearly shows starry dragon colors, wings, gold constellations, horns — yet dreamy & hazy!)
  const blurLayer = document.createElement('canvas');
  blurLayer.width = S; blurLayer.height = S;
  const blctx = blurLayer.getContext('2d');
  blctx.filter = 'blur(5.2px) brightness(0.84) contrast(1.08) saturate(0.86)';
  blctx.drawImage(img, pad, pad, drawSz, drawSz);

  // Add subtle semi-sharp core layer (blur 2.6px at 38%) so features/constellations read as ghostly/hazy rather than unrecognizable mush
  const softDetail = document.createElement('canvas');
  softDetail.width = S; softDetail.height = S;
  const sdctx = softDetail.getContext('2d');
  sdctx.filter = 'blur(2.6px) brightness(0.82) contrast(1.06) saturate(0.82)';
  sdctx.drawImage(img, pad, pad, drawSz, drawSz);

  // Combine into hazy canvas with cool storm-blue atmospheric fog wash clipped to dragon alpha
  const combined = document.createElement('canvas');
  combined.width = S; combined.height = S;
  const cctx = combined.getContext('2d');
  cctx.globalAlpha = 0.76;
  cctx.drawImage(blurLayer, 0, 0);
  cctx.globalAlpha = 0.36;
  cctx.drawImage(softDetail, 0, 0);
  // Cool storm-mist veil over the dragon so it blends naturally into thunderclouds
  cctx.globalCompositeOperation = 'source-atop';
  const fogGrad = cctx.createLinearGradient(0, pad, 0, S - pad);
  fogGrad.addColorStop(0.0, 'rgba(130, 175, 225, 0.22)');
  fogGrad.addColorStop(0.55, 'rgba(35, 58, 98, 0.30)');
  fogGrad.addColorStop(1.0, 'rgba(15, 24, 48, 0.52)');
  cctx.fillStyle = fogGrad;
  cctx.fillRect(0, 0, S, S);

  hctx.drawImage(combined, 0, 0);

  // Soft outer rim light
  hctx.save();
  hctx.globalCompositeOperation = 'lighter';
  hctx.filter = 'blur(7px)';
  hctx.globalAlpha = 0.28;
  hctx.drawImage(rimTmp, 0, 0);
  hctx.restore();

  return { sil, silSoft, hazy, S, pad, drawSz };
}

function drawGlowFlare(ctx, x, y, r, colorInner, colorOuter, alpha, crossLen = 0) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, colorInner);
  g.addColorStop(0.32, colorOuter);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  if (crossLen > 0) {
    // Horizontal cinematic eye/star flare streak
    const hg = ctx.createLinearGradient(x - crossLen, y, x + crossLen, y);
    hg.addColorStop(0, 'rgba(255,220,120,0)');
    hg.addColorStop(0.5, colorInner);
    hg.addColorStop(1, 'rgba(255,220,120,0)');
    ctx.fillStyle = hg;
    ctx.fillRect(x - crossLen, y - r * 0.14, crossLen * 2, r * 0.28);
  }
  ctx.restore();
}

function renderStormClouds(targetCtx, t, flash, zoom, frontOnly = false) {
  const cw = CW, ch = CH;
  targetCtx.clearRect(0, 0, cw, ch);
  if (!frontOnly) {
    const sky = targetCtx.createLinearGradient(0, 0, 0, ch);
    const r0 = Math.round(7 + flash * 62);
    const g0 = Math.round(11 + flash * 86);
    const b0 = Math.round(22 + flash * 125);
    const r1 = Math.round(14 + flash * 88);
    const g1 = Math.round(21 + flash * 116);
    const b1 = Math.round(38 + flash * 148);
    sky.addColorStop(0, \`rgb(\${r0},\${g0},\${b0})\`);
    sky.addColorStop(0.55, \`rgb(\${r1},\${g1},\${b1})\`);
    sky.addColorStop(1, \`rgb(\${Math.round(r0*0.8)},\${Math.round(g0*0.85)},\${Math.round(b0*0.95)})\`);
    targetCtx.fillStyle = sky;
    targetCtx.fillRect(0, 0, cw, ch);

    // Central sky illumination glow during lightning
    if (flash > 0.02) {
      const cg = targetCtx.createRadialGradient(cw * 0.5, ch * 0.44, 10, cw * 0.5, ch * 0.44, cw * 0.52);
      cg.addColorStop(0, \`rgba(195, 228, 255, \${(flash * 0.72).toFixed(3)})\`);
      cg.addColorStop(0.45, \`rgba(95, 145, 210, \${(flash * 0.36).toFixed(3)})\`);
      cg.addColorStop(1, 'rgba(15, 25, 45, 0)');
      targetCtx.fillStyle = cg;
      targetCtx.fillRect(0, 0, cw, ch);
    }
  }

  targetCtx.save();
  targetCtx.translate(cw * 0.5, ch * 0.5);
  targetCtx.scale(zoom, zoom);
  targetCtx.translate(-cw * 0.5, -ch * 0.5);

  for (const cl of CLOUDS) {
    if (frontOnly && cl.layer !== 2) continue;
    if (!frontOnly && cl.layer === 2) continue;
    const span = cw * 1.6;
    let cx = ((cl.x + t * cl.vx) % span + span) % span - cw * 0.3;
    const cy = cl.y + Math.sin(t * 0.45 + cl.phase) * 5;
    const br = cl.bright;
    const rr = Math.round((frontOnly ? 18 : 20) * br + flash * (frontOnly ? 92 : 76) * br);
    const gg = Math.round((frontOnly ? 26 : 30) * br + flash * (frontOnly ? 118 : 98) * br);
    const bb = Math.round((frontOnly ? 46 : 52) * br + flash * (frontOnly ? 148 : 132) * br);
    const alpha = frontOnly
      ? (0.20 + flash * 0.14)
      : (cl.layer === 0 ? 0.42 : 0.34);

    targetCtx.save();
    targetCtx.translate(cx, cy);
    targetCtx.scale(1, cl.ry / cl.rx);
    const g = targetCtx.createRadialGradient(0, 0, cl.rx * 0.12, 0, 0, cl.rx);
    g.addColorStop(0, \`rgba(\${rr},\${gg},\${bb},\${alpha.toFixed(3)})\`);
    g.addColorStop(0.55, \`rgba(\${rr},\${gg},\${bb},\${(alpha * 0.48).toFixed(3)})\`);
    g.addColorStop(1, \`rgba(\${rr},\${gg},\${bb},0)\`);
    targetCtx.fillStyle = g;
    targetCtx.beginPath();
    targetCtx.arc(0, 0, cl.rx, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.restore();
  }
  targetCtx.restore();
}

function drawRain(ctx, t, intensity, flash) {
  ctx.save();
  const baseA = intensity * (0.65 + flash * 0.85);
  ctx.strokeStyle = \`rgba(195, 222, 255, \${Math.min(0.65, baseA).toFixed(3)})\`;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (const r of RAINS) {
    const yy = ((r.y + t * r.spd) % (H + 220)) - 110;
    const xx = ((r.x - t * r.spd * 0.16) % (W + 400) + (W + 400)) % (W + 400) - 200;
    ctx.moveTo(xx, yy);
    ctx.lineTo(xx - r.len * 0.16, yy + r.len);
  }
  ctx.stroke();
  ctx.restore();
}

function drawMountains(ctx) {
  ctx.save();
  ctx.fillStyle = '#05080f';
  ctx.beginPath();
  for (let i = 0; i < MTNS.length; i++) {
    if (i === 0) ctx.moveTo(MTNS[i][0], MTNS[i][1]);
    else ctx.lineTo(MTNS[i][0], MTNS[i][1]);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawVignette(ctx, strength = 0.62) {
  const g = ctx.createRadialGradient(W * 0.5, H * 0.5, H * 0.28, W * 0.5, H * 0.5, W * 0.68);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, \`rgba(2,4,10,\${strength})\`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

// Lightning bolt geometries
const COLD_BOLTS = makeLightningGroup(7711, [
  { x1: 690, y1: -20, x2: 520, y2: 1100, disp: 210, scale: 1.05, branches: 5 },
  { x1: 1080, y1: -20, x2: 890, y2: 1100, disp: 190, scale: 0.95, branches: 4 },
  { x1: 360, y1: 140, x2: 840, y2: 680, disp: 150, scale: 0.72, branches: 3 },
]);

const MID_BOLTS_1A = makeLightningGroup(3311, [
  { x1: 860, y1: -20, x2: 710, y2: 960, disp: 190, scale: 1.10, branches: 5 },
  { x1: 1140, y1: -20, x2: 1030, y2: 960, disp: 175, scale: 0.95, branches: 4 },
]);
const MID_BOLTS_1B = makeLightningGroup(3322, [
  { x1: 990, y1: -20, x2: 880, y2: 960, disp: 185, scale: 1.00, branches: 5 },
  { x1: 720, y1: -20, x2: 620, y2: 960, disp: 160, scale: 0.78, branches: 3 },
]);
const MID_BOLTS_2A = makeLightningGroup(5511, [
  { x1: 680, y1: -20, x2: 590, y2: 960, disp: 195, scale: 1.05, branches: 5 },
  { x1: 1020, y1: -20, x2: 940, y2: 960, disp: 190, scale: 1.12, branches: 5 },
  { x1: 1310, y1: -20, x2: 1200, y2: 960, disp: 185, scale: 0.92, branches: 4 },
]);
const MID_BOLTS_2B = makeLightningGroup(5522, [
  { x1: 840, y1: -20, x2: 780, y2: 960, disp: 175, scale: 1.02, branches: 4 },
  { x1: 1180, y1: -20, x2: 1120, y2: 960, disp: 185, scale: 0.96, branches: 4 },
]);

// Helper to compute eye & crown screen coordinates for a given dragon draw rect
function getByeolAnchors(dx, dy, dw, dh, layers) {
  const innerX = dx + (layers.pad / layers.S) * dw;
  const innerY = dy + (layers.pad / layers.S) * dh;
  const innerW = (layers.drawSz / layers.S) * dw;
  const innerH = (layers.drawSz / layers.S) * dh;
  return {
    eyeX: innerX + innerW * 0.458,
    eyeY: innerY + innerH * 0.348,
    crownX: innerX + innerW * 0.440,
    crownY: innerY + innerH * 0.212,
  };
}

// === SCENE 1: COLD OPEN (8.75s = 263 frames) ===
// 0.00-8.00s: brooding dark storm cloud zoom-in -> 8.00-8.20s (exact 0.20s = 6 frames): lightning + pure dark silhouette -> 8.20-8.75s: pitch black!
function renderColdOpenFrame(f, layers) {
  const t = f / 30;
  // After 8.20s (f >= 246): instant snap to total darkness shock
  if (f >= 246) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    return;
  }

  const isFlash = f >= 240 && f <= 245; // EXACT 6 frames = 0.200s!
  let flash = 0;
  let shakeX = 0, shakeY = 0;
  if (isFlash) {
    const fl = [1.0, 0.94, 0.88, 0.96, 0.78, 0.56][f - 240];
    flash = fl;
    const sh = [10, -8, 6, -5, 4, -2][f - 240];
    shakeX = sh;
    shakeY = sh * 0.6;
  } else if (t > 4.0) {
    // Very faint deep-cloud atmospheric pulse synced to accelerating dread (NO lightning crack, NO silhouette!)
    const beats = [4.80, 5.75, 6.55, 7.18, 7.62];
    for (const bt of beats) {
      const dt = t - bt;
      if (dt >= 0 && dt < 0.35) {
        flash = Math.max(flash, Math.exp(-dt * 11) * 0.055);
      }
    }
  }

  const zoom = 1.00 + (t / 8.0) * 0.18 + (isFlash ? 0.04 : 0);
  renderStormClouds(cloudCtx, t * 0.95, flash, zoom, false);

  ctx.save();
  ctx.translate(shakeX, shakeY);
  ctx.drawImage(cloudC, 0, 0, W, H);

  if (isFlash) {
    drawBoltSet(ctx, COLD_BOLTS, flash);

    // Pure dark silhouette of Byeolmuri (matches top-left of key_highlights_v3.png)
    const dw = 1040, dh = 1040;
    const dx = W * 0.5 - dw * 0.5 + 15;
    const dy = H * 0.5 - dh * 0.5 - 10;
    ctx.drawImage(layers.sil, dx, dy, dw, dh);

    // Piercing golden eye glow
    const anc = getByeolAnchors(dx, dy, dw, dh, layers);
    drawGlowFlare(ctx, anc.eyeX, anc.eyeY, 44, 'rgba(255,250,210,1)', 'rgba(255,195,70,0.85)', Math.min(1, flash * 1.15), 48);
  }

  // Subtle rain streaks
  drawRain(ctx, t, isFlash ? 0.34 : 0.14, flash);
  drawVignette(ctx, isFlash ? 0.42 : 0.72);
  ctx.restore();

  // Gentle fade-in from black (0.00 -> 0.75s)
  if (t < 0.75) {
    ctx.fillStyle = \`rgba(0,0,0,\${(1 - t / 0.75).toFixed(3)})\`;
    ctx.fillRect(0, 0, W, H);
  }
}

// === SCENE 2: MID-CLIMAX THUNDER & HAZY REVEAL (6.20s = 186 frames, SINGLE THUNDER!) ===
// 0.00-2.15s: 2s brooding storm buildup -> 2.15-3.15s (~1.0s): ONE lightning strike + HAZY/BLURRY detailed Byeolmuri!
// 3.15-6.20s: storm clouds roll back over Byeolmuri, leaving piercing golden eyes fading smoothly into star_maze.
function renderMidThunderFrame(f, layers) {
  const t = f / 30;

  let flash = 0;
  let boltSet1 = 0, boltSet2 = 0;
  let hazyVis = 0;
  let shake = 0;

  // --- SINGLE THUNDER STRIKE: t = 2.15s .. 3.85s (full 1.0s strong hazy reveal: 2.15s -> 3.15s!) ---
  if (t >= 2.15 && t < 4.25) {
    const dt = t - 2.15;
    // Initial crack (2.15s) + sustained sky glow across full 1.0s (2.15..3.15s) -> smooth decay
    const p1 = Math.exp(-dt * 4.5);
    const p2 = dt >= 0.34 ? Math.exp(-(dt - 0.34) * 5.2) * 0.88 : 0;
    const sustain = dt < 1.00
      ? 0.56 + 0.10 * Math.sin(dt * 18)
      : Math.max(0, 0.56 * Math.exp(-(dt - 1.00) * 3.4));
    flash = Math.max(flash, Math.min(1.0, Math.max(sustain, p1, p2)));

    if (dt < 0.38) boltSet1 = Math.max(boltSet1, Math.exp(-dt * 6.5));
    if (dt >= 0.32 && dt < 0.92) boltSet2 = Math.max(boltSet2, Math.exp(-(dt - 0.32) * 5.0) * 0.88);

    // Hazy detailed visibility: rises instantly at 2.15s, holds clearly (hazily!) for ~1.0s, then dissolves into dark storm mist
    const hEnv = dt < 0.08
      ? dt / 0.08
      : (dt < 1.02 ? 0.96 - 0.10 * ((dt - 0.08) / 0.94) : Math.exp(-(dt - 1.02) * 2.4) * 0.86);
    hazyVis = Math.max(hazyVis, hEnv);
    if (dt < 0.55) shake = Math.max(shake, Math.exp(-dt * 7) * 9);
  }

  const shakeX = shake > 0.1 ? Math.sin(f * 2.7) * shake : 0;
  const shakeY = shake > 0.1 ? Math.cos(f * 3.3) * shake * 0.65 : 0;

  // Slow cinematic push-in across 6.20s
  const camZoom = 1.00 + (t / 6.20) * 0.10;
  renderStormClouds(cloudCtx, t * 1.15, flash, camZoom, false);

  ctx.save();
  ctx.translate(shakeX, shakeY);
  ctx.drawImage(cloudC, 0, 0, W, H);

  // Back lightning bolts behind Byeolmuri
  if (boltSet1 > 0.02) drawBoltSet(ctx, MID_BOLTS_1A, boltSet1);
  if (boltSet2 > 0.02) drawBoltSet(ctx, MID_BOLTS_1B, boltSet2);

  // Byeolmuri floating menacingly above the dark mountain ridge
  const hoverY = Math.sin(t * 1.65) * 12;
  const dScale = 1.00 + (t / 6.20) * 0.08;
  const dw = 870 * dScale;
  const dh = 870 * dScale;
  const dx = W * 0.5 - dw * 0.5 + 12;
  const dy = H * 0.46 - dh * 0.5 + hoverY;
  const anc = getByeolAnchors(dx, dy, dw, dh, layers);

  // 1) Before first strike (0..2.15s): dragon is hidden deep in storm clouds; only barely visible shadow from 1.2s onward
  const darkPresence = t < 1.0
    ? 0.06
    : (t < 2.15 ? 0.06 + ((t - 1.0) / 1.15) * 0.28 : 0.42);

  // Soft dark silhouette base when not flashed
  if (hazyVis < 0.92) {
    ctx.save();
    ctx.globalAlpha = darkPresence * (1 - hazyVis * 0.65);
    ctx.drawImage(layers.silSoft, dx, dy, dw, dh);
    ctx.restore();
  }

  // 2) HAZY / BLURRY DETAILED BYEOLMURI during the ~1.0s lightning reveals!
  // ("실루엣보다 더 보이게 마치 흐릿하게 보이게")
  if (hazyVis > 0.01) {
    // Soft atmospheric bloom behind the hazy dragon
    drawGlowFlare(ctx, W * 0.5, dy + dh * 0.48, 420 * dScale, 'rgba(175, 220, 255, 0.34)', 'rgba(85, 145, 225, 0.16)', hazyVis);

    ctx.save();
    ctx.globalAlpha = Math.min(0.92, hazyVis * 0.92);
    ctx.drawImage(layers.hazy, dx, dy, dw, dh);
    ctx.restore();
  }

  // 3) Foreground drifting translucent storm-cloud wisps passing IN FRONT OF Byeolmuri
  // This makes Byeolmuri truly look veiled/hazy inside the thunderclouds!
  renderStormClouds(frontMistCtx, t * 1.45 + 11.3, flash, camZoom * 1.05, true);
  ctx.save();
  ctx.globalAlpha = 0.58 - hazyVis * 0.14;
  ctx.drawImage(frontMistC, 0, 0, W, H);
  ctx.restore();

  // 4) Piercing golden eye & celestial star crown glow (emerge subtly before strike, blaze during flash!)
  const eyeIntro = t < 1.25 ? 0 : Math.min(1, (t - 1.25) / 0.85);
  const eyeAlpha = t < 2.15
    ? eyeIntro * (0.42 + 0.12 * Math.sin(t * 5))
    : Math.min(1, 0.55 + hazyVis * 0.45 + 0.08 * Math.sin(t * 7));
  drawGlowFlare(ctx, anc.eyeX, anc.eyeY, 34 + hazyVis * 18, 'rgba(255,252,215,1)', 'rgba(255,196,72,0.88)', eyeAlpha, 36 + hazyVis * 28);
  drawGlowFlare(ctx, anc.crownX, anc.crownY, 26 + hazyVis * 24, 'rgba(255,248,195,0.95)', 'rgba(255,212,96,0.65)', eyeAlpha * (0.48 + hazyVis * 0.52), 20 + hazyVis * 22);

  // 5) Dark jagged mountains along the bottom
  drawMountains(ctx);

  // 6) Driving storm rain + atmospheric vignette
  drawRain(ctx, t, 0.32, flash);
  drawVignette(ctx, 0.58 - flash * 0.16);
  ctx.restore();
}

async function postFrame(clip, f) {
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.94));
  const r = await fetch(\`/save-frame?clip=\${clip}&f=\${f}\`, { method: 'POST', body: blob });
  if (!r.ok) throw new Error('save-frame failed: ' + r.status);
}

async function run() {
  try {
    const img = new Image();
    img.src = '/byeolmuri.png';
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
    const layers = buildByeolLayers(img);

    const only = new URLSearchParams(location.search).get('only') || '';
    const allJobs = [
      { clip: 's00a_coldopen', frames: 263, fn: renderColdOpenFrame },
      { clip: 's14_thunder_sil', frames: 186, fn: renderMidThunderFrame },
    ];
    const jobs = only ? allJobs.filter((j) => j.clip === only) : allJobs;

    for (const job of jobs) {
      await fetch(\`/reset-clip?clip=\${job.clip}\`, { method: 'POST' });
      for (let f = 0; f < job.frames; f++) {
        ctx.save();
        ctx.scale(${SCALE}, ${SCALE});
        job.fn(f, layers);
        ctx.restore();
        await postFrame(job.clip, f);
      }
      await fetch(\`/encode-clip?clip=\${job.clip}\`, { method: 'POST' });
    }
    await fetch('/done', { method: 'POST', body: 'ok' });
  } catch (e) {
    await fetch('/error', { method: 'POST', body: String(e && e.stack || e) });
  }
}
run();
</script>
</body>
</html>`;

let finishResolve;
const finished = new Promise((res) => { finishResolve = res; });

function encodeClip(clip) {
  const dir = path.join(FRAMES_DIR, clip);
  const outMp4 = path.join(CLIPS_DIR, `${clip}.mp4`);
  const files = fs.readdirSync(dir).filter((f) => /^f_\d+\.jpg$/.test(f)).sort();
  if (!files.length) throw new Error(`No frames for ${clip}`);
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-framerate', '30',
    '-start_number', '0',
    '-i', path.join(dir, 'f_%04d.jpg'),
    '-c:v', 'libx264',
    '-preset', 'fast',
    '-crf', '14',
    '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    outMp4,
  ], { stdio: 'inherit' });
  const mb = (fs.statSync(outMp4).size / 1024 / 1024).toFixed(2);
  console.log(`[ENCODED 30fps CFR] ${clip}.mp4 (${files.length} frames, ${(files.length / 30).toFixed(2)}s, ${mb} MB)`);
  fs.rmSync(dir, { recursive: true, force: true });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  if (req.method === 'GET' && url.pathname === '/render.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(RENDER_HTML);
    return;
  }
  if (req.method === 'GET' && url.pathname === '/byeolmuri.png') {
    res.writeHead(200, { 'Content-Type': 'image/png' });
    res.end(fs.readFileSync(BYEOL_PNG));
    return;
  }
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const buf = Buffer.concat(chunks);
    try {
      if (url.pathname === '/reset-clip') {
        const clip = path.basename(url.searchParams.get('clip'));
        const dir = path.join(FRAMES_DIR, clip);
        fs.rmSync(dir, { recursive: true, force: true });
        fs.mkdirSync(dir, { recursive: true });
        res.writeHead(200); res.end('ok');
      } else if (url.pathname === '/save-frame') {
        const clip = path.basename(url.searchParams.get('clip'));
        const idx = Number(url.searchParams.get('f'));
        const dir = path.join(FRAMES_DIR, clip);
        fs.writeFileSync(path.join(dir, `f_${String(idx).padStart(4, '0')}.jpg`), buf);
        res.writeHead(200); res.end('ok');
      } else if (url.pathname === '/encode-clip') {
        const clip = path.basename(url.searchParams.get('clip'));
        encodeClip(clip);
        res.writeHead(200); res.end('ok');
      } else if (url.pathname === '/done') {
        res.writeHead(200); res.end('ok');
        finishResolve({ ok: true });
      } else if (url.pathname === '/error') {
        console.error('[RENDER ERR]', buf.toString('utf8'));
        res.writeHead(200); res.end('ok');
        finishResolve({ ok: false, error: buf.toString('utf8') });
      } else {
        res.writeHead(404); res.end('not found');
      }
    } catch (e) {
      console.error('[SERVER ERR]', e);
      res.writeHead(500); res.end(String(e));
    }
  });
});

await new Promise((res) => server.listen(PORT, '127.0.0.1', res));
console.log(`Storm Scene Renderer listening on http://127.0.0.1:${PORT}`);

const profileDir = path.join(OUT_BASE, '_chrome_storm_' + Date.now());
fs.mkdirSync(profileDir, { recursive: true });

const ONLY_ARG = process.argv.find((a) => a.startsWith('only='));
const ONLY = ONLY_ARG ? ONLY_ARG.slice(5) : '';

const chrome = spawn(CHROME, [
  '--headless=new',
  '--window-size=1920,1080',
  '--force-device-scale-factor=1',
  '--disable-extensions',
  '--no-first-run',
  '--no-default-browser-check',
  `--user-data-dir=${profileDir}`,
  `http://127.0.0.1:${PORT}/render.html${ONLY ? `?only=${encodeURIComponent(ONLY)}` : ''}`,
], { stdio: ['ignore', 'pipe', 'pipe'] });

chrome.stderr.on('data', (d) => {
  for (const line of d.toString().split(/\r?\n/)) {
    if (line.includes('CONSOLE') || line.includes('ERROR') || line.includes('FATAL')) {
      console.error('[CHROME]', line);
    }
  }
});

const timeout = setTimeout(() => finishResolve({ ok: false, error: 'Timed out after 180s' }), 180_000);
const result = await finished;
clearTimeout(timeout);

try { spawn('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
server.close();
try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}

if (!result.ok) {
  console.error('RENDER FAILED:', result.error);
  process.exit(1);
}
console.log('BOTH STORM CLIPS RENDERED & ENCODED CLEANLY!');
process.exit(0);
