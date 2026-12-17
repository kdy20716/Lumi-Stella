// 언어팩 대조·누락 검사기: npm run check:i18n (node tools/i18n/check-locales.mjs)
//  - client/src/i18n/locales/<lang>/<domain>.json 구조로 분리된 언어팩을 파일별로 대조합니다.
//  - 기준 언어팩(ko/) 대비:
//      1) 누락된 파일 / 남는 파일
//      2) 누락된 키 / 기준에 없는 초과 키 / 빈 문자열
//      3) {변수} 자리 표시 불일치
//      4) 비한국어 파일에 한글이 남아 있는지(미번역)
//      5) 코드(client/src)에서 t('키') / i18('키') 로 호출하는 키가 ko 에 존재하는지
//      6) 전설 사이드 스토리(shared/data/legend_quests.json) 번역 누락 여부
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const DIR = 'client/src/i18n/locales';
const BASE = 'ko';
const HANGUL = /[가-힣]/;
const vars = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

let problems = 0;
const bad = (msg) => { problems++; console.log(`  ✗ ${msg}`); };

const langs = readdirSync(DIR)
  .filter((name) => statSync(join(DIR, name)).isDirectory())
  .sort((a, b) => (a === BASE ? -1 : b === BASE ? 1 : a.localeCompare(b)));

if (!langs.includes(BASE)) {
  console.error(`✗ 기준 언어 폴더 "${join(DIR, BASE)}" 가 없습니다.`);
  process.exit(1);
}

const baseFiles = readdirSync(join(DIR, BASE))
  .filter((f) => f.endsWith('.json'))
  .sort();

const baseMerged = {};
const baseByFile = {};
for (const f of baseFiles) {
  const data = JSON.parse(readFileSync(join(DIR, BASE, f), 'utf8'));
  baseByFile[f] = data;
  for (const [k, v] of Object.entries(data)) {
    if (k in baseMerged) bad(`${BASE}/${f}: 중복 키 "${k}"`);
    if (typeof v !== 'string' || !v.trim()) bad(`${BASE}/${f}: 빈 값 "${k}"`);
    baseMerged[k] = v;
  }
}

console.log(`\n🌐 루미 스텔라 언어팩 대조 리포트 (기준: ${BASE}/ · ${baseFiles.length}개 파일 · 총 ${Object.keys(baseMerged).length}개 키)`);
console.log('─'.repeat(76));

const summaryRows = [];

for (const code of langs) {
  const langDir = join(DIR, code);
  const files = readdirSync(langDir).filter((f) => f.endsWith('.json')).sort();
  let matched = 0;
  let missingCount = 0;
  let extraCount = 0;
  let warnHangul = 0;

  // 기준에 없는 파일 체크
  for (const f of files) {
    if (!baseFiles.includes(f)) {
      bad(`${code}/${f}: 기준(${BASE}/)에 없는 파일입니다`);
    }
  }

  for (const f of baseFiles) {
    const filePath = join(langDir, f);
    if (!existsSync(filePath)) {
      bad(`${code}/${f}: 파일 자체가 누락됨 (${Object.keys(baseByFile[f]).length}개 키 빠짐)`);
      missingCount += Object.keys(baseByFile[f]).length;
      continue;
    }
    const pack = JSON.parse(readFileSync(filePath, 'utf8'));
    const ref = baseByFile[f];

    for (const k of Object.keys(ref)) {
      if (!(k in pack)) {
        bad(`${code}/${f}: 빠진 키 "${k}"`);
        missingCount++;
        continue;
      }
      if (typeof pack[k] !== 'string' || !pack[k].trim()) {
        bad(`${code}/${f}: 빈 번역 값 "${k}"`);
        missingCount++;
        continue;
      }
      if (code !== BASE) {
        if (vars(ref[k]) !== vars(pack[k])) {
          bad(`${code}/${f}: "${k}" 변수 불일치 (${BASE}: {${vars(ref[k])}} / ${code}: {${vars(pack[k])}})`);
        }
        if (HANGUL.test(pack[k])) {
          bad(`${code}/${f}: "${k}" 에 미번역 한글 포함 → ${pack[k]}`);
          warnHangul++;
        }
      }
      matched++;
    }
    for (const k of Object.keys(pack)) {
      if (!(k in ref)) {
        bad(`${code}/${f}: 기준(${BASE}/${f})에 없는 초과 키 "${k}"`);
        extraCount++;
      }
    }
  }

  const total = Object.keys(baseMerged).length;
  const pct = total ? Math.round((matched / total) * 1000) / 10 : 100;
  summaryRows.push({ code, files: `${files.length}/${baseFiles.length}`, matched, total, pct, missingCount, extraCount, warnHangul });
}

// 코드 사용 키 체크
const used = new Set();
const walk = (dir) => {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(f)) {
      const src = readFileSync(p, 'utf8');
      for (const m of src.matchAll(/\b(?:t|i18)\(\s*['`]([a-z]+\.[\w.]+)['`]/g)) used.add(m[1]);
    }
  }
};
walk('client/src');
for (const k of used) if (!(k in baseMerged)) bad(`코드에서 호출한 키 "${k}" 가 ${BASE}/ 언어팩에 없습니다`);

// 전설 사이드 스토리 번역 커버리지 대조
const lqJson = JSON.parse(readFileSync('shared/data/legend_quests.json', 'utf8'));
const lqIds = Object.keys(lqJson.quests ?? {});
const lqTs = readFileSync('client/src/i18n/legendQuests.ts', 'utf8');
for (const id of lqIds) {
  const re = new RegExp(`\\b${id}\\s*:`, 'g');
  const hits = (lqTs.match(re) ?? []).length;
  if (hits < 2) bad(`legendQuests.ts: 전설 퀘스트 "${id}" 번역(EN/JA)이 부족합니다 (${hits}/2)`);
}

// 표 출력
console.log('언어   파일     번역률          키 일치      누락  초과  미번역한글');
console.log('─'.repeat(76));
for (const r of summaryRows) {
  const line = [
    r.code.padEnd(6),
    r.files.padEnd(8),
    `${r.pct.toFixed(1)}%`.padEnd(13),
    `${r.matched}/${r.total}`.padEnd(12),
    String(r.missingCount).padEnd(5),
    String(r.extraCount).padEnd(5),
    String(r.warnHangul),
  ].join(' ');
  console.log(line);
}
console.log('─'.repeat(76));
console.log(`영역별 파일 구성 (${BASE}/): ${baseFiles.map((f) => `${f}(${Object.keys(baseByFile[f]).length})`).join(' · ')}`);
console.log(`전설 사이드 스토리(EN/JA): ${lqIds.length}종 (${lqIds.join(', ')}) 일치`);
console.log(problems ? `\n✗ 언어팩 문제 ${problems}개 발견` : `\n✓ 언어팩 ${langs.length}개 (${langs.join(', ')}) · 총 ${Object.keys(baseMerged).length}개 키 · 코드 사용 ${used.size}개 모두 이상 없음!`);
process.exit(problems ? 1 : 0);
