// 관리자 전용 · 루미 도감 & 야생 출현표 (휴대폰 › 관리자 › 📖 출현 도감)
//  - 루미 도감(기본): 깔끔하게 루미들만 그리드로 나열 → 클릭 시 상세 정보 + 진화 단계 트리 + 종족치 + 기술 + 출현 위치 표시
//  - 지역별 / 단계별 탭도 함께 제공
import { DEX_ORDER, ENCOUNTERS, MOVES, REGION_MAPS, SPECIES, TYPE_COLORS, dexLabel } from '@shared/data';
import { baseStatTotal, baseStatsOf, STAT_KEYS, STAT_SHORT } from '@shared/sim/lumiRpg';
import { DEBUT, poolChance, progressionPool } from '@shared/sim/wildPool';
import { sfx } from '../audio/Sfx';

type Range = [string, number, number, number];
type When = '낮' | '밤' | '낚시';
interface Row { map: string; when: When; id: string; lo: number; hi: number; pct: number }

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const mapName = (m: string) => REGION_MAPS[m]?.name ?? m;
const mapTier = (m: string) => REGION_MAPS[m]?.tier ?? 0;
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

/** 특정 루미의 전체 진화 사슬 계산 (1단계 → 2단계 → 3단계) */
function evolutionChainOf(id: string): { id: string; level?: number }[] {
  let root = id;
  const seen = new Set<string>();
  while (!seen.has(root)) {
    seen.add(root);
    const prev = Object.values(SPECIES).find((s) => s.evolves?.to === root);
    if (!prev) break;
    root = prev.id;
  }
  const chain: { id: string; level?: number }[] = [{ id: root }];
  let cur = SPECIES[root];
  const visited = new Set<string>([root]);
  while (cur?.evolves?.to && SPECIES[cur.evolves.to] && !visited.has(cur.evolves.to)) {
    visited.add(cur.evolves.to);
    chain.push({ id: cur.evolves.to, level: cur.evolves.level });
    cur = SPECIES[cur.evolves.to];
  }
  return chain;
}

function lumiIcon(id: string, px = 48) {
  return `<span class="sd-ico" style="width:${px}px;height:${px}px;background-image:url(assets/lumi/${id}.png);background-size:${px * 6}px ${px}px"></span>`;
}
function typeTag(id: string) {
  const t = SPECIES[id]?.type ?? '';
  return `<span class="sd-type" style="background:${(TYPE_COLORS as Record<string, string>)[t] ?? '#888'}">${esc(t)}</span>`;
}
function lumiChip(id: string, extra: string) {
  const sp = SPECIES[id];
  return `<button type="button" class="sd-chip" data-open-lumi="${id}" title="${esc(`${dexLabel(id)} ${sp?.name ?? id} · ${sp?.type ?? ''}`)}">${lumiIcon(id, 24)}<b>${esc(sp?.name ?? id)}</b>${extra}</button>`;
}

let open: HTMLElement | null = null;

export function openAdminSpawnDex(isAdmin: boolean) {
  if (!isAdmin) return;
  if (open) { open.remove(); open = null; }
  const all = tables();
  const rows = all.flatMap(rowsOf);
  const SOLARIS_EXTRA_SET = new Set(['coralin', 'coralking', 'sakurabi', 'sakurfox', 'amethy', 'amethgolem', 'solcub', 'solsphinx', 'aurabear', 'auratitan', 'skydrake', 'celestdrake', 'coralia', 'sakuraya', 'amethion', 'eclipsa', 'aurorion', 'solarion', 'proto_alpha', 'proto_venom', 'proto_mecha', 'nyx_aether', 'harmony_celest', 'blossomoth', 'prismcrab', 'sunfalcon', 'abyssray', 'aurorawolf', 'starowl']);
  const isSolarisLumi = (id: string) => id.startsWith('sol_') || SOLARIS_EXTRA_SET.has(id);
  const state = { tab: 'lumi' as 'lumi' | 'map' | 'tier', region: 'all' as 'all' | 'lumina' | 'solaris', q: '', tier: 0, type: '', sim: 1, selectedId: null as string | null };

  const el = document.createElement('div');
  el.className = 'sd-root';
  const allTypes = [...new Set(DEX_ORDER.map((s) => s.type))];
  el.innerHTML = `<style>
    .sd-root { position: fixed; inset: 0; z-index: 99990; background: #14141cf5; color: #eef0f6; display: flex; flex-direction: column; font-family: inherit; pointer-events: auto; }
    .sd-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 12px 16px; background: #1e1e2a; border-bottom: 2px solid #3a3a4e; }
    .sd-head h1 { margin: 0 8px 0 0; font-size: 18px; font-weight: 800; }
    .sd-tab, .sd-x { border: 1px solid #4a4a60; background: #2a2a38; color: #eef0f6; padding: 5px 12px; border-radius: 8px; font-size: 13px; font-weight: 700; cursor: pointer; }
    .sd-tab.on { background: #6a4ab8; border-color: #8a6ad8; }
    .sd-x { margin-left: auto; background: #5a2a32; }
    .sd-head input, .sd-head select { background: #10101a; color: #eef0f6; border: 1px solid #4a4a60; border-radius: 8px; padding: 5px 10px; font-size: 13px; }
    .sd-body { flex: 1; overflow: auto; padding: 14px 16px 40px; }
    .sd-note { font-size: 12px; color: #a8acc0; margin-bottom: 12px; line-height: 1.5; }
    .sd-dex-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap: 10px; }
    .sd-dex-tile { position: relative; background: #1d1d2b; border: 1px solid #32324a; border-radius: 12px; padding: 10px 6px 8px; display: flex; flex-direction: column; align-items: center; gap: 4px; cursor: pointer; color: inherit; transition: transform .12s ease, border-color .12s ease, background .12s ease; }
    .sd-dex-tile:hover { transform: translateY(-2px); border-color: #8a6ad8; background: #252538; }
    .sd-dex-tile.leg { border-color: #9b6dff; background: linear-gradient(180deg,#251d3a,#1b172c); }
    .sd-dex-tile .no { position: absolute; top: 5px; left: 7px; font-size: 10px; color: #8c90a8; font-family: ui-monospace, monospace; }
    .sd-dex-tile .evo-dot { position: absolute; top: 5px; right: 7px; font-size: 10px; color: #ffe58a; }
    .sd-dex-tile .nm { font-size: 12.5px; font-weight: 700; text-align: center; }
    .sd-tierh { font-size: 15px; font-weight: 800; margin: 18px 0 8px; padding: 6px 10px; background: #26263a; border-left: 4px solid #8a6ad8; border-radius: 6px; }
    .sd-tierh span { font-size: 12px; font-weight: 600; color: #b8bcd0; margin-left: 8px; }
    .sd-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: 10px; }
    .sd-card { background: #1e1e2a; border: 1px solid #34344a; border-radius: 10px; padding: 10px 12px; }
    .sd-card h3 { margin: 0 0 6px; font-size: 14px; display: flex; gap: 6px; align-items: baseline; }
    .sd-card h3 small { font-size: 11px; color: #9a9eb4; font-weight: 600; }
    .sd-sec { font-size: 11px; font-weight: 800; color: #c8b0ff; margin: 6px 0 3px; }
    .sd-list { display: flex; flex-wrap: wrap; gap: 4px; }
    .sd-chip { display: inline-flex; align-items: center; gap: 4px; background: #2a2a3a; color: #eef0f6; border: 1px solid #3a3a52; border-radius: 6px; padding: 2px 6px 2px 2px; font-size: 12px; cursor: pointer; }
    .sd-chip:hover { border-color: #8a6ad8; background: #34344c; }
    .sd-chip b { font-weight: 700; }
    .sd-chip i { font-style: normal; color: #9ad0ff; }
    .sd-chip u { text-decoration: none; color: #a8acc0; font-size: 11px; }
    .sd-chip.pool { background: #2c2440; }
    .sd-ico { display: inline-block; image-rendering: pixelated; background-repeat: no-repeat; flex-shrink: 0; }
    .sd-type { font-size: 10px; font-weight: 800; color: #fff; padding: 1px 6px; border-radius: 5px; }
    .sd-empty { color: #8a8ea4; font-size: 12px; }
    .sd-modal-bg { position: fixed; inset: 0; z-index: 99995; background: rgba(6,6,14,0.72); display: flex; align-items: center; justify-content: center; padding: 16px; }
    .sd-modal { width: min(640px, 96vw); max-height: 88vh; overflow: auto; background: #1b1b28; border: 2px solid #5e4b8b; border-radius: 14px; padding: 16px 18px; box-shadow: 0 18px 50px rgba(0,0,0,0.65); }
    .sd-mhead { display: flex; align-items: center; gap: 14px; padding-bottom: 12px; border-bottom: 1px solid #32324c; }
    .sd-mhead .close-btn { margin-left: auto; border: 1px solid #5a3a44; background: #4a2430; color: #fff; border-radius: 8px; padding: 5px 10px; cursor: pointer; font-weight: 700; }
    .sd-cry-btn { border: 1px solid #4a4a6a; background: #2a2a42; color: #fff; border-radius: 7px; padding: 4px 9px; font-size: 12px; cursor: pointer; }
    .sd-cry-btn:hover { background: #3e3e62; }
    .sd-evo-chain { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; padding: 10px; background: #141422; border-radius: 10px; border: 1px solid #2e2e46; margin-top: 8px; }
    .sd-evo-node { display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 6px 10px; border-radius: 9px; background: #222234; border: 1px solid #3a3a58; color: inherit; cursor: pointer; min-width: 82px; }
    .sd-evo-node.cur { border-color: #ffe58a; background: #2d2642; }
    .sd-evo-arrow { font-size: 11px; color: #9ad0ff; font-weight: 700; text-align: center; }
    .sd-stat-row { display: grid; grid-template-columns: 54px 36px 1fr; align-items: center; gap: 8px; font-size: 12px; margin: 3px 0; }
    .sd-stat-bar { height: 8px; background: #2b2b3e; border-radius: 4px; overflow: hidden; }
    .sd-stat-bar i { display: block; height: 100%; border-radius: 4px; }
    .sd-mv-list { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
    .sd-mv { font-size: 11.5px; background: #252538; border: 1px solid #3a3a54; border-radius: 6px; padding: 3px 7px; display: inline-flex; align-items: center; gap: 4px; }
  </style>
  <div class="sd-head">
    <h1>📖 관리자 루미 도감</h1>
    <button class="sd-tab" data-tab="lumi">🐾 루미 도감 (${DEX_ORDER.length})</button>
    <button class="sd-tab" data-tab="map">🗺️ 지역별 출현</button>
    <button class="sd-tab" data-tab="tier">📈 단계별</button>
    <select data-region><option value="all">전체 대륙 (${DEX_ORDER.length})</option><option value="lumina">🗺️ 루미나 본토 (${DEX_ORDER.filter((s) => !isSolarisLumi(s.id)).length})</option><option value="solaris">⛵ 솔라리스 군도 (${DEX_ORDER.filter((s) => isSolarisLumi(s.id)).length})</option></select>
    <input data-q placeholder="루미 · 지역 검색" style="width:160px">
    <select data-type><option value="">전체 속성</option>${allTypes.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join('')}</select>
    <select data-tier><option value="0">모든 단계</option>${Array.from({ length: 18 }, (_, i) => i + 1).map((t) => `<option value="${t}">단계 ${t}${t >= 10 ? ' (솔라리스)' : ''}</option>`).join('')}</select>
    <label data-simwrap style="font-size:12px;color:#c8ccdc">진행도 풀: <select data-sim>${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((t) => `<option value="${t}">단계 ${t} (배지 ${t - 1} · Lv.${tierLevel(t)}+)</option>`).join('')}</select></label>
    <button class="sd-x" data-close>✕ 닫기 (Esc)</button>
  </div>
  <div class="sd-body" data-body></div>
  <div data-modal></div>`;

  const body = el.querySelector<HTMLElement>('[data-body]')!;
  const modalHost = el.querySelector<HTMLElement>('[data-modal]')!;
  const simWrap = el.querySelector<HTMLElement>('[data-simwrap]')!;

  const match = (id: string, map?: string) => {
    const sp = SPECIES[id];
    if (state.region === 'lumina' && isSolarisLumi(id)) return false;
    if (state.region === 'solaris' && !isSolarisLumi(id)) return false;
    if (state.type && sp?.type !== state.type) return false;
    const q = state.q.trim().toLowerCase(); if (!q) return true;
    return (sp?.name ?? '').toLowerCase().includes(q) || id.includes(q) || (sp?.type ?? '').includes(q) || (!!map && (mapName(map).toLowerCase().includes(q) || map.includes(q)));
  };

  const townsOf = (t: number) => Object.entries(REGION_MAPS).filter(([, m]) => m.kind === 'town' && m.tier === t).map(([, m]) => m.name.split(' · ')[0]);

  const lumiGridView = () => {
    const list = DEX_ORDER.filter((sp) => match(sp.id) && (!state.tier || DEBUT[sp.id] === state.tier));
    if (!list.length) return '<div class="sd-empty">검색 결과가 없어요.</div>';
    return `<div class="sd-note">루미 카드를 클릭하면 <b>상세 정보 · 진화 단계 · 6대 종족치 · 습득 기술 · 출현 지역 · 울음소리</b>를 한눈에 볼 수 있어요.</div>
      <div class="sd-dex-grid">${list.map((sp) => {
        const chain = evolutionChainOf(sp.id);
        const stageIdx = chain.findIndex((c) => c.id === sp.id) + 1;
        const evoMark = sp.legend ? (sp.legend === 'myth' ? '❖' : '★') : chain.length > 1 ? `${stageIdx}/${chain.length}` : '';
        return `<button type="button" class="sd-dex-tile ${sp.legend ? 'leg' : ''}" data-open-lumi="${sp.id}">
          <span class="no">${dexLabel(sp.id)}</span>
          ${evoMark ? `<span class="evo-dot" title="진화 단계">${evoMark}</span>` : ''}
          ${lumiIcon(sp.id, 56)}
          <span class="nm">${esc(sp.name)}</span>
          ${typeTag(sp.id)}
        </button>`;
      }).join('')}</div>`;
  };

  const renderModal = () => {
    const id = state.selectedId;
    if (!id || !SPECIES[id]) { modalHost.innerHTML = ''; return; }
    const sp = SPECIES[id];
    const chain = evolutionChainOf(id);
    const base = baseStatsOf(id, false);
    const bst = baseStatTotal(id, false);
    const where = rows.filter((r) => r.id === id);
    const evoHtml = chain.length > 1
      ? chain.map((node, idx) => {
          const nsp = SPECIES[node.id];
          const arrow = idx > 0 ? `<div class="sd-evo-arrow">──▶<br/>Lv.${node.level}</div>` : '';
          return `${arrow}<button type="button" class="sd-evo-node ${node.id === id ? 'cur' : ''}" data-open-lumi="${node.id}">
            ${lumiIcon(node.id, 44)}
            <b style="font-size:12px">${esc(nsp?.name ?? node.id)}</b>
            <span style="font-size:10px;color:#a8acc0">${idx + 1}단계</span>
          </button>`;
        }).join('')
      : `<div class="sd-empty">단일 개체 (진화 없음)</div>`;

    const statBars = STAT_KEYS.map((k) => {
      const v = base[k];
      const pct = Math.min(100, Math.round((v / 145) * 100));
      const col = v >= 100 ? '#4ade80' : v >= 75 ? '#60a5fa' : v >= 55 ? '#facc15' : '#fb923c';
      return `<div class="sd-stat-row">
        <span>${STAT_SHORT[k]}</span><b>${v}</b>
        <div class="sd-stat-bar"><i style="width:${pct}%;background:${col}"></i></div>
      </div>`;
    }).join('');

    const movesHtml = sp.learnset.map(([lv, mid]) => {
      const mv = MOVES[mid];
      if (!mv) return '';
      return `<span class="sd-mv"><small style="color:#9ad0ff">Lv.${lv}</small><b>${esc(mv.name)}</b><span class="sd-type" style="background:${(TYPE_COLORS as Record<string, string>)[mv.type] ?? '#777'}">${esc(mv.type)}</span><small style="color:#a8acc0">${mv.power || '변화'}</small></span>`;
    }).join('');

    const whereHtml = sp.legend
      ? `<div class="sd-note">${sp.legend === 'myth' ? '환상 루미 — 스토리 · 특별 이벤트 전용 (1마리 보유 제한)' : sp.legend === 'semi' ? '준전설 루미 — 안개 숲의 미로 / 어둠의 동굴 탈출 미로 끝방 (이로치 2배 · 1마리 보유 제한)' : '전설 루미 — 마을 사이드 스토리 · 미궁 · 전용 제단 (1마리 보유 제한)'}</div>`
      : where.length
        ? `<div class="sd-list">${where.map((r) => `<span class="sd-mv">📍 ${esc(mapName(r.map).split(' · ')[0])} · ${r.when} · Lv.${r.lo}~${r.hi} (${r.pct.toFixed(1)}%)</span>`).join('')}</div>`
        : `<div class="sd-empty">야생 고정 출현표 없음 (진화 · 스타팅 · 진행도 풀 등장)</div>`;

    modalHost.innerHTML = `<div class="sd-modal-bg" data-mbg>
      <div class="sd-modal">
        <div class="sd-mhead">
          ${lumiIcon(id, 72)}
          <div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span style="color:#9a9eb4;font-family:ui-monospace,monospace">${dexLabel(id)}</span>
              <b style="font-size:20px">${esc(sp.name)}</b>
              ${typeTag(id)}
              ${sp.legend ? `<span class="sd-type" style="background:${sp.legend === 'myth' ? '#d0547a' : sp.legend === 'semi' ? '#0e7490' : '#6a4ab8'}">${sp.legend === 'myth' ? '환상' : sp.legend === 'semi' ? '준전설' : '전설'}</span>` : ''}
            </div>
            <div style="font-size:12px;color:#b8bcd0;margin-top:3px">${esc(sp.kind)} · 포획률 ${Math.round(sp.catchRate * 100)}% · 첫 출현 단계 ${DEBUT[id] ?? '—'}</div>
            <div style="display:flex;gap:6px;margin-top:6px">
              <button type="button" class="sd-cry-btn" data-cry="${id}">🔊 울음소리</button>
              <button type="button" class="sd-cry-btn" data-cry="${id}" data-faint>😵 기절음</button>
            </div>
          </div>
          <button type="button" class="close-btn" data-mclose>✕ 닫기</button>
        </div>
        <p style="font-size:13px;line-height:1.55;color:#d8dce8;margin:10px 0">${esc(sp.description)}</p>
        <div class="sd-sec">✨ 진화 단계</div>
        <div class="sd-evo-chain">${evoHtml}</div>
        <div class="sd-sec" style="margin-top:12px">📊 6대 종족치 (합계 BST ${bst})</div>
        <div>${statBars}</div>
        <div class="sd-sec" style="margin-top:12px">⚔️ 습득 기술</div>
        <div class="sd-mv-list">${movesHtml}</div>
        <div class="sd-sec" style="margin-top:12px">🗺️ 출현 지역</div>
        ${whereHtml}
      </div>
    </div>`;
  };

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
          ? `<div class="sd-sec">✨ 진행도 풀 — 단계 ${sim}에서 조우의 ${Math.round(chance * 100)}%</div><div class="sd-list">${pool.sort((a, b) => b[3] - a[3]).map(([id, lo, hi, w]) => `<button type="button" class="sd-chip pool" data-open-lumi="${id}">${lumiIcon(id, 24)}<b>${esc(SPECIES[id]?.name ?? id)}</b><i>Lv.${lo}~${hi}</i><u>${((w / psum) * 100).toFixed(1)}%</u></button>`).join('')}</div>`
          : '';
        const m = REGION_MAPS[t.map];
        return `<div class="sd-card"><h3>${esc(mapName(t.map))}<small>${esc(t.map)} · ${m?.kind ?? '?'} · ${m?.biome ?? '?'}</small></h3>${sec('낮')}${sec('밤')}${sec('낚시')}${poolHtml}</div>`;
      }).join('');
      if (!cards) return '';
      const towns = townsOf(tier);
      return `<div class="sd-tierh">단계 ${tier}<span>${towns.length ? `마을: ${towns.map(esc).join(' · ')}` : ''}</span></div><div class="sd-grid">${cards}</div>`;
    }).join('');
    return `<div class="sd-note">각 루미 칩을 클릭해도 상세 정보와 진화 단계를 바로 확인할 수 있어요.</div>${html || '<div class="sd-empty">검색 결과가 없어요.</div>'}`;
  };

  const tierView = () => {
    const tiers = Array.from({ length: 18 }, (_, i) => i + 1).filter((t) => !state.tier || t === state.tier);
    return `<div class="sd-note">단계 = max(배지 수 + 1, 파티 최고 레벨 ÷ 7 + 1). 루미를 클릭하면 상세 정보·진화 트리가 열립니다.</div>
      ${tiers.map((t) => {
        const ids = DEX_ORDER.filter((sp) => DEBUT[sp.id] === t && match(sp.id)).map((sp) => sp.id);
        const towns = townsOf(t);
        const native = rows.filter((r) => mapTier(r.map) === t);
        const lv = native.length ? `Lv.${Math.min(...native.map((r) => r.lo))}~${Math.max(...native.map((r) => r.hi))}` : '—';
        return `<div class="sd-tierh">단계 ${t}<span>배지 ${t - 1}개 또는 Lv.${tierLevel(t)}+ · ${towns.length ? `마을 ${towns.map(esc).join(' · ')} · ` : ''}야생 ${lv}</span></div>
          <div class="sd-list">${ids.map((id) => {
            const where = rows.filter((r) => r.id === id);
            const best = where.sort((a, b) => a.lo - b.lo)[0];
            return lumiChip(id, best ? `<i>Lv.${best.lo}~${best.hi}</i>` : '');
          }).join('') || '<span class="sd-empty">없음</span>'}</div>`;
      }).join('')}`;
  };

  const render = () => {
    el.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === state.tab));
    simWrap.style.display = state.tab === 'map' ? '' : 'none';
    body.innerHTML = state.tab === 'lumi' ? lumiGridView() : state.tab === 'map' ? mapView() : tierView();
  };
  const close = () => { el.remove(); open = null; };

  el.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => { b.onclick = () => { state.tab = b.dataset.tab as typeof state.tab; body.scrollTop = 0; render(); }; });
  el.querySelector<HTMLSelectElement>('[data-region]')!.onchange = (e) => { state.region = (e.target as HTMLSelectElement).value as typeof state.region; render(); };
  el.querySelector<HTMLInputElement>('[data-q]')!.oninput = (e) => { state.q = (e.target as HTMLInputElement).value; render(); };
  el.querySelector<HTMLSelectElement>('[data-type]')!.onchange = (e) => { state.type = (e.target as HTMLSelectElement).value; render(); };
  el.querySelector<HTMLSelectElement>('[data-tier]')!.onchange = (e) => { state.tier = Number((e.target as HTMLSelectElement).value); render(); };
  el.querySelector<HTMLSelectElement>('[data-sim]')!.onchange = (e) => { state.sim = Number((e.target as HTMLSelectElement).value); render(); };
  el.querySelector<HTMLButtonElement>('[data-close]')!.onclick = close;

  el.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const cryBtn = target.closest<HTMLButtonElement>('[data-cry]');
    if (cryBtn) { sfx.cry(cryBtn.dataset.cry!, cryBtn.hasAttribute('data-faint')); return; }
    if (target.closest('[data-mclose]') || target.hasAttribute('data-mbg')) { state.selectedId = null; renderModal(); return; }
    const lumiBtn = target.closest<HTMLElement>('[data-open-lumi]');
    if (lumiBtn) { sfx.play('tap'); state.selectedId = lumiBtn.dataset.openLumi!; renderModal(); }
  });

  el.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      if (state.selectedId) { state.selectedId = null; renderModal(); }
      else close();
    }
  });
  el.tabIndex = -1;

  document.body.appendChild(el);
  open = el;
  render();
  el.focus();
}
