// 휴대폰 › 나의 루미 상세 · 폴더블 와이드 6각형 수치 그래프 · 막대 수치표 · 능력치작 · 기술 · 도구 뷰 모듈
import { ITEMS, MOVES, SPECIES, TYPE_COLORS } from '@shared/data';
import { typeName } from '../i18n';
import { expToNext, maxPp, ppLeft, stats } from '@shared/sim/Battle';
import {
  ABILITIES,
  MAX_EV_PER_STAT,
  MAX_EV_TOTAL,
  MAX_IV,
  NATURES,
  SHINY_BASE_BONUS,
  STAT_KEYS,
  STAT_SHORT,
  baseStatTotal,
  baseStatsOf,
  ensureCreatureRpg,
  evTotalOf,
  ivGrade,
  learnableMovesOf,
  moveDamageClass,
  speciesAbilities,
} from '@shared/sim/lumiRpg';
import type { CreatureInst, PlayerState, StatBlock, StatKey } from '@shared/types';
import { lumiSheetUrl } from './LumiCoord';
import { iconStyle } from './UI';

export type LumiDetailTab = 'stats' | 'train' | 'moves' | 'held';

const esc = (s: string) => s.replace(/[<&>"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!);
const typeChip = (t: string) => `<span class="ph-chip" style="background:${TYPE_COLORS[t as keyof typeof TYPE_COLORS] ?? '#8a7aa8'}">${typeName(t)}</span>`;
const countInv = (p: PlayerState, id: string) => p.inventory.reduce((n, s) => n + (s.itemId === id ? s.quantity : 0), 0);

const HELPS: Record<string, string> = {
  farm: '아침마다 밭 6칸 물주기',
  fish: '희귀 물고기 ↑ · 물뿌리개 무료',
  mine: '광석 +1 · 곡괭이 에너지 절약',
  forage: '채집물 2배',
  energy: '도구 에너지 −1',
  exp: '경험치 +25%',
};

const DMG_BADGE: Record<'physical' | 'special' | 'status', { label: string; bg: string }> = {
  physical: { label: '⚔️물리', bg: '#d9534f' },
  special:  { label: '✨특수', bg: '#4a88e8' },
  status:   { label: '🛡️변화', bg: '#7d8a99' },
};

/** 포켓몬 스타일 6각형 레이더 수치 그래프 (SVG) — 시계 방향: HP → 공격 → 방어 → 스피드 → 특방 → 특공 */
const HEX_ORDER: StatKey[] = ['hp', 'atk', 'def', 'spd', 'spDef', 'spAtk'];

function renderHexRadarSvg(
  actual: { maxHp: number; atk: number; def: number; spAtk: number; spDef: number; spd: number },
  base: StatBlock,
  ivs: StatBlock,
  evs: StatBlock,
  nat: { up?: Exclude<StatKey, 'hp'>; down?: Exclude<StatKey, 'hp'> },
  shiny: boolean,
): string {
  const W = 286, H = 224, cx = 143, cy = 112, R = 68;
  const pt = (idx: number, ratio: number): [number, number] => {
    const a = -Math.PI / 2 + (idx * Math.PI) / 3;
    return [cx + Math.cos(a) * R * ratio, cy + Math.sin(a) * R * ratio];
  };
  const poly = (ratios: number[]) => ratios.map((r, i) => pt(i, r).map((v) => v.toFixed(1)).join(',')).join(' ');

  // 동심 육각형 가이드 (25% / 50% / 75% / 100%)
  const rings = [0.25, 0.5, 0.75, 1].map((r, ri) =>
    `<polygon points="${poly([r, r, r, r, r, r])}" fill="${ri === 3 ? 'rgba(255,248,230,0.65)' : 'none'}" stroke="${ri === 3 ? '#b58d58' : '#d9c095'}" stroke-width="${ri === 3 ? 1.5 : 1}"/>`,
  ).join('');
  const spokes = HEX_ORDER.map((_, i) => {
    const [x, y] = pt(i, 1);
    return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#d9c095" stroke-width="1"/>`;
  }).join('');

  // 1) 고정 종족치 비율 (종마다 정해진 기본 형태 · 최대 기준 185)
  const baseRatios = HEX_ORDER.map((k) => Math.max(0.14, Math.min(0.95, base[k] / 185)));
  // 2) 육성 능력치 비율 (고정 종족치 + IV + 노력치 투자/4 + 성격 → 원하는 2개 능력치에 노력치를 투자해야 외곽까지 성장!)
  const statRatios = HEX_ORDER.map((k) => {
    const natBoost = nat.up === k ? 1.1 : nat.down === k ? 0.9 : 1;
    const score = (base[k] + ivs[k] * 0.5 + evs[k] * 0.25) * natBoost;
    return Math.max(0.16, Math.min(1, score / 195));
  });
  // 3) 노력치(EV) 투자 비율 (개별 최대 252 · 총합 510 제한 → 최대 2개 능력치만 끝까지 채울 수 있음)
  const evRatios = HEX_ORDER.map((k) => Math.max(0.05, Math.min(1, evs[k] / MAX_EV_PER_STAT)));
  const hasEv = evTotalOf(evs) > 0;

  const statFill = shiny ? 'rgba(245,184,46,0.34)' : 'rgba(95,192,74,0.32)';
  const statStroke = shiny ? '#d98a12' : '#2f8a3e';

  const dots = statRatios.map((r, i) => {
    const [x, y] = pt(i, r);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="${statStroke}" stroke="#fff8ec" stroke-width="1.2"/>`;
  }).join('');

  // 꼭짓점 라벨 (능력치명 + 성격 화살표 + 실수치 + IV 등급)
  const labels = HEX_ORDER.map((k, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 3;
    const lx = cx + Math.cos(a) * (R + 26);
    const ly = cy + Math.sin(a) * (R + 20);
    const anchor = Math.abs(Math.cos(a)) < 0.2 ? 'middle' : Math.cos(a) > 0 ? 'start' : 'end';
    const val = k === 'hp' ? actual.maxHp : actual[k];
    const isUp = nat.up === k, isDown = nat.down === k;
    const col = isUp ? '#d9483b' : isDown ? '#3b78d9' : '#4a2f1a';
    const arr = isUp ? '▲' : isDown ? '▼' : '';
    const g = ivGrade(ivs[k]);
    return `<g text-anchor="${anchor}">
      <text x="${lx.toFixed(1)}" y="${(ly - 2).toFixed(1)}" font-size="10.5" font-weight="700" fill="${col}">${STAT_SHORT[k]}${arr} ${val}</text>
      <text x="${lx.toFixed(1)}" y="${(ly + 10).toFixed(1)}" font-size="9" font-weight="700" fill="${g.color}">종족 ${base[k]} · ${g.rank}</text>
    </g>`;
  }).join('');

  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:292px;height:auto;display:block;margin:0 auto">
    ${rings}${spokes}
    <polygon points="${poly(statRatios)}" fill="${statFill}" stroke="${statStroke}" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="${poly(baseRatios)}" fill="rgba(180,130,65,0.22)" stroke="#a66e2c" stroke-width="1.3" stroke-linejoin="round"/>
    ${hasEv ? `<polygon points="${poly(evRatios)}" fill="rgba(56,189,248,0.28)" stroke="#0284c7" stroke-width="1.6" stroke-dasharray="3 2" stroke-linejoin="round"/>` : ''}
    ${dots}
    ${labels}
  </svg>`;
}

export function renderLumiDetailView(
  me: PlayerState,
  c: CreatureInst,
  where: 'party' | 'box',
  idx: number,
  tab: LumiDetailTab,
  moveSlot: number,
  capStat: StatKey,
  wide = true,
): string {
  ensureCreatureRpg(c);
  const sp = SPECIES[c.species];
  if (!sp) return '<div class="ph-empty">루미 정보를 불러올 수 없어요.</div>';

  const st = stats(c);
  const base = baseStatsOf(c.species, !!c.shiny);
  const bst = baseStatTotal(c.species, !!c.shiny);
  const ivs = c.ivs!;
  const evs = c.evs!;
  const evSum = evTotalOf(evs);
  const nat = NATURES[c.nature ?? 'hardy'];
  const ab = ABILITIES[c.ability ?? 'adaptability'];
  const held = c.heldItem ? ITEMS[c.heldItem] : null;
  const vCount = STAT_KEYS.filter((k) => ivs[k] >= MAX_IV).length;

  const r = Math.max(0, Math.min(1, c.hp / st.maxHp));
  const nextExp = expToNext(c.level);
  const expPct = c.level >= 100 ? 100 : Math.max(0, Math.min(100, Math.round((c.exp / nextExp) * 100)));
  const sheetUrl = lumiSheetUrl(c.species, where === 'party' && idx === 0 ? me.lumiCoord : '');
  const shinyFilter = c.shiny ? 'filter:hue-rotate(38deg) saturate(1.3) drop-shadow(0 0 4px #ffd84a)' : '';
  const natHint = nat.up && nat.down ? `${STAT_SHORT[nat.up]}↑ ${STAT_SHORT[nat.down]}↓` : '균형형';

  const header = `<div class="ph-card ph-col lead" style="gap:6px;${c.shiny ? 'border-color:#e0a43a;background:linear-gradient(180deg,#fffdf2,#f9ebbd)' : ''}">
    <div class="ph-row" style="gap:10px">
      <span class="lumi-icon lumi-bounce" style="background-image:url(${sheetUrl});width:54px;height:54px;background-size:324px 54px;flex-shrink:0;${shinyFilter}"></span>
      <div class="flex-1 min-w-0">
        <div class="ph-row" style="gap:4px;flex-wrap:wrap">
          <b>${c.shiny ? '✨ ' : ''}${esc(sp.name)}</b>
          ${typeChip(sp.type)}
          ${c.shiny ? '<span class="ph-chip" style="background:#d99a1e">이로치</span>' : ''}
          ${vCount >= 3 ? `<span class="ph-chip" style="background:#7c4dff">${vCount}V</span>` : ''}
          <span class="ml-auto"><b>Lv.${c.level}</b></span>
        </div>
        <div class="ph-small" style="margin-top:2px">
          성격 <b>${esc(nat.name)}</b>(${natHint}) · 특성 <b>${esc(ab?.name ?? '-')}</b>
        </div>
        <div class="ph-small">
          지닌 도구: <b>${held ? esc(held.name) : '없음'}</b> · ${where === 'party' ? `파티 ${idx + 1}번` : `PC #${idx + 1}`}
        </div>
        <div class="ph-hp" style="margin-top:4px"><i style="width:${r * 100}%;background:${r > 0.5 ? '#5fc04a' : r > 0.2 ? '#f0c84a' : '#e0473b'}"></i></div>
        <div class="ph-row ph-small"><span>HP ${c.hp}/${st.maxHp}</span><span class="ml-auto">EXP ${c.level >= 100 ? 'MAX' : `${c.exp}/${nextExp}`}</span></div>
        <div class="ph-hp" style="height:4px;margin-top:2px;background:#2a3248"><i style="width:${expPct}%;background:#5aa8e8"></i></div>
      </div>
    </div>
    <div class="ph-acts" style="margin-top:2px;width:100%">
      <button data-insp-close class="ph-btn sm ghost">‹ 목록으로</button>
      <button data-lwide class="ph-btn sm ml-auto">${wide ? '📱 접기' : '📖 펼치기 (수치 그래프)'}</button>
    </div>
  </div>`;

  const tabs = `<div class="ph-tabs" style="margin:${wide ? '0 0 6px' : '6px 0'}">
    <button data-ltab="stats" class="${tab === 'stats' ? 'on' : ''}">📊 수치표</button>
    <button data-ltab="train" class="${tab === 'train' ? 'on' : ''}">💪 능력치작</button>
    <button data-ltab="moves" class="${tab === 'moves' ? 'on' : ''}">⚔️ 기술</button>
    <button data-ltab="held" class="${tab === 'held' ? 'on' : ''}">🎒 도구</button>
  </div>`;

  let body = '';
  if (tab === 'stats') {
    const statVal = (k: StatKey) => (k === 'hp' ? st.maxHp : st[k]);
    const barColor = (bVal: number) => (bVal >= 100 ? '#16a34a' : bVal >= 75 ? '#5fc04a' : bVal >= 55 ? '#eab308' : '#f97316');
    const rows = STAT_KEYS.map((k) => {
      const val = statVal(k);
      const bVal = base[k];
      const iv = ivs[k];
      const ev = evs[k];
      const g = ivGrade(iv);
      const isUp = nat.up === k;
      const isDown = nat.down === k;
      const lblColor = isUp ? '#d9483b' : isDown ? '#3b78d9' : '#4a2f1a';
      const arrow = isUp ? '▲' : isDown ? '▼' : '';
      const basePct = Math.min(100, Math.round((bVal / 150) * 100));
      const ivPct = Math.round((iv / MAX_IV) * 100);
      const evPct = Math.round((ev / MAX_EV_PER_STAT) * 100);
      return `<div style="padding:5px 0;border-bottom:1px dashed #e2cfa8">
        <div style="display:flex;align-items:center;gap:6px;font-size:11.5px;margin-bottom:3px">
          <b style="color:${lblColor};min-width:44px">${STAT_SHORT[k]}${arrow}</b>
          <b style="font-size:13px;min-width:28px;text-align:right">${val}</b>
          <div style="flex:1;height:8px;background:#e8dcc4;border-radius:4px;overflow:hidden" title="종족치 ${bVal}">
            <div style="width:${basePct}%;height:100%;background:${barColor(bVal)};border-radius:4px"></div>
          </div>
          <span class="ph-small" style="min-width:48px;text-align:right">종족 <b>${bVal}</b></span>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;padding-left:50px">
          <div style="display:flex;align-items:center;gap:4px">
            <span style="font-size:10px;font-weight:700;color:${g.color};min-width:44px">IV ${iv}(${g.rank})</span>
            <div style="flex:1;height:5px;background:#e8dcc4;border-radius:3px;overflow:hidden"><div style="width:${ivPct}%;height:100%;background:${g.color}"></div></div>
          </div>
          <div style="display:flex;align-items:center;gap:4px">
            <span class="ph-small" style="min-width:44px">EV ${ev}</span>
            <div style="flex:1;height:5px;background:#e8dcc4;border-radius:3px;overflow:hidden"><div style="width:${evPct}%;height:100%;background:#38bdf8"></div></div>
          </div>
        </div>
      </div>`;
    }).join('');
    const evo = sp.evolves ? `Lv.${sp.evolves.level} → ${SPECIES[sp.evolves.to]?.name ?? sp.evolves.to}` : '최종 단계';
    body = `<div class="ph-card ph-col" style="gap:3px;padding:8px 10px">
      <div class="ph-row" style="width:100%">
        <b>📊 6대 능력치 막대 그래프 표</b>
        <span class="ml-auto ph-small">종족치 합 <b>${bst}</b>${c.shiny ? ` (+${SHINY_BASE_BONUS * 6}✨)` : ''}</span>
      </div>
      <div style="width:100%">${rows}</div>
      <div class="ph-row ph-small" style="width:100%;margin-top:3px">
        <span>노력치(능력포인트) 합계</span>
        <b class="ml-auto">${evSum} / ${MAX_EV_TOTAL}</b>
      </div>
      <div class="ph-progress" style="margin:2px 0"><i style="width:${Math.round((evSum / MAX_EV_TOTAL) * 100)}%"></i><span>${evSum}/${MAX_EV_TOTAL}</span></div>
    </div>
    <div class="ph-card ph-col" style="gap:4px;padding:8px 10px;margin-top:6px">
      <div class="ph-small">🔮 <b>특성 [${esc(ab?.name ?? '-')}]</b>: ${esc(ab?.description ?? '')}</div>
      <div class="ph-small">✨ <b>진화:</b> ${esc(evo)} · 🌱 <b>농장 특기:</b> ${esc(HELPS[sp.helps] ?? '')}</div>
      <div class="ph-small" style="opacity:.85">${esc(sp.description)}</div>
    </div>`;
  } else if (tab === 'train') {
    const vitIds: [string, StatKey][] = [
      ['vit_hp', 'hp'], ['vit_atk', 'atk'], ['vit_def', 'def'],
      ['vit_spAtk', 'spAtk'], ['vit_spDef', 'spDef'], ['vit_spd', 'spd'],
    ];
    const vitHtml = vitIds.map(([id, sk]) => {
      const it = ITEMS[id]; if (!it) return '';
      const qty = countInv(me, id);
      const full = evs[sk] >= MAX_EV_PER_STAT || evSum >= MAX_EV_TOTAL;
      return `<button data-ltrain="${id}:${sk}" class="ph-card" style="padding:5px 7px;gap:6px;cursor:pointer;text-align:left;opacity:${qty > 0 && !full ? '1' : '.55'}" ${qty > 0 && !full ? '' : 'disabled'}>
        <span class="px-icon shrink-0" style="${iconStyle(it.icon, 24)}"></span>
        <div class="flex-1 min-w-0">
          <div style="font-size:11px;font-weight:700">${esc(it.name)} <span class="ph-small">(${STAT_SHORT[sk]}+10)</span></div>
          <div class="ph-small">EV ${evs[sk]}/252 · 보유 <b>${qty}</b></div>
        </div>
      </button>`;
    }).join('');

    const resetQty = countInv(me, 'berry_reset');
    const mintIds = ['mint_adamant', 'mint_modest', 'mint_jolly', 'mint_timid', 'mint_bold', 'mint_calm'];
    const mintHtml = mintIds.map((id) => {
      const it = ITEMS[id]; if (!it) return '';
      const qty = countInv(me, id);
      const same = c.nature === it.trainEffect?.nature;
      return `<button data-ltrain="${id}:" class="ph-btn sm ${qty > 0 && !same ? '' : 'ghost'}" ${qty > 0 && !same ? '' : 'disabled'} style="display:inline-flex;align-items:center;gap:4px">
        <span class="px-icon" style="${iconStyle(it.icon, 16)}"></span>${esc(it.name.replace(' 민트', ''))} (${qty})
      </button>`;
    }).join('');

    const silverQty = countInv(me, 'silver_cap');
    const goldQty = countInv(me, 'gold_cap');
    const capQty = countInv(me, 'ability_capsule');
    const abPool = speciesAbilities(c.species);
    const nextAb = abPool[(abPool.indexOf(c.ability ?? abPool[0]) + 1) % abPool.length];

    body = `<div class="ph-card ph-col" style="gap:5px;padding:7px 9px">
      <div class="ph-row" style="width:100%"><b>💪 노력치(능력포인트) 육성</b><span class="ml-auto ph-small">남은 포인트 <b>${MAX_EV_TOTAL - evSum}</b> (${evSum}/${MAX_EV_TOTAL})</span></div>
      <div class="ph-small" style="opacity:.85">종족치는 고정! 총 510(능력당 최대 252) 안에서 원하는 2개 능력치에 집중 투자해 보세요.</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;width:100%">${vitHtml}</div>
      <div class="ph-row" style="width:100%;margin-top:3px">
        <span class="ph-small">🍓 초기화 열매 (보유 ${resetQty})</span>
        <button data-ltrain="berry_reset:" class="ph-btn sm ghost ml-auto" ${resetQty > 0 && evSum > 0 ? '' : 'disabled'}>노력치 전체 초기화</button>
      </div>
    </div>
    <div class="ph-card ph-col" style="gap:5px;padding:7px 9px;margin-top:6px">
      <b>🌿 성격 민트 (현재: ${esc(nat.name)} · ${natHint})</b>
      <div class="ph-acts" style="flex-wrap:wrap">${mintHtml}</div>
    </div>
    <div class="ph-card ph-col" style="gap:5px;padding:7px 9px;margin-top:6px">
      <b>👑 대단한 특훈 (개체치 IV → 31) & 💊 특성 변경</b>
      <div class="ph-acts" style="flex-wrap:wrap;gap:4px">
        ${STAT_KEYS.map((k) => `<button data-lcapstat="${k}" class="ph-btn sm ${capStat === k ? '' : 'ghost'}">${STAT_SHORT[k]} ${ivs[k]}</button>`).join('')}
      </div>
      <div class="ph-acts" style="flex-wrap:wrap;margin-top:2px">
        <button data-ltrain="silver_cap:${capStat}" class="ph-btn sm" ${silverQty > 0 && ivs[capStat] < MAX_IV ? '' : 'disabled'}>👑 은빛 왕관 [${STAT_SHORT[capStat]}→31] (${silverQty})</button>
        <button data-ltrain="gold_cap:" class="ph-btn sm" ${goldQty > 0 && vCount < 6 ? '' : 'disabled'}>👑 금빛 왕관 [6V] (${goldQty})</button>
        <button data-ltrain="ability_capsule:" class="ph-btn sm ghost" ${capQty > 0 && abPool.length > 1 ? '' : 'disabled'}>💊 특성 캡슐 → ${esc(ABILITIES[nextAb]?.name ?? nextAb)} (${capQty})</button>
      </div>
      <div class="ph-small">영양제·왕관·민트·캡슐은 마을 루미 마트에서 사거나 작업대에서 제작할 수 있어요!</div>
    </div>`;
  } else if (tab === 'moves') {
    const curHtml = c.moves.map((mid, mi) => {
      const m = MOVES[mid]; if (!m) return '';
      const pp = ppLeft(c, mi), mp = maxPp(mid);
      const dc = moveDamageClass(m);
      const db = DMG_BADGE[dc];
      const picked = moveSlot === mi;
      return `<div data-lmvslot="${mi}" class="ph-move" style="cursor:pointer;${picked ? 'outline:2px solid #e0a43a;background:#fff8df' : ''}">
        <div class="ph-row" style="gap:4px;flex-wrap:wrap">
          <b>${mi + 1}. ${esc(m.name)}</b>
          ${typeChip(m.type)}
          <span class="ph-chip" style="background:${db.bg}">${db.label}</span>
          <span class="ph-small">${m.power ? `위력 ${m.power}` : '변화'} · 명중 ${m.accuracy}</span>
          <span class="ml-auto ph-small">PP ${pp}/${mp}</span>
        </div>
        ${m.description ? `<div class="ph-small" style="opacity:.82">${esc(m.description)}</div>` : ''}
      </div>`;
    }).join('');

    const pool = learnableMovesOf(c).filter((mid) => !c.moves.includes(mid));
    const relearnHtml = pool.length
      ? pool.map((mid) => {
          const m = MOVES[mid];
          const dc = moveDamageClass(m);
          const db = DMG_BADGE[dc];
          return `<div class="ph-card" style="padding:5px 8px;gap:6px">
            <div class="flex-1 min-w-0">
              <div class="ph-row" style="gap:4px;flex-wrap:wrap"><b>${esc(m.name)}</b>${typeChip(m.type)}<span class="ph-chip" style="background:${db.bg}">${db.label}</span><span class="ph-small">${m.power ? `위력 ${m.power}` : '변화'}</span></div>
              ${m.description ? `<div class="ph-small">${esc(m.description)}</div>` : ''}
            </div>
            <button data-llearn="${mid}" class="ph-btn sm">${c.moves.length < 4 ? '배우기' : `${moveSlot + 1}번 교체`}</button>
          </div>`;
        }).join('')
      : '<div class="ph-small" style="padding:4px 0">현재 레벨에서 추가로 떠올릴 수 있는 기술이 없어요.</div>';

    body = `<div class="ph-sec" style="margin-top:0">배운 기술 (${c.moves.length}/4 · 클릭해서 교체 칸 선택)</div>
      <div class="ph-moves">${curHtml}</div>
      <div class="ph-sec" style="margin-top:8px">📖 기술 떠올리기 (Lv.${c.level} 이하)</div>
      <div class="ph-list">${relearnHtml}</div>`;
  } else {
    const ownedHeld = me.inventory.filter((s) => s.itemId && s.quantity > 0 && ITEMS[s.itemId]?.type === 'held');
    const curHeldHtml = held
      ? `<div class="ph-card lead" style="padding:7px 9px;gap:8px">
          <span class="px-icon shrink-0" style="${iconStyle(held.icon, 32)}"></span>
          <div class="flex-1 min-w-0"><b>${esc(held.name)}</b><div class="ph-small">${esc(held.description)}</div></div>
          <button data-lheld="" class="ph-btn sm ghost">해제</button>
        </div>`
      : '<div class="ph-card" style="padding:7px 9px"><span class="ph-small">현재 지니고 있는 도구가 없어요. 아래에서 장착해 보세요!</span></div>';

    const listHtml = ownedHeld.length
      ? ownedHeld.map((s) => {
          const it = ITEMS[s.itemId!]!;
          const eq = c.heldItem === it.id;
          return `<div class="ph-card" style="padding:6px 8px;gap:8px">
            <span class="px-icon shrink-0" style="${iconStyle(it.icon, 28)}"></span>
            <div class="flex-1 min-w-0">
              <div class="ph-row"><b>${esc(it.name)}</b><span class="ml-auto ph-small">보유 ${s.quantity}</span></div>
              <div class="ph-small" style="line-height:1.3">${esc(it.description)}</div>
            </div>
            ${eq ? '<span class="ph-ok">장착 중</span>' : `<button data-lheld="${it.id}" class="ph-btn sm">장착</button>`}
          </div>`;
        }).join('')
      : '<div class="ph-empty" style="padding:14px">보유한 지닌 도구가 없어요.<br>마을 루미 마트(학습장치·파워시리즈·구애도구·먹다남은음식 등)에서 구매하거나 작업대에서 제작해 보세요!</div>';

    body = `<div class="ph-sec" style="margin-top:0">현재 지닌 도구</div>${curHeldHtml}
      <div class="ph-sec" style="margin-top:8px">가방 속 지닌 도구 (${ownedHeld.length}종)</div>
      <div class="ph-list">${listHtml}</div>`;
  }

  if (!wide) {
    return `${header}${tabs}${body}`;
  }

  // 폴더블 와이드 2분할 레이아웃: 왼쪽 = 프로필 + 6각형 레이더 그래프 / 오른쪽 = 수치 막대표 · 능력치작 · 기술 · 도구
  const radarCard = `<div class="ph-card ph-col" style="padding:8px 8px 6px;gap:4px;margin-top:6px">
    <div class="ph-row" style="width:100%">
      <b>⬡ 6각형 능력치 그래프</b>
      <span class="ml-auto ph-small">종족치 <b>${bst}</b>${c.shiny ? ` (+${SHINY_BASE_BONUS * 6}✨)` : ''}</span>
    </div>
    ${renderHexRadarSvg(st, base, ivs, evs, nat, !!c.shiny)}
    <div style="display:flex;justify-content:center;flex-wrap:wrap;gap:8px;font-size:10px;color:#6e4c2e;width:100%">
      <span><b style="color:#a66e2c">■</b> 고정 종족치</span>
      <span><b style="color:${c.shiny ? '#d98a12' : '#2f8a3e'}">■</b> 육성 능력치</span>
      <span><b style="color:#0284c7">■</b> 노력치(EV ${evSum}/510)</span>
      <span><b style="color:#d9483b">▲</b>/<b style="color:#3b78d9">▼</b> 성격</span>
    </div>
  </div>`;

  return `<div style="display:grid;grid-template-columns:308px 1fr;gap:10px;align-items:start">
    <div style="min-width:0">${header}${radarCard}</div>
    <div style="min-width:0">${tabs}${body}</div>
  </div>`;
}
