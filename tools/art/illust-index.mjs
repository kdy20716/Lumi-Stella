#!/usr/bin/env node
// 직접 만든 일러스트 등록: client/public/assets/illust/<인물 id>.png 를 넣고 → npm run illust:index
//   - index.json 에 새 그림을 올림 (게임은 이 목록에 있는 그림만 대화창에 씀, 없으면 임시 SVG)
//   - 관리자 페이지용 .jpg 사본이 없으면 만듦 (흰 배경)
//   - 아직 그림이 없는 인물 목록과, 이름이 틀린(모르는 id) 파일을 알려 줌
// 그림 규칙: 세로 3:4 (예 896×1200) · 허리 위 상반신 · 흰 배경 또는 투명 배경 (게임이 흰 배경을 자동으로 지움)
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { PNG } from 'pngjs';
import jpeg from 'jpeg-js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '../..');
const DIR = join(ROOT, 'client/public/assets/illust');
const SPEC = JSON.parse(readFileSync(join(ROOT, 'shared/data/illust.json'), 'utf8'));
const indexPath = join(DIR, 'index.json');
const index = existsSync(indexPath) ? JSON.parse(readFileSync(indexPath, 'utf8')) : { ids: [], files: {} };
index.files ??= {};

const PREF = ['png', 'webp', 'jpg', 'jpeg'];
const byId = new Map();
for (const f of readdirSync(DIR)) {
  const m = /^(.+)\.(png|webp|jpe?g)$/i.exec(f); if (!m) continue;
  const [, id, ext] = m, cur = byId.get(id);
  if (!cur || PREF.indexOf(ext.toLowerCase()) < PREF.indexOf(cur.ext)) byId.set(id, { file: f, ext: ext.toLowerCase() });
}

const added = [], unknown = [], warn = [];
for (const [id, { file, ext }] of byId) {
  if (!SPEC[id]) { unknown.push(file); continue; }
  if (!index.ids.includes(id)) { index.ids.push(id); added.push(id); }
  index.files[id] = file;   // png 가 있으면 png (투명 배경), 없으면 jpg · webp
  if (ext === 'png') {
    const p = PNG.sync.read(readFileSync(join(DIR, file)));
    const ratio = p.width / p.height;
    if (ratio < 0.6 || ratio > 0.9) warn.push(`${file}: 세로 3:4 가 아니에요 (${p.width}×${p.height}) — 대화창에서 작거나 잘려 보일 수 있어요`);
    // 위쪽 두 모서리가 흰색 · 투명이 아니면 배경이 안 지워짐 (아래는 상반신이 닿아 있어도 정상)
    const at = (x, y) => { const i = (y * p.width + x) * 4; return [p.data[i], p.data[i + 1], p.data[i + 2], p.data[i + 3]]; };
    const bgOk = [[0, 0], [p.width - 1, 0], [0, 8], [p.width - 1, 8]].every(([x, y]) => { const c = at(x, y); return c[3] < 20 || Math.min(c[0], c[1], c[2]) > 228; });
    if (!bgOk) warn.push(`${file}: 위쪽 모서리가 흰색/투명이 아니에요 — 배경이 그대로 보일 수 있어요 (흰 배경으로 다시 뽑기 추천)`);
    // 관리자 페이지용 jpg 사본
    const jpgPath = join(DIR, `${id}.jpg`);
    if (!existsSync(jpgPath)) {
      const d = Buffer.alloc(p.width * p.height * 4);
      for (let i = 0; i < d.length; i += 4) { const a = p.data[i + 3] / 255; for (let k = 0; k < 3; k++) d[i + k] = Math.round(p.data[i + k] * a + 255 * (1 - a)); d[i + 3] = 255; }
      writeFileSync(jpgPath, jpeg.encode({ data: d, width: p.width, height: p.height }, 82).data);
    }
  }
}
index.updatedAt = new Date().toISOString();
writeFileSync(indexPath, JSON.stringify(index, null, 2) + "\n");

const missing = Object.keys(SPEC).filter((id) => !index.ids.includes(id));
console.log(`🎨 일러스트 ${index.ids.length}/${Object.keys(SPEC).length}명 등록${added.length ? ` · 새로 ${added.length}명: ${added.join(', ')}` : ''}`);
for (const w of warn) console.log(`  ⚠ ${w}`);
if (unknown.length) console.log(`  ✖ shared/data/illust.json 에 없는 이름 (파일 이름 = 인물 id 여야 해요): ${unknown.join(', ')}`);
if (missing.length) {
  console.log(`\n아직 그림이 없는 인물 ${missing.length}명 (파일 이름 → 누구):`);
  for (const id of missing) console.log(`  ${id}.png  →  ${SPEC[id].name} · ${SPEC[id].role}`);
}
