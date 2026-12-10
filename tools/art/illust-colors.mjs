#!/usr/bin/env node
// 대화창 일러스트(assets/illust/<id>.png)에서 도트 캐릭터용 색을 뽑아 tools/art/illust-colors.json 에 저장
//   실행: node tools/art/illust-colors.mjs            → npc-looks.mjs 에 있는 인물 모두
//         node tools/art/illust-colors.mjs tr_ninja   → 골라서
// 뽑는 색: skin(얼굴 가운데) · hairTop(머리 꼭대기 = 머리 또는 모자) · hairSide(이마 아래 옆머리)
//          center(가슴 가운데 = 앞치마 · 조끼 안 셔츠 · 넥타이) · side(어깨 · 팔 쪽 = 겉옷) · cloth1/cloth2(옷 전체 1·2위 색)
// 일러스트는 흰 배경을 지운 투명 PNG (흰 배경이 남아 있으면 흰색도 배경으로 보고 뺌)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { PNG } from 'pngjs';
import { NPC_SPEC } from './npc-looks.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '../..');
const OUT = join(HERE, 'illust-colors.json');

const hex = (c) => `#${c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
const dist = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
const lum = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];

function load(id) {
  const p = PNG.sync.read(readFileSync(join(ROOT, 'client/public/assets/illust', `${id}.png`)));
  // 2배 줄여서 계산 (속도)
  const w = p.width >> 1, h = p.height >> 1, px = new Array(w * h);
  const opaque = (i) => p.data[i + 3] > 160;
  let transparent = 0;
  for (let i = 3; i < p.data.length; i += 4 * 97) if (p.data[i] < 10) transparent++;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = ((y * 2) * p.width + x * 2) * 4;
    const c = [p.data[i], p.data[i + 1], p.data[i + 2]];
    const bg = !opaque(i) || (!transparent && Math.min(...c) > 236);
    px[y * w + x] = bg ? null : c;
  }
  return { w, h, px };
}

/** 영역 안 색들의 대표색: 4비트 양자화 → 가장 많은 칸(이웃 칸 포함)의 평균 */
function dominant(cols, rank = 0, notNear = []) {
  const bins = new Map();
  for (const c of cols) {
    if (notNear.some((n) => dist(c, n) < 54)) continue;
    const k = (c[0] >> 4) * 256 + (c[1] >> 4) * 16 + (c[2] >> 4);
    const b = bins.get(k) ?? { n: 0, s: [0, 0, 0] };
    b.n++; b.s[0] += c[0]; b.s[1] += c[1]; b.s[2] += c[2]; bins.set(k, b);
  }
  const score = [...bins.entries()].map(([k, b]) => {
    const r = k >> 8, g = (k >> 4) & 15, bl = k & 15;
    let n = 0; const s = [0, 0, 0];
    for (let dr = -1; dr <= 1; dr++) for (let dg = -1; dg <= 1; dg++) for (let db = -1; db <= 1; db++) {
      const o = bins.get((r + dr) * 256 + (g + dg) * 16 + (bl + db)); if (!o) continue;
      n += o.n; s[0] += o.s[0]; s[1] += o.s[1]; s[2] += o.s[2];
    }
    return { n, c: s.map((v) => v / n), self: b.n };
  }).sort((a, b) => b.n - a.n);
  const picked = [];
  for (const s of score) { if (picked.every((p) => dist(p.c, s.c) > 70)) picked.push(s); if (picked.length > rank) break; }
  return picked[rank]?.c ?? null;
}

function analyze(id) {
  const { w, h, px } = load(id);
  let yT = h, yB = 0, xL = w, xR = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[y * w + x]) { yT = Math.min(yT, y); yB = Math.max(yB, y); xL = Math.min(xL, x); xR = Math.max(xR, x); }
  const H = yB - yT, cx = (xL + xR) / 2;
  // 머리 가운데 x: 위쪽 15% 에서 불투명 픽셀들의 가운데 (일러스트가 한쪽으로 치우쳐도 맞춤)
  let sx = 0, sn = 0;
  for (let y = yT; y < yT + H * 0.15; y++) for (let x = 0; x < w; x++) if (px[y * w + x]) { sx += x; sn++; }
  const hx = sn ? sx / sn : cx;
  const region = (y0, y1, x0, x1, filter = () => true) => {
    const out = [];
    for (let y = Math.round(yT + H * y0); y < yT + H * y1; y++) for (let x = Math.round(x0); x < x1; x++) {
      if (x < 0 || x >= w || y < 0 || y >= h) continue;
      const c = px[y * w + x]; if (c && lum(c) > 28 && filter(c)) out.push(c);
    }
    return out;
  };
  const skinLike = (c) => c[0] > 110 && c[0] > c[1] && c[1] > c[2] && c[0] - c[2] > 28 && c[0] - c[1] < 75 && c[0] - c[1] > 8;
  const headW = H * 0.2;
  const skinCols = region(0.14, 0.36, hx - headW * 0.45, hx + headW * 0.45, skinLike);
  const skin = dominant(skinCols) ?? [246, 199, 163];
  const notSkin = [skin];
  const hairTop = dominant(region(0.0, 0.07, hx - headW * 0.6, hx + headW * 0.6), 0, notSkin);
  const hairSide = dominant([...region(0.12, 0.34, hx - headW * 1.1, hx - headW * 0.5), ...region(0.12, 0.34, hx + headW * 0.5, hx + headW * 1.1)], 0, notSkin) ?? hairTop;
  const Wf = xR - xL;
  const center = dominant(region(0.74, 0.98, cx - Wf * 0.09, cx + Wf * 0.09), 0, notSkin);
  const side = dominant([...region(0.66, 0.98, cx - Wf * 0.42, cx - Wf * 0.2), ...region(0.66, 0.98, cx + Wf * 0.2, cx + Wf * 0.42)], 0, notSkin);
  const all = region(0.66, 0.99, cx - Wf * 0.4, cx + Wf * 0.4);
  const cloth1 = dominant(all, 0, notSkin), cloth2 = dominant(all, 1, notSkin);
  const o = { skin, hairTop, hairSide, center, side, cloth1, cloth2 };
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v ? hex(v) : null]));
}

const only = process.argv.slice(2);
const ids = only.length ? only : Object.keys(NPC_SPEC);
const db = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
for (const id of ids) {
  try { db[id] = analyze(id); process.stdout.write('.'); }
  catch (e) { console.log(`\n✖ ${id}: ${e.message}`); }
}
writeFileSync(OUT, JSON.stringify(Object.fromEntries(Object.entries(db).sort()), null, 1));
console.log(`\n✔ ${ids.length}명 → ${OUT}`);
