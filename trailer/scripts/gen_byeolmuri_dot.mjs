import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const SRC_PNG = path.join(ROOT, 'client/public/assets/lumi/illust/byeolmuri.png');
const OUT_SPRITE = path.join(ROOT, 'trailer/assets/byeolmuri_dot_anim.png');
const OUT_PREVIEW = path.resolve('C:/Users/VR26/.gemini/antigravity/brain/ee8757e4-7ab9-461c-ae3d-c9ff05695c17/scratch/trailer_v3_edit/qa/byeolmuri_dot_preview.png');
fs.mkdirSync(path.dirname(OUT_PREVIEW), { recursive: true });

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 4215;

const HTML = `<!doctype html>
<html><body><script>
// Cohesive 18-color retro pixel-art palette matching Byeolmuri + game dot aesthetic
const PAL = [
  [24, 24, 58],    // deep midnight indigo
  [38, 42, 92],    // dark starry navy
  [58, 66, 130],   // mid starry blue
  [88, 98, 168],   // light periwinkle body
  [128, 142, 206], // highlight lavender-blue
  [175, 192, 232], // pale mist blue
  [76, 178, 214],  // deep wing cyan
  [118, 224, 242], // bright wing aqua
  [178, 246, 252], // glowing wing cyan-white
  [235, 248, 255], // starlight white
  [156, 126, 72],  // antique bronze horn/gold shadow
  [208, 178, 108], // warm feather gold
  [242, 216, 136], // pale gold tip
  [255, 232, 122], // bright star gold
  [255, 248, 198], // radiant starlight cream
  [92, 74, 138],   // violet belly shadow
  [136, 118, 182], // soft violet belly
  [48, 72, 122],   // wing base steel-blue
];

function nearestColor(r, g, b) {
  let best = PAL[0], bestD = 1e9;
  for (const c of PAL) {
    const dr = r - c[0], dg = g - c[1], db = b - c[2];
    const d = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

function buildFrame(srcData, S, frameIdx) {
  // Region offsets for genuine 4-frame wing-flap + breathing + star-pulse pixel animation!
  // frame 0: neutral | frame 1: wings beat UP + body lifts | frame 2: wings beat DOWN + tail sway | frame 3: glide mid-up
  const wingTilt = [0, -1, 1, -0.5][frameIdx];
  const bodyDy = [0, -1, 0, -1][frameIdx];
  const tailDx = [0, 0, 1, 0][frameIdx];

  // Grid of RGBA (null = transparent)
  const grid = new Array(S * S).fill(null);

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const idx = (y * S + x) * 4;
      const a = srcData[idx + 3];
      if (a < 130) continue; // Crisp hard alpha cutoff — zero blurry pixels!

      const r = srcData[idx], g = srcData[idx + 1], b = srcData[idx + 2];
      const [qr, qg, qb] = nearestColor(r, g, b);

      // Compute gentle pixel-art animation displacement per anatomical region
      let nx = x, ny = y + bodyDy;

      // Left wing (x <= 24, y <= 36): subtle vertical wing-flap shear away from shoulder (x=24)
      if (x <= 24 && y <= 38) {
        const dist = (24 - x) / 22;
        ny += Math.round(wingTilt * dist * 3.2);
      }
      // Right wing (x >= 38, y <= 36): subtle vertical wing-flap shear away from shoulder (x=38)
      else if (x >= 38 && y <= 38) {
        const dist = (x - 38) / 24;
        ny += Math.round(wingTilt * dist * 3.2);
      }
      // Floating golden star crown above head (x 23..33, y <= 16)
      else if (x >= 23 && x <= 33 && y <= 16) {
        ny += (frameIdx === 1 || frameIdx === 3) ? -1 : 0;
      }
      // Flowing starry tail (y >= 40, x >= 34)
      else if (y >= 40 && x >= 34) {
        nx += tailDx;
        ny += (frameIdx === 2) ? 1 : 0;
      }

      if (nx >= 1 && nx < S - 1 && ny >= 1 && ny < S - 1) {
        grid[ny * S + nx] = [qr, qg, qb, 255];
      }
    }
  }

  // Fill 1px micro-gaps caused by integer wing-shear so wings stay solid crisp pixel art
  const filled = grid.slice();
  for (let y = 2; y < S - 2; y++) {
    for (let x = 2; x < S - 2; x++) {
      if (grid[y * S + x]) continue;
      const up = grid[(y - 1) * S + x], dn = grid[(y + 1) * S + x];
      const lt = grid[y * S + (x - 1)], rt = grid[y * S + (x + 1)];
      if (up && dn) filled[y * S + x] = up;
      else if (lt && rt) filled[y * S + x] = lt;
    }
  }

  // Add crisp 1px dark pixel-art outline (#141026) — exact match to overworld player/portal/pillar dot style!
  const out = filled.slice();
  const OUTLINE = [20, 16, 38, 255];
  for (let y = 1; y < S - 1; y++) {
    for (let x = 1; x < S - 1; x++) {
      if (filled[y * S + x]) continue;
      if (
        filled[(y - 1) * S + x] || filled[(y + 1) * S + x] ||
        filled[y * S + (x - 1)] || filled[y * S + (x + 1)]
      ) {
        out[y * S + x] = OUTLINE;
      }
    }
  }

  // Crisp twinkling golden pixel stars around wings & crown (cycles gently across 4 frames!)
  const sparkles = [
    [[14, 14], [49, 13], [28, 8], [52, 34]],
    [[10, 22], [53, 18], [28, 7], [16, 44]],
    [[18, 12], [46, 11], [28, 9], [48, 42]],
    [[12, 18], [51, 24], [28, 8], [20, 48]],
  ][frameIdx];

  for (let si = 0; si < sparkles.length; si++) {
    const [sx, sy] = sparkles[si];
    if (sx < 2 || sx >= S - 2 || sy < 2 || sy >= S - 2) continue;
    const isBig = (si === 2) || (si % 2 === frameIdx % 2);
    out[sy * S + sx] = [255, 250, 205, 255];
    if (isBig) {
      out[(sy - 1) * S + sx] = [255, 226, 118, 255];
      out[(sy + 1) * S + sx] = [255, 226, 118, 255];
      out[sy * S + (sx - 1)] = [255, 226, 118, 255];
      out[sy * S + (sx + 1)] = [255, 226, 118, 255];
    }
  }

  return out;
}

async function run() {
  const img = new Image();
  img.src = '/src.png';
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });

  const S = 64;
  // Sample crisp 64x64 base with slight padding so wings/outline never clip
  const tmp = document.createElement('canvas');
  tmp.width = S; tmp.height = S;
  const tctx = tmp.getContext('2d');
  tctx.imageSmoothingEnabled = true;
  tctx.imageSmoothingQuality = 'medium';
  tctx.drawImage(img, 3, 4, S - 6, S - 6);
  const srcData = tctx.getImageData(0, 0, S, S).data;

  // Build 4-frame horizontal sprite sheet (256 x 64)
  const sheet = document.createElement('canvas');
  sheet.width = S * 4;
  sheet.height = S;
  const sctx = sheet.getContext('2d');
  const imgData = sctx.createImageData(S * 4, S);

  for (let f = 0; f < 4; f++) {
    const pixels = buildFrame(srcData, S, f);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const px = pixels[y * S + x];
        if (!px) continue;
        const di = (y * (S * 4) + (f * S + x)) * 4;
        imgData.data[di] = px[0];
        imgData.data[di + 1] = px[1];
        imgData.data[di + 2] = px[2];
        imgData.data[di + 3] = px[3];
      }
    }
  }
  sctx.putImageData(imgData, 0, 0);

  const spriteBlob = await new Promise((res) => sheet.toBlob(res, 'image/png'));
  await fetch('/save-sprite', { method: 'POST', body: spriteBlob });

  // Also save 6x nearest-neighbor preview over dark stone background for visual inspection
  const prev = document.createElement('canvas');
  prev.width = S * 4 * 5;
  prev.height = S * 5;
  const pctx = prev.getContext('2d');
  pctx.fillStyle = '#1b2036';
  pctx.fillRect(0, 0, prev.width, prev.height);
  pctx.imageSmoothingEnabled = false;
  pctx.drawImage(sheet, 0, 0, prev.width, prev.height);
  const prevBlob = await new Promise((res) => prev.toBlob(res, 'image/png'));
  await fetch('/save-preview', { method: 'POST', body: prevBlob });

  await fetch('/done', { method: 'POST' });
}
run().catch((e) => fetch('/error', { method: 'POST', body: String(e) }));
</script></body></html>`;

let doneRes;
const finished = new Promise((r) => { doneRes = r; });

const server = http.createServer((req, res) => {
  if (req.url === '/') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(HTML); return; }
  if (req.url === '/src.png') { res.writeHead(200, { 'Content-Type': 'image/png' }); res.end(fs.readFileSync(SRC_PNG)); return; }
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const buf = Buffer.concat(chunks);
    if (req.url === '/save-sprite') { fs.writeFileSync(OUT_SPRITE, buf); res.writeHead(200); res.end('ok'); }
    else if (req.url === '/save-preview') { fs.writeFileSync(OUT_PREVIEW, buf); res.writeHead(200); res.end('ok'); }
    else if (req.url === '/done') { res.writeHead(200); res.end('ok'); doneRes({ ok: true }); }
    else if (req.url === '/error') { res.writeHead(200); res.end('ok'); doneRes({ ok: false, error: buf.toString() }); }
    else { res.writeHead(404); res.end(); }
  });
});

await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const prof = path.join(path.dirname(OUT_PREVIEW), '_chrome_dot_' + Date.now());
fs.mkdirSync(prof, { recursive: true });
const chrome = spawn(CHROME, ['--headless=new', '--no-first-run', `--user-data-dir=${prof}`, `http://127.0.0.1:${PORT}/`], { stdio: 'ignore' });
const result = await finished;
try { spawn('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
server.close();
try { fs.rmSync(prof, { recursive: true, force: true }); } catch {}
if (!result.ok) { console.error(result.error); process.exit(1); }
console.log('Generated animated 4-frame dot sprite:', OUT_SPRITE, fs.statSync(OUT_SPRITE).size, 'bytes');
process.exit(0);
