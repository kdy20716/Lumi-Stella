// 언어팩 검사: node tools/i18n/check-locales.mjs
//  - 기준 언어팩(ko.json)과 다른 언어팩의 키가 똑같은지 (빠진 키 · 남는 키)
//  - {변수} 자리 표시가 언어팩끼리 같은지 (번역하다 {fee} 를 빠뜨리면 금액이 안 보임)
//  - 다른 언어팩 값에 한글이 섞여 있지 않은지 (복붙하다 언어가 꼬이는 것 방지)
//  - 코드에서 쓰는 t('키') / i18('키') 가 ko.json 에 실제로 있는지
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const DIR = 'client/src/i18n/locales';
const BASE = 'ko';
const load = (code) => JSON.parse(readFileSync(join(DIR, `${code}.json`), 'utf8'));
const codes = readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
const base = load(BASE);
const vars = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
const HANGUL = /[가-힣]/;
let problems = 0;
const bad = (msg) => { problems++; console.log(`✗ ${msg}`); };

for (const code of codes) {
  if (code === BASE) continue;
  const pack = load(code);
  for (const k of Object.keys(base)) {
    if (!(k in pack)) { bad(`${code}.json: 빠진 키 "${k}"`); continue; }
    if (vars(base[k]) !== vars(pack[k])) bad(`${code}.json: "${k}" 자리 표시가 달라요 (ko: {${vars(base[k])}} / ${code}: {${vars(pack[k])}})`);
    if (HANGUL.test(pack[k])) bad(`${code}.json: "${k}" 에 한글이 섞여 있어요 → ${pack[k]}`);
  }
  for (const k of Object.keys(pack)) if (!(k in base)) bad(`${code}.json: ko.json 에 없는 키 "${k}" (ko.json 에 먼저 추가하세요)`);
}

// 코드에서 쓰는 키
const used = new Set();
const walk = (dir) => {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(f)) for (const m of readFileSync(p, 'utf8').matchAll(/\b(?:t|i18)\(\s*['`]([a-z]+\.[\w.]+)['`]/g)) used.add(m[1]);
  }
};
walk('client/src');
for (const k of used) if (!(k in base)) bad(`코드에서 쓰는 키 "${k}" 가 ko.json 에 없어요`);

console.log(problems ? `\n언어팩 문제 ${problems}개` : `✓ 언어팩 ${codes.length}개 (${codes.join(', ')}) · 키 ${Object.keys(base).length}개 · 코드 사용 ${used.size}개 모두 일치`);
process.exit(problems ? 1 : 0);
