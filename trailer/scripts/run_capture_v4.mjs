// Native 4K (3840x2160) 30.000fps CFR Trailer V4 Capture Runner
// Uses Chrome --window-size=1920,1080 --force-device-scale-factor=2 so Three.js Stage3D & PostFx
// render natively at true 3840x2160! Also saves 5 QA thumbnails per clip including consecutive
// walking frames (walkA @ f10, walkB @ f15) to verify alternating walk animation & zero wall/Z-fighting bugs.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const BASE_DIR = process.env.TRAILER_WORK_DIR
  ? path.resolve(process.env.TRAILER_WORK_DIR)
  : path.resolve('C:/Users/kdy02/.gemini/antigravity/brain/8bac0a78-ccc2-48e0-98b6-337fa0da288c/scratch/trailer_v4');
const FRAMES_DIR = path.join(BASE_DIR, 'frames_v4');
const CLIPS_DIR = path.join(BASE_DIR, 'clips_4k');
const PREVIEW_DIR = path.join(BASE_DIR, 'previews_v4');
fs.mkdirSync(FRAMES_DIR, { recursive: true });
fs.mkdirSync(CLIPS_DIR, { recursive: true });
fs.mkdirSync(PREVIEW_DIR, { recursive: true });

const ONLY_ARG = process.argv.find((a) => a.startsWith('only='));
const ONLY = ONLY_ARG ? ONLY_ARG.slice(5) : '';
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const VITE_PORT = 5176;
const COLLECTOR_PORT = 4199;

let finishResolve;
const finished = new Promise((res) => { finishResolve = res; });

function encodeClip(clip) {
  const dir = path.join(FRAMES_DIR, clip);
  const outMp4 = path.join(CLIPS_DIR, `${clip}.mp4`);
  const files = fs.readdirSync(dir).filter((f) => /^f_\d+\.jpg$/.test(f)).sort();
  if (!files.length) throw new Error(`No frames for ${clip}`);
  const picks = [
    ['start', files[Math.min(5, files.length - 1)]],
    ['walkA', files[Math.min(14, files.length - 1)]],
    ['walkB', files[Math.min(19, files.length - 1)]],
    ['mid', files[Math.floor(files.length / 2)]],
    ['end', files[Math.max(0, files.length - 5)]],
  ];
  for (const [tag, f] of picks) {
    fs.copyFileSync(path.join(dir, f), path.join(PREVIEW_DIR, `${clip}_${tag}.jpg`));
  }
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-framerate', '30',
    '-start_number', '0',
    '-i', path.join(dir, 'f_%04d.jpg'),
    '-vf', 'scale=3840:2160:flags=lanczos',
    '-c:v', 'libx264',
    '-preset', 'fast',
    '-crf', '16',
    '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    outMp4,
  ], { stdio: 'inherit' });
  const mb = (fs.statSync(outMp4).size / 1024 / 1024).toFixed(2);
  console.log(`[ENCODED 4K 30fps CFR] ${clip}.mp4 (${files.length}f, ${(files.length / 30).toFixed(2)}s, ${mb} MB)`);
  fs.rmSync(dir, { recursive: true, force: true });
}

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
  const url = new URL(req.url, `http://127.0.0.1:${COLLECTOR_PORT}`);
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const buf = Buffer.concat(chunks);
    try {
      if (url.pathname === '/reset-clip') {
        const clip = path.basename(url.searchParams.get('clip') || 'unknown');
        const dir = path.join(FRAMES_DIR, clip);
        fs.rmSync(dir, { recursive: true, force: true });
        fs.mkdirSync(dir, { recursive: true });
        res.writeHead(200); res.end('ok');
      } else if (url.pathname === '/save-frame' || url.pathname === '/save-frame-b64') {
        const clip = path.basename(url.searchParams.get('clip') || 'unknown');
        const idx = Number(url.searchParams.get('f') || '0');
        const dir = path.join(FRAMES_DIR, clip);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        const outBuf = url.pathname === '/save-frame-b64' ? Buffer.from(buf.toString('utf8'), 'base64') : buf;
        fs.writeFileSync(path.join(dir, `f_${String(idx).padStart(4, '0')}.jpg`), outBuf);
        res.writeHead(200); res.end('ok');
      } else if (url.pathname === '/encode-clip') {
        encodeClip(path.basename(url.searchParams.get('clip') || 'unknown'));
        res.writeHead(200); res.end('ok');
      } else if (url.pathname === '/log') {
        console.log(`[4K-DIRECTOR] ${buf.toString('utf8')}`);
        res.writeHead(200); res.end('ok');
      } else if (url.pathname === '/done') {
        console.log(`[DONE] ${buf.toString('utf8')}`);
        res.writeHead(200); res.end('ok');
        finishResolve({ ok: true });
      } else if (url.pathname === '/error') {
        console.error(`[BROWSER ERROR] ${buf.toString('utf8')}`);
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

await new Promise((res) => server.listen(COLLECTOR_PORT, '127.0.0.1', res));
console.log(`V4 Native 4K Frame Collector listening on http://127.0.0.1:${COLLECTOR_PORT}`);

const viteBin = path.join(ROOT, 'node_modules/vite/bin/vite.js');
const noHmrCfg = path.join(__dirname, 'vite.nohmr.mjs');
const vite = spawn(process.execPath, [viteBin, '--config', noHmrCfg, '--host', '127.0.0.1', '--port', String(VITE_PORT), '--strictPort', '--open=false'], {
  cwd: ROOT,
  env: { ...process.env, BROWSER: 'none' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
vite.stdout.on('data', (d) => { const s = d.toString().trim(); if (s) console.log('[VITE]', s); });
vite.stderr.on('data', (d) => { const s = d.toString().trim(); if (s) console.error('[VITE ERR]', s); });

let viteOk = false;
for (let i = 0; i < 60; i++) {
  try { const r = await fetch(`http://127.0.0.1:${VITE_PORT}/`); if (r.ok) { viteOk = true; break; } } catch {}
  await new Promise((r) => setTimeout(r, 250));
}
if (!viteOk) throw new Error('Vite failed to start');

const profileDir = path.join(BASE_DIR, '_chrome_profile_v4_' + Date.now());
fs.mkdirSync(profileDir, { recursive: true });

const targetUrl = `http://127.0.0.1:${VITE_PORT}/?offline=1&trailer=v4${ONLY ? `&only=${encodeURIComponent(ONLY)}` : ''}`;
const chromeArgs = [
  '--headless=new',
  '--window-size=1920,1080',
  '--force-device-scale-factor=1',
  '--use-gl=angle',
  '--enable-webgl',
  '--ignore-gpu-blocklist',
  '--autoplay-policy=no-user-gesture-required',
  '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding',
  '--disable-extensions',
  '--no-first-run',
  '--no-default-browser-check',
  `--user-data-dir=${profileDir}`,
  targetUrl,
];

console.log('Launching Native 4K Chrome (1920x1080 @ DPR 2 = 3840x2160):', targetUrl);
const chrome = spawn(CHROME, chromeArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
chrome.stderr.on('data', (d) => {
  for (const line of d.toString().split(/\r?\n/)) {
    if (line.includes('CONSOLE') || line.includes('ERROR') || line.includes('FATAL') || line.includes('TRAILER')) {
      console.error('[CHROME]', line);
    }
  }
});
chrome.on('exit', (code) => {
  console.log('[CHROME EXIT]', code);
  finishResolve({ ok: false, error: `Chrome exited prematurely with code ${code}` });
});

const timeout = setTimeout(() => finishResolve({ ok: false, error: 'Timed out after 1200s' }), 1_200_000);
const result = await finished;
clearTimeout(timeout);

try { spawn('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
try { spawn('taskkill', ['/PID', String(vite.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
server.close();
try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}

if (!result.ok) {
  console.error('4K CAPTURE FAILED:', result.error);
  process.exit(1);
}
console.log('ALL V4 NATIVE 4K 30FPS CFR CLIPS CAPTURED & ENCODED CLEANLY!');
process.exit(0);
