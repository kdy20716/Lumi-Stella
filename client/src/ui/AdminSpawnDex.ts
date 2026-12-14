// 관리자 전용 · 야생 루미 출현 도감 (휴대폰 › 관리자 › 📖 출현 도감)
//  - 지역별: 맵마다 낮 · 밤 풀숲, 낚시 출현표 (Lv 범위 · 확률) + 진행도 풀 미리보기 (가상 단계 선택)
//  - 단계 · 레벨별: 단계 1~9 가 열리는 조건(배지 수 · 파티 최고 레벨)과 그 단계에서 새로 풀리는 루미
//  - 루미별: 도감 번호 순으로 어디서 · 몇 레벨로 나오는지 (전설 · 환상은 맨 뒤)
// 데이터는 모두 shared/data (encounters.json · region.json) 와 shared/sim/wildPool.ts 에서 계산 — 하드코딩 없음
import { DEX_ORDER, ENCOUNTERS, REGION_MAPS, SPECIES, TYPE_COLORS, dexLabel } from '@shared/data';
import { DEBUT, poolChance, progressionPool } from '@shared/sim/wildPool';
import { sfx } from '../audio/Sfx';

type Range = [string, number, number, number];
type When = '낮' | '밤' | '낚시';
interface Row { map: string; when: When; id: string; lo: number; hi: number; pct: number }

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const mapName = (m: string) => REGION_MAPS[m]?.name ?? m;
const mapTier = (m: string) => REGION_MAPS[m]?.tier ?? 0;
/** 단계 t 가 열리는 파티 최고 레벨 (wildPool.unlockedTier 와 같은 식) */
const tierLevel = (t: number) => 7 * (t - 1);

function tables(): { map: string; day: Range[]; night: Range[]; fish: Range[] }[] {
  const maps = new Set([...Object.keys(ENCOUNTERS.grass), ...Object.keys(ENCOUNTERS.fish).filter((m) => ENCOUNTERS.fish[m]?.lumi?.length)]);
  const order = Object.keys(REGION_MAPS);
  return [...maps]
    .map((map) => ({
      map,
      day: (ENCOUNTERS.grass[map]?.day ?? []) as Range[],
      night: (ENCOUNTERS.grass[map]?.night ?? []) as Range[],
      fish: (ENCOUNTERS.fish[map]?.lumi ?? []) as Range[],
    }))
    .sort((a, b) => mapTier(a.map) - mapTier(b.map) || order.indexOf(a.map) - order.indexOf(b.map));
}

function rowsOf(t: ReturnType<typeof tables>[number]): Row[] {
  const out: Row[] = [];
  for (const [when, list] of [['낮', t.day], ['밤', t.night], ['낚시', t.fish]] as [When, Range[]][]) {
    const sum = list.reduce((a, r) => a + r[3], 0) || 1;
    for (const [id, lo, hi, w] of list) out.push({ map: t.map, when, id, lo, hi, pct: (w / sum) * 100 });
  }
  return out;
}

function lumiIcon(id: string, px = 28) {
  return `<span class="sd-ico" style="width:${px}px;height:${px}px;background-image:url(assets/lumi/${id}.png);background-size:${px * 6}px ${px}px"></span>`;
}
function typeTag(id: string) {
  const t = SPECIES[id]?.type ?? '';
  return `<span class="sd-type" style="background:${(TYPE_COLORS as Record<string, string>)[t] ?? '#888'}">${esc(t)}</span>`;
}
function lumiChip(id: string, extra: string) {
  const sp = SPECIES[id];
  return `<span class="sd-chip" title="${esc(`${dexLabel(id)} ${sp?.name ?? id} · ${sp?.type ?? ''}`)}">${lumiIcon(id, 24)}<b>${esc(sp?.name ?? id)}</b>${extra}</span>`;
}

let open: HTMLElement | null = null;

export function openAdminSpawnDex(isAdmin: boolean) {
  if (!isAdmin) return;          // 관리자만
  if (open) { open.remove(); open = null; }
  const all = tables();
  const rows = all.flatMap(rowsOf);
  const state = { tab: 'map' as 'map' | 'tier' | 'lumi', q: '', tier: 0, sim: 1 };

  const el = document.createElement('div');
  el.className = 'sd-root';
  el.innerHTML = `<style>
    .sd-root { position: fixed; inset: 0; z-index: 9000; background: #14141cf2; color: #eef0f6; display: flex; flex-direction: column; font-family: inherit; pointer-events: auto; }
    .sd-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 12px 16px; background: #1e1e2a; border-bottom: 2px solid #3a3a4e; }
    .sd-head h1 { margin: 0 8px 0 0; font-size: 18px; font-weight: 800; }
    .sd-tab, .sd-x { border: 1px solid #4a4a60; background: #2a2a38; color: #eef0f6; padding: 5px 12px; border-radius: 8px; font-size: 13px; font-weight: 700; cursor: pointer; }
    .sd-tab.on { background: #6a4ab8; border-color: #8a6ad8; }
    .sd-x { margin-left: auto; background: #5a2a32; }
    .sd-head input, .sd-head select { background: #10101a; color: #eef0f6; border: 1px solid #4a4a60; border-radius: 8px; padding: 5px 10px; font-size: 13px; }
    .sd-body { flex: 1; overflow: auto; padding: 14px 16px 40px; }
    .sd-note { font-size: 12px; color: #a8acc0; margin-bottom: 10px; line-height: 1.5; }
    .sd-tierh { font-size: 15px; font-weight: 800; margin: 18px 0 8px; padding: 6px 10px; background: #26263a; border-left: 4px solid #8a6ad8; border-radius: 6px; }
    .sd-tierh span { font-size: 12px; font-weight: 600; color: #b8bcd0; margin-left: 8px; }
    .sd-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: 10px; }
    .sd-card { background: #1e1e2a; border: 1px solid #34344a; border-radius: 10px; padding: 10px 12px; }
    .sd-card h3 { margin: 0 0 6px; font-size: 14px; display: flex; gap: 6px; align-items: baseline; }
    .sd-card h3 small { font-size: 11px; color: #9a9eb4; font-weight: 600; }
    .sd-sec { font-size: 11px; font-weight: 800; color: #c8b0ff; margin: 6px 0 3px; }
    .sd-list { display: flex; flex-wrap: wrap; gap: 4px; }
    .sd-chip { display: inline-flex; align-items: center; gap: 4px; background: #2a2a3a; border-radius: 6px; padding: 2px 6px 2px 2px; font-size: 12px; }
    .sd-chip b { font-weight: 700; }
    .sd-chip i { font-style: normal; color: #9ad0ff; }
    .sd-chip u { text-decoration: none; color: #a8acc0; font-size: 11px; }
    .sd-chip.pool { background: #2c2440; }
    .sd-ico { display: inline-block; image-rendering: pixelated; background-repeat: no-repeat; flex-shrink: 0; }
    .sd-type { font-size: 10px; font-weight: 800; color: #fff; padding: 0 5px; border-radius: 4px; }
    table.sd-t { width: 100%; border-collapse: collapse; font-size: 12px; }
    .sd-t th, .sd-t td { border-bottom: 1px solid #2e2e40; padding: 4px 6px; text-align: left; vertical-align: middle; }
    .sd-t th { color: #a8acc0; font-weight: 700; position: sticky; top: 0; background: #1a1a24; }
    .sd-t td.no { font-family: ui-monospace, monospace; color: #9a9eb4; }
    .sd-t td.cry { white-space: nowrap; }
    .sd-t td.cry button { border: 0; border-radius: 6px; background: #2e2e44; color: #fff; padding: 2px 6px; margin-right: 3px; cursor: pointer; font-size: 13px; }
    .sd-t td.cry button:hover { background: #4a4a6a; }
    .sd-t td.cry button:active { transform: scale(0.92); }
    .sd-t tr.leg td { background: #241c38; }
    .sd-empty { color: #8a8ea4; font-size: 12px; }
  </style>
  <div class="sd-head">
    <h1>🛡️ 야생 루미 출현 도감 <small style="font-size:12px;color:#a8acc0">관리자 전용</small></h1>
    <button class="sd-tab" data-tab="map">🗺️ 지역별</button>
    <button class="sd-tab" data-tab="tier">📈 단계 · 레벨별</button>
    <button class="sd-tab" data-tab="lumi">🐾 루미별 (도감 번호)</button>
    <input data-q placeholder="루미 · 지역 이름 검색" style="width:180px">
    <select data-tier><option value="0">모든 단계</option>${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((t) => `<option value="${t}">단계 ${t}</option>`).join('')}</select>
    <label style="font-size:12px;color:#c8ccdc">진행도 풀 미리보기: <select data-sim>${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((t) => `<option value="${t}">단계 ${t} (배지 ${t - 1} · Lv.${tierLevel(t)}+)</option>`).join('')}</select></label>
    <button class="sd-x" data-close>✕ 닫기 (Esc)</button>
  </div>
  <div class="sd-body" data-body></div>`;

  const body = el.querySelector<HTMLElement>('[data-body]')!;
  const match = (id: string, map?: string) => {
    const q = state.q.trim().toLowerCase(); if (!q) return true;
    const sp = SPECIES[id];
    return (sp?.name ?? '').toLowerCase().includes(q) || id.includes(q) || (!!map && (mapName(map).toLowerCase().includes(q) || map.includes(q)));
  };

  const townsOf = (t: number) => Object.entries(REGION_MAPS).filter(([, m]) => m.kind === 'town' && m.tier === t).map(([, m]) => m.name.split(' · ')[0]);

  const mapView = () => {
    const sim = state.sim;
    const fake = { badges: Array.from({ length: sim - 1 }, (_, i) => `b${i}`), party: [], caught: [] as string[] };
    const tiers = [...new Set(all.map((t) => mapTier(t.map)))].filter((t) => !state.tier || t === state.tier);
    const html = tiers.map((tier) => {
      const cards = all.filter((t) => mapTier(t.map) === tier).filter((t) => rowsOf(t).some((r) => match(r.id, t.map))).map((t) => {
        const rs = rowsOf(t);
        const sec = (when: When) => {
          const list = rs.filter((r) => r.when === when);
          return list.length ? `<div class="sd-sec">${when === '낮' ? '☀️ 낮 풀숲' : when === '밤' ? '🌙 밤 풀숲' : '🎣 낚시'}</div><div class="sd-list">${list.map((r) => lumiChip(r.id, `<i>Lv.${r.lo}${r.hi !== r.lo ? `~${r.hi}` : ''}</i><u>${r.pct.toFixed(r.pct < 10 ? 1 : 0)}%</u>`)).join('')}</div>` : '';
        };
        const base = t.day.length ? t.day : t.night.length ? t.night : t.fish;
        const pool = progressionPool(fake, base);
        const psum = pool.reduce((a, r) => a + r[3], 0) || 1;
        const chance = poolChance(sim, tier);
        const poolHtml = pool.length
          ? `<div class="sd-sec">✨ 진행도 풀 — 단계 ${sim}에서 조우의 ${Math.round(chance * 100)}% (유인 향수 +20%p)</div><div class="sd-list">${pool.sort((a, b) => b[3] - a[3]).map(([id, lo, hi, w]) => `<span class="sd-chip pool">${lumiIcon(id, 24)}<b>${esc(SPECIES[id]?.name ?? id)}</b><i>Lv.${lo}~${hi}</i><u>${((w / psum) * 100).toFixed(1)}%</u></span>`).join('')}</div>`
          : `<div class="sd-sec">✨ 진행도 풀</div><div class="sd-empty">단계 ${sim}에서는 추가로 섞이는 루미가 없어요.</div>`;
        const m = REGION_MAPS[t.map];
        return `<div class="sd-card"><h3>${esc(mapName(t.map))}<small>${esc(t.map)} · ${m?.kind ?? '?'} · ${m?.biome ?? '?'}</small></h3>${sec('낮')}${sec('밤')}${sec('낚시')}${poolHtml}</div>`;
      }).join('');
      if (!cards) return '';
      const towns = townsOf(tier);
      return `<div class="sd-tierh">단계 ${tier}<span>${towns.length ? `마을: ${towns.map(esc).join(' · ')}` : ''} · 배지 ${tier - 1}개 또는 파티 최고 Lv.${tierLevel(tier)} 이상이면 이 단계 루미가 다른 지역에도 섞여 나옴</span></div><div class="sd-grid">${cards}</div>`;
    }).join('');
    return `<div class="sd-note">맵 원래 출현표(낮 · 밤 풀숲 · 낚시)와 확률은 <b>encounters.json · region.json</b> 그대로예요. 「진행도 풀」은 플레이어가 연 단계에 따라 원래 표 대신 일정 확률로 뽑히는 후보예요 (위에서 가상 단계를 바꿔 볼 수 있어요). 동굴 · 밤에는 밤 표를 써요.</div>${html || '<div class="sd-empty">검색 결과가 없어요.</div>'}`;
  };

  const tierView = () => {
    const tiers = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((t) => !state.tier || t === state.tier);
    return `<div class="sd-note">단계 = max(배지 수 + 1, 파티 최고 레벨 ÷ 7 + 1), 최대 9. 단계가 열리면 그 단계에 처음 나오는(debut) 루미가 모든 지역의 진행도 풀에 들어가요. 진화형은 진화 레벨 이상인 지역에서만 섞여요.</div>
      ${tiers.map((t) => {
        const ids = DEX_ORDER.filter((sp) => DEBUT[sp.id] === t && match(sp.id)).map((sp) => sp.id);
        const towns = townsOf(t);
        const native = rows.filter((r) => mapTier(r.map) === t);
        const lv = native.length ? `Lv.${Math.min(...native.map((r) => r.lo))}~${Math.max(...native.map((r) => r.hi))}` : '—';
        return `<div class="sd-tierh">단계 ${t}<span>배지 ${t - 1}개 또는 파티 최고 Lv.${tierLevel(t)}+ · ${towns.length ? `마을 ${towns.map(esc).join(' · ')} · ` : ''}이 단계 지역 야생 ${lv}</span></div>
          <div class="sd-list">${ids.map((id) => {
            const where = rows.filter((r) => r.id === id);
            const best = where.sort((a, b) => a.lo - b.lo)[0];
            return lumiChip(id, best ? `<i>Lv.${best.lo}~${best.hi}</i><u>${esc(mapName(best.map).split(' · ')[0])} ${best.when}${where.length > 1 ? ` 외 ${where.length - 1}곳` : ''}</u>` : '<u>진화로만 · 진행도 풀</u>');
          }).join('') || '<span class="sd-empty">새로 풀리는 루미 없음</span>'}</div>`;
      }).join('')}`;
  };

  const lumiView = () => {
    const list = DEX_ORDER.filter((sp) => match(sp.id) && (!state.tier || DEBUT[sp.id] === state.tier));
    return `<div class="sd-note">도감 번호 순 (전설 · 환상은 맨 뒤). 🔊 울음소리 · 😵 기절할 때 울음소리를 바로 들어 볼 수 있어요. 「출현」은 원래 출현표 기준이에요. 표에 없는 진화형은 진화 레벨 이상에서 진행도 풀로 섞여 나와요.</div>
      <table class="sd-t"><thead><tr><th>No.</th><th></th><th>이름</th><th>타입</th><th>울음</th><th>첫 단계</th><th>출현 (지역 · 시간 · Lv · 확률)</th></tr></thead><tbody>
      ${list.map((sp) => {
        const where = rows.filter((r) => r.id === sp.id);
        const evo = Object.values(SPECIES).find((s) => s.evolves?.to === sp.id);
        const how = sp.legend ? (sp.legend === 'myth' ? '환상 — 야생 출현 없음 (특별 이벤트)' : '전설 — 야생 출현 없음 (스토리 · 이벤트)')
          : where.length ? where.map((r) => `${esc(mapName(r.map).split(' · ')[0])}<u style="color:#9a9eb4"> ${r.when} Lv.${r.lo}~${r.hi} · ${r.pct.toFixed(1)}%</u>`).join('<br>')
          : evo ? `${esc(evo.name)} Lv.${evo.evolves!.level} 진화 · 진행도 풀` : '스타팅 · 선물';
        return `<tr class="${sp.legend ? 'leg' : ''}"><td class="no">${dexLabel(sp.id)}</td><td>${lumiIcon(sp.id, 28)}</td><td><b>${esc(sp.name)}</b>${sp.legend ? ` <span class="sd-type" style="background:${sp.legend === 'myth' ? '#d0547a' : '#6a4ab8'}">${sp.legend === 'myth' ? '환상' : '전설'}</span>` : ''}</td><td>${typeTag(sp.id)}</td><td class="cry"><button data-cry="${sp.id}" title="울음소리 듣기">🔊</button><button data-cry="${sp.id}" data-faint title="기절할 때 울음소리">😵</button></td><td>${DEBUT[sp.id] ?? '—'}</td><td>${how}</td></tr>`;
      }).join('')}</tbody></table>`;
  };

  const render = () => {
    el.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === state.tab));
    body.innerHTML = state.tab === 'map' ? mapView() : state.tab === 'tier' ? tierView() : lumiView();
  };
  const close = () => { el.remove(); open = null; };

  el.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => { b.onclick = () => { state.tab = b.dataset.tab as typeof state.tab; body.scrollTop = 0; render(); }; });
  el.querySelector<HTMLInputElement>('[data-q]')!.oninput = (e) => { state.q = (e.target as HTMLInputElement).value; render(); };
  el.querySelector<HTMLSelectElement>('[data-tier]')!.onchange = (e) => { state.tier = Number((e.target as HTMLSelectElement).value); render(); };
  el.querySelector<HTMLSelectElement>('[data-sim]')!.onchange = (e) => { state.sim = Number((e.target as HTMLSelectElement).value); render(); };
  el.querySelector<HTMLButtonElement>('[data-close]')!.onclick = close;
  // 루미별 표: 🔊 · 😵 버튼으로 배틀과 같은 울음소리 미리듣기
  body.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-cry]');
    if (b) sfx.cry(b.dataset.cry!, b.hasAttribute('data-faint'));
  });
  // 게임 단축키로 새지 않게 (검색창 입력 등)
  el.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });
  el.tabIndex = -1;

  document.body.appendChild(el);
  open = el;
  render();
  el.focus();
}
