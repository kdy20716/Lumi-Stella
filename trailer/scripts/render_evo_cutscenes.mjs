import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const HD_DIR = path.join(ROOT, 'client/public/assets/lumi/hd');

const OUT_BASE = process.env.TRAILER_WORK_DIR
  ? path.resolve(process.env.TRAILER_WORK_DIR)
  : path.resolve('C:/Users/VR26/.gemini/antigravity/brain/ee8757e4-7ab9-461c-ae3d-c9ff05695c17/scratch/trailer_v3_edit');
const FRAMES_DIR = path.join(OUT_BASE, 'frames_evo');
const CLIPS_DIR = path.join(OUT_BASE, 'clips');
const QA_DIR = path.join(OUT_BASE, 'qa');
fs.mkdirSync(FRAMES_DIR, { recursive: true });
fs.mkdirSync(CLIPS_DIR, { recursive: true });
fs.mkdirSync(QA_DIR, { recursive: true });

const IS_4K = process.env.TRAILER_4K === '1';
const OUT_W = IS_4K ? 3840 : 1920;
const OUT_H = IS_4K ? 2160 : 1080;
const SCALE = IS_4K ? 2 : 1;
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 4218;

const HTML = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>html,body{margin:0;padding:0;background:#000;overflow:hidden}canvas{display:block;width:${OUT_W}px;height:${OUT_H}px}</style>
</head>
<body>
<canvas id="c" width="${OUT_W}" height="${OUT_H}"></canvas>
<script>
const W = 1920, H = 1080, CX = W / 2, CY = H / 2 + 16;
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d', { alpha: false });

function makeRng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// Extract front-facing 128x128 frame (frame 0 & frame 1) + pure white silhouette version
function prepMon(img) {
  const mk = (fi, whiteOnly) => {
    const cv = document.createElement('canvas');
    cv.width = 128; cv.height = 128;
    const x = cv.getContext('2d');
    x.drawImage(img, fi * 128, 0, 128, 128, 0, 0, 128, 128);
    if (whiteOnly) {
      x.globalCompositeOperation = 'source-in';
      x.fillStyle = '#ffffff';
      x.fillRect(0, 0, 128, 128);
    }
    return cv;
  };
  return { f0: mk(0, false), f1: mk(1, false), w0: mk(0, true), w1: mk(1, true) };
}

function drawFourStar(ctx, x, y, r, color, alpha) {
  if (alpha <= 0.01 || r <= 0.5) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawGlow(ctx, x, y, r, inner, outer, alpha) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, inner);
  g.addColorStop(0.42, outer);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Pre-generate cosmic starfield & orbiting energy particles
const rng = makeRng(884422);
const BG_STARS = Array.from({ length: 140 }, () => ({
  x: rng() * W, y: rng() * H, r: 1 + rng() * 2.4, ph: rng() * Math.PI * 2, spd: 2 + rng() * 4,
}));
const ORBS = Array.from({ length: 48 }, (_, i) => ({
  ang: (i / 48) * Math.PI * 2 + rng() * 0.25,
  dist: 240 + rng() * 580,
  spd: 1.5 + rng() * 2.4,
  sz: 10 + rng() * 22,
  colIdx: i % 3,
  ph: rng() * Math.PI * 2,
}));
const BURST_STARS = Array.from({ length: 44 }, (_, i) => ({
  ang: (i / 44) * Math.PI * 2 + (rng() - 0.5) * 0.14,
  spd: 420 + rng() * 980,
  sz: 12 + rng() * 26,
  colIdx: i % 3,
}));

function renderEvoFrame(f, totalFrames, fromMon, toMon, cfg) {
  const t = f / 30;
  const dur = totalFrames / 30;
  const tMorphStart = 0.40;
  const tFlash = cfg.flashT;        // Peak supernova flash moment
  const tReveal = cfg.flashT + 0.22; // New evolved form revealed!

  // 1) Deep cosmic Pokémon-style evolution backdrop
  const bg = ctx.createRadialGradient(CX, CY, 40, CX, CY, W * 0.72);
  bg.addColorStop(0, cfg.bgCenter);
  bg.addColorStop(0.5, cfg.bgMid);
  bg.addColorStop(1, '#03050e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Twinkling deep-space stars
  for (const st of BG_STARS) {
    const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * st.spd + st.ph));
    ctx.fillStyle = \`rgba(215, 238, 255, \${(tw * 0.65).toFixed(3)})\`;
    ctx.fillRect(st.x, st.y, st.r, st.r);
  }

  // 2) Rotating light-ray sunburst behind center
  const rayAlpha = t < tMorphStart
    ? 0.15 + (t / tMorphStart) * 0.25
    : (t < tFlash ? 0.40 + ((t - tMorphStart) / (tFlash - tMorphStart)) * 0.52 : Math.max(0.28, 0.90 - (t - tFlash) * 0.75));
  ctx.save();
  ctx.translate(CX, CY);
  ctx.rotate(t * (t < tFlash ? 0.55 : 0.22));
  ctx.globalCompositeOperation = 'lighter';
  const rayCount = cfg.final ? 18 : 14;
  for (let i = 0; i < rayCount; i++) {
    const a = (i / rayCount) * Math.PI * 2;
    const spread = 0.085 + 0.025 * Math.sin(t * 5 + i);
    const rg = ctx.createLinearGradient(0, 0, Math.cos(a) * 980, Math.sin(a) * 980);
    rg.addColorStop(0, cfg.rayInner);
    rg.addColorStop(0.55, cfg.rayOuter);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = rayAlpha * (i % 2 === 0 ? 0.55 : 0.32);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a - spread) * 980, Math.sin(a - spread) * 980);
    ctx.lineTo(Math.cos(a + spread) * 980, Math.sin(a + spread) * 980);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 3) Swirling double-helix starlight energy ribbons converging inward before flash
  if (t < tFlash + 0.15) {
    const u = Math.min(1, t / tFlash);
    const pull = 1 - Math.pow(u, 1.55) * 0.88;
    for (const o of ORBS) {
      const ang = o.ang + t * o.spd * (1 + u * 2.2);
      const rad = o.dist * pull;
      const ox = CX + Math.cos(ang) * rad;
      const oy = CY + Math.sin(ang) * rad * 0.58;
      const col = cfg.orbCols[o.colIdx];
      drawFourStar(ctx, ox, oy, o.sz * (0.6 + 0.6 * (1 - u * 0.3)), col, 0.85 * Math.min(1, t / 0.25));
    }
    // Glowing floor vortex ellipse
    ctx.save();
    ctx.translate(CX, CY + 165);
    ctx.scale(1, 0.26);
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 2; k++) {
      const rRing = (210 + k * 95) * (0.7 + 0.3 * pull);
      ctx.strokeStyle = k === 0 ? cfg.orbCols[0] : cfg.orbCols[1];
      ctx.globalAlpha = 0.55 * Math.min(1, t / 0.3);
      ctx.lineWidth = 6 - k * 2;
      ctx.beginPath();
      ctx.arc(0, 0, rRing, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4) Central Aura Glow
  const auraR = t < tFlash
    ? 240 + (t / tFlash) * 260
    : 520 - Math.min(1, (t - tFlash) / 0.7) * 140;
  drawGlow(ctx, CX, CY, auraR, cfg.auraInner, cfg.auraOuter, t < tFlash ? 0.55 + (t / tFlash) * 0.45 : 0.75);

  // 5) Creature Sprite / Glowing White Silhouette Evolution Morph!
  const spriteFrame = Math.floor(t * 6) % 2;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (t < tMorphStart) {
    // Stage A stands ready, starting to glow white
    const u = t / tMorphStart;
    const sc = cfg.fromSize * (1 + Math.sin(t * 8) * 0.02);
    const img = spriteFrame === 0 ? fromMon.f0 : fromMon.f1;
    const wImg = spriteFrame === 0 ? fromMon.w0 : fromMon.w1;
    ctx.drawImage(img, CX - sc / 2, CY - sc / 2, sc, sc);
    ctx.globalAlpha = Math.pow(u, 2) * 0.85;
    ctx.drawImage(wImg, CX - sc / 2, CY - sc / 2, sc, sc);
  } else if (t < tFlash) {
    // Classic Pokémon glowing white silhouette rapid alternating morph!
    const u = (t - tMorphStart) / (tFlash - tMorphStart);
    // Frequency accelerates smoothly from 3 Hz up to 14 Hz!
    const phase = 3.0 * u + 5.5 * u * u;
    const showNew = Math.sin(phase * Math.PI * 2) > 0 || u > 0.88;
    const baseSz = showNew ? cfg.toSize : cfg.fromSize;
    const pulse = 1 + Math.sin(u * Math.PI * 10) * 0.07 + u * 0.08;
    const sc = baseSz * pulse;
    const wImg = showNew ? (spriteFrame === 0 ? toMon.w0 : toMon.w1) : (spriteFrame === 0 ? fromMon.w0 : fromMon.w1);

    // Outer radiant halo around silhouette
    drawGlow(ctx, CX, CY, sc * 0.78, 'rgba(255,255,255,0.95)', cfg.auraOuter, 0.75);
    ctx.drawImage(wImg, CX - sc / 2, CY - sc / 2, sc, sc);
  } else {
    // Post-flash: TRIUMPHANT REVEAL OF NEW EVOLVED FORM!
    const dt = t - tFlash;
    const hop = dt < 0.45 ? Math.sin((dt / 0.45) * Math.PI) * 34 : Math.abs(Math.sin((dt - 0.45) * 6)) * 12;
    const pop = dt < 0.25 ? 0.82 + 0.24 * Math.sin((dt / 0.25) * Math.PI * 0.65) : 1.0 + Math.sin(dt * 5) * 0.02;
    const sc = cfg.toSize * pop;
    const img = spriteFrame === 0 ? toMon.f0 : toMon.f1;
    const wImg = spriteFrame === 0 ? toMon.w0 : toMon.w1;

    // Expanding starlight shockwave rings + starburst 4-point stars
    if (dt < 1.1) {
      const bu = dt / 1.1;
      for (let rk = 0; rk < 2; rk++) {
        const rr = 90 + Math.pow(bu, 0.72) * (680 + rk * 220);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = cfg.orbCols[rk];
        ctx.globalAlpha = Math.max(0, (1 - bu) * (1 - bu) * 0.85);
        ctx.lineWidth = (14 - rk * 5) * (1 - bu * 0.6);
        ctx.beginPath();
        ctx.arc(CX, CY, rr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      for (const bs of BURST_STARS) {
        const bx = CX + Math.cos(bs.ang) * bs.spd * Math.pow(bu, 0.75);
        const by = CY + Math.sin(bs.ang) * bs.spd * Math.pow(bu, 0.75);
        drawFourStar(ctx, bx, by, bs.sz * (1 - bu * 0.55), cfg.orbCols[bs.colIdx], Math.max(0, 1 - bu));
      }
    }

    // Evolved creature!
    ctx.drawImage(img, CX - sc / 2, CY - sc / 2 - hop, sc, sc);
    // Residual white flash fading off the new form cleanly
    if (dt < 0.36) {
      ctx.globalAlpha = Math.max(0, 1 - dt / 0.36);
      ctx.drawImage(wImg, CX - sc / 2, CY - sc / 2 - hop, sc, sc);
    }
  }
  ctx.restore();

  // 6) Full-screen supernova white flash peak right at t = tFlash!
  if (t >= tFlash - 0.14 && t < tReveal + 0.18) {
    const fl = t < tFlash
      ? Math.pow((t - (tFlash - 0.14)) / 0.14, 2)
      : Math.max(0, 1 - (t - tFlash) / 0.36);
    ctx.fillStyle = \`rgba(255, 252, 238, \${Math.min(1, fl * 0.96).toFixed(3)})\`;
    ctx.fillRect(0, 0, W, H);
  }

  // Subtle dark cinematic vignette
  const vig = ctx.createRadialGradient(CX, CY, H * 0.34, CX, CY, W * 0.66);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(2,4,12,0.55)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
}

async function loadImg(src) {
  const i = new Image();
  i.src = src;
  await new Promise((res, rej) => { i.onload = res; i.onerror = rej; });
  return i;
}

async function run() {
  try {
    const [m1, m2, m3] = await Promise.all([
      loadImg('/hd/saerok.png').then(prepMon),
      loadImg('/hd/saerok2.png').then(prepMon),
      loadImg('/hd/saerok3.png').then(prepMon),
    ]);

    const jobs = [
      {
        clip: 'evo1_saerok_to_saerok2',
        frames: 78, // 2.60s @ 30fps
        from: m1, to: m2,
        cfg: {
          flashT: 1.50, fromSize: 390, toSize: 470, final: false,
          bgCenter: '#132d3b', bgMid: '#091529',
          rayInner: 'rgba(130, 255, 195, 0.75)', rayOuter: 'rgba(65, 200, 255, 0.25)',
          auraInner: 'rgba(220, 255, 230, 0.95)', auraOuter: 'rgba(72, 232, 148, 0.55)',
          orbCols: ['#8effb2', '#82ecff', '#ffe985'],
        },
      },
      {
        clip: 'evo2_saerok2_to_saerok3',
        frames: 86, // 2.87s @ 30fps
        from: m2, to: m3,
        cfg: {
          flashT: 1.62, fromSize: 450, toSize: 550, final: true,
          bgCenter: '#1b2c38', bgMid: '#0c1228',
          rayInner: 'rgba(255, 232, 128, 0.85)', rayOuter: 'rgba(85, 240, 155, 0.30)',
          auraInner: 'rgba(255, 250, 205, 0.98)', auraOuter: 'rgba(255, 208, 72, 0.62)',
          orbCols: ['#ffe478', '#78f59a', '#8cf0ff'],
        },
      },
    ];

    for (const j of jobs) {
      await fetch(\`/reset-clip?clip=\${j.clip}\`, { method: 'POST' });
      for (let f = 0; f < j.frames; f++) {
        ctx.save();
        ctx.scale(${SCALE}, ${SCALE});
        renderEvoFrame(f, j.frames, j.from, j.to, j.cfg);
        ctx.restore();
        const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.94));
        const r = await fetch(\`/save-frame?clip=\${j.clip}&f=\${f}\`, { method: 'POST', body: blob });
        if (!r.ok) throw new Error('save-frame failed');
      }
      await fetch(\`/encode-clip?clip=\${j.clip}\`, { method: 'POST' });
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

let doneRes;
const finished = new Promise((r) => { doneRes = r; });

function encodeClip(clip) {
  const dir = path.join(FRAMES_DIR, clip);
  const outMp4 = path.join(CLIPS_DIR, `${clip}.mp4`);
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-framerate', '30',
    '-start_number', '0',
    '-i', path.join(dir, 'f_%04d.jpg'),
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
    outMp4,
  ], { stdio: 'inherit' });
  // Save 4-panel QA preview sheet
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-i', outMp4,
    '-vf', 'fps=1.5,scale=480:270,tile=4x1',
    '-frames:v', '1', '-update', '1',
    path.join(QA_DIR, `qa_${clip}.png`),
  ], { stdio: 'inherit' });
  const mb = (fs.statSync(outMp4).size / 1024 / 1024).toFixed(2);
  console.log(`[ENCODED 30fps CFR] ${clip}.mp4 (${mb} MB)`);
  fs.rmSync(dir, { recursive: true, force: true });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  if (req.method === 'GET' && url.pathname === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(HTML); return; }
  if (req.method === 'GET' && url.pathname.startsWith('/hd/')) {
    const f = path.basename(url.pathname);
    res.writeHead(200, { 'Content-Type': 'image/png' });
    res.end(fs.readFileSync(path.join(HD_DIR, f)));
    return;
  }
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const buf = Buffer.concat(chunks);
    try {
      if (url.pathname === '/reset-clip') {
        const dir = path.join(FRAMES_DIR, path.basename(url.searchParams.get('clip')));
        fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
        res.writeHead(200); res.end('ok');
      } else if (url.pathname === '/save-frame') {
        const clip = path.basename(url.searchParams.get('clip'));
        const idx = Number(url.searchParams.get('f'));
        fs.writeFileSync(path.join(FRAMES_DIR, clip, `f_${String(idx).padStart(4, '0')}.jpg`), buf);
        res.writeHead(200); res.end('ok');
      } else if (url.pathname === '/encode-clip') {
        encodeClip(path.basename(url.searchParams.get('clip')));
        res.writeHead(200); res.end('ok');
      } else if (url.pathname === '/done') { res.writeHead(200); res.end('ok'); doneRes({ ok: true }); }
      else if (url.pathname === '/error') { console.error(buf.toString()); res.writeHead(200); res.end('ok'); doneRes({ ok: false, error: buf.toString() }); }
      else { res.writeHead(404); res.end(); }
    } catch (e) { console.error(e); res.writeHead(500); res.end(String(e)); }
  });
});

await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const prof = path.join(OUT_BASE, '_chrome_evo_' + Date.now());
fs.mkdirSync(prof, { recursive: true });
const chrome = spawn(CHROME, [
  '--headless=new', '--window-size=1920,1080', '--force-device-scale-factor=1',
  '--no-first-run', `--user-data-dir=${prof}`, `http://127.0.0.1:${PORT}/`,
], { stdio: 'ignore' });
const result = await finished;
try { spawn('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
server.close();
try { fs.rmSync(prof, { recursive: true, force: true }); } catch {}
if (!result.ok) { console.error(result.error); process.exit(1); }
console.log('BOTH EVOLUTION CUTSCENES RENDERED CLEANLY!');
process.exit(0);
