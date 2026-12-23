// 유료 상품 안내(/pricing/) 가격이 실제 상점 데이터와 같은지, 정책 페이지 링크가 살아 있는지: npx tsx tools/test/legal-pages.ts
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { BM_CASH_PACKS, BM_PRODUCTS } from '../../shared/bmShop';

const read = (p: string) => readFileSync(`client/public/${p}/index.html`, 'utf8');
const num = (n: number) => n.toLocaleString('ko-KR');
const rows = read('pricing').match(/<tr><td>.*?<\/tr>/g) ?? [];

assert.equal(rows.filter((r) => r.includes('별빛 캐쉬')).length, BM_CASH_PACKS.length, '캐쉬 충전 상품 개수');
for (const p of BM_CASH_PACKS) {
  const row = rows.find((r) => r.includes(`<td>${p.name}</td>`));
  assert.ok(row?.includes(`<td>₩${num(p.priceKrw)}</td><td>$${p.priceUsd.toFixed(2)}</td><td>${num(p.totalCash)}`), `${p.name} 가격 · 지급 캐쉬`);
}
const priceCell = (label: string, prices: number[]) => {
  const lo = Math.min(...prices), hi = Math.max(...prices);
  const row = rows.find((r) => r.startsWith(`<tr><td>${label}</td>`));
  assert.ok(row?.endsWith(`<td>${lo === hi ? num(lo) : `${num(lo)} ~ ${num(hi)}`}</td></tr>`), `${label} 가격 범위 ${lo}~${hi}`);
};
const LABELS: Record<string, string> = { theme: 'UI 테마', outfit: '의상', lumi: '루미 코디', bubble: '말풍선', style: '스타일 공방' };
for (const c of new Set(BM_PRODUCTS.map((p) => p.category))) {
  const list = BM_PRODUCTS.filter((p) => p.category === c);
  if (c === 'item') for (const p of list) priceCell(p.name.replace(/ \(.*\)$/, ''), [p.priceKrw]);
  else priceCell(LABELS[c], list.map((p) => p.priceKrw));
}
for (const p of ['intro', 'terms', 'refund', 'privacy', 'pricing', 'business']) {
  for (const [, to] of read(p).matchAll(/href="\.\.\/([a-z]+)\/"/g)) assert.ok(existsSync(`client/public/${to}/index.html`), `${p} → /${to}/`);
}
console.log('✓ 유료 상품 안내 가격 · 정책 페이지 링크 일치');
