// 운영자 전용: 루미 교배 문서 (휴대폰 › 관리자 › 🥚 교배 문서 ↗ · 새 탭)
//   규칙은 shared/data/breeding.json — 알 그룹(타입 묶음) · 교배 금지 등급 · 금지 종 · 개별 그룹 지정
//   같은 진화 계열이거나 알 그룹이 하나라도 겹치면 교배 가능 (shared/sim/championsContent.breedCheck)
import { SPECIES } from '@shared/data';
import BREEDING from '@shared/data/breeding.json';
import { baseSpeciesOf, breedCheck, eggGroupsOf } from '@shared/sim/championsContent';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const LEG: Record<string, string> = { legend: '전설', myth: '환상', semi: '준전설' };

export function openAdminBreedPage(): boolean {
  const A = new URL('assets/', location.href).href;
  const all = Object.values(SPECIES);
  const bases = all.filter((s) => baseSpeciesOf(s.id) === s.id);
  const groups = Object.entries(BREEDING.groups);
  const chip = (id: string) => `<span class="mon"><img src="${A}lumi/${esc(id)}.png" onerror="this.remove()">${esc(SPECIES[id]?.name ?? id)}</span>`;
  const banned = bases.filter((s) => !breedCheck(s.id, s.id).ok);
  const groupHtml = groups.map(([k, g]) => {
    const list = bases.filter((s) => eggGroupsOf(s.id).includes(k) && breedCheck(s.id, s.id).ok);
    return `<section><h3>${esc(g.name)} <small>(${list.length}종 · 타입: ${g.types.map(esc).join(', ')})</small></h3><div>${list.map((s) => chip(s.id)).join('')}</div></section>`;
  }).join('');
  const rows = bases.map((s) => {
    const ok = breedCheck(s.id, s.id);
    const gs = eggGroupsOf(s.id).map((k) => (BREEDING.groups as Record<string, { name: string }>)[k]?.name ?? k);
    return `<tr class="${ok.ok ? '' : 'no'}"><td>${chip(s.id)}</td><td>${esc(s.type)}</td><td>${ok.ok ? gs.map(esc).join(' · ') || '-' : '—'}</td><td>${ok.ok ? '✅ 가능' : `❌ 불가 (${s.legend ? LEG[s.legend] ?? s.legend : '금지 종'})`}</td></tr>`;
  }).join('');
  const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>루미 교배 문서 (운영자)</title><style>
body{margin:0;font:14px/1.6 'Pretendard','Malgun Gothic',sans-serif;background:#fff8ee;color:#3a2a1a}
main{max-width:1080px;margin:0 auto;padding:24px 28px 80px}
h1{margin:0 0 6px;color:#a0522d}h2{border-left:5px solid #e8a04a;padding-left:10px;margin-top:30px}
h3{margin:18px 0 6px}h3 small{font-weight:400;color:#8a6a4a;font-size:12px}
.rule{background:#fff;border:2px solid #f0c890;border-radius:10px;padding:12px 16px}
.mon{display:inline-flex;align-items:center;gap:3px;background:#fff;border:1px solid #e8c8a0;border-radius:12px;padding:1px 8px 1px 2px;margin:2px;font-size:12.5px}
.mon img{width:22px;height:22px;image-rendering:pixelated}
table{border-collapse:collapse;width:100%;background:#fff}td,th{border:1px solid #ecd8bc;padding:4px 8px;font-size:13px;text-align:left}th{background:#fbe6c8}
tr.no{background:#fde8e8;color:#8a3a3a}
code{background:#f6ead8;padding:1px 5px;border-radius:4px}
</style></head><body><main>
<h1>🥚 루미 교배 문서</h1>
<div class="rule">
  <b>교배 규칙</b> — 데이터 파일 <code>shared/data/breeding.json</code> 을 고치면 게임과 이 문서에 바로 반영돼요.
  <ol>
    <li><b>같은 진화 계열</b>(진화 전 기본 종이 같음)이면 항상 교배 가능.</li>
    <li>아니면 두 루미의 <b>알 그룹</b>이 하나라도 겹쳐야 알이 생겨요. 알 그룹은 타입으로 정해지고, <code>groupOverride</code> 로 종마다 따로 정할 수 있어요.</li>
    <li><b>${BREEDING.banLegend.map((x) => LEG[x] ?? x).join(' · ')}</b> 루미와 <code>noBreed</code> 목록의 종은 교배 불가.</li>
    <li>태어나는 알은 첫 번째로 고른 루미의 <b>기본 종</b>. 부화장은 5장(불꽃 배지) 뒤 이장님 전화로 농장 집 오른편에 설치돼요. (알 최대 3개 · 300G · 80걸음)</li>
  </ol>
</div>
<h2>알 그룹별 교배 가능 종</h2>${groupHtml}
<h2>교배 불가 종 (${banned.length})</h2><div>${banned.map((s) => chip(s.id)).join('') || '없음'}</div>
<h2>전체 기본 종 표 (${bases.length})</h2>
<table><tr><th>루미</th><th>타입</th><th>알 그룹</th><th>교배</th></tr>${rows}</table>
</main></body></html>`;
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
  const w = window.open(url, '_blank');
  return !!w;
}
