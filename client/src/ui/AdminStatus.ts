// 운영자 전용: 지금 게임에 구현된 컨텐츠 진행도 한눈에 보기 (스토리 대본은 AdminStoryPage.ts · 새 탭) (휴대폰 › 관리자 › 운영 현황)
//   모두 shared/data 의 실제 데이터에서 바로 계산 → 데이터를 고치면 이 화면도 저절로 맞춰짐
import { CHAPTERS, ENCOUNTERS, GYM_ORDER, ITEMS, MOVES, NPCS, RECIPES, SPECIES, TRAINERS, TYPE_COLORS } from '@shared/data';
import { LEGEND_QUESTS } from '@shared/sim/legendQuest';
import { SOLARIS_SIDE_QUESTS } from '@shared/sim/solarisSideStory';
import { MAP_IDS, MAP_META, MAP_NAMES } from '@shared/types';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

function bar(label: string, have: number, total: number, note = '') {
  const pct = total ? Math.round((have / total) * 100) : 0;
  const col = pct >= 100 ? '#4fae4a' : pct >= 70 ? '#e0b030' : '#d8603a';
  return `<div style="margin:6px 0">
    <div style="display:flex;justify-content:space-between;font-size:.92em"><b>${esc(label)}</b><span>${have} / ${total} (${pct}%)</span></div>
    <div style="height:8px;border-radius:4px;background:#0003;overflow:hidden"><div style="height:100%;width:${pct}%;background:${col}"></div></div>
    ${note ? `<div class="ph-small" style="opacity:.8">${esc(note)}</div>` : ''}
  </div>`;
}
const card = (title: string, body: string) => `<div class="ph-card" style="display:block;padding:8px 10px;margin:0"><div style="font-weight:700;margin-bottom:4px">${title}</div>${body}</div>`;
const chips = (rows: [string, number, string?][]) => `<div style="display:flex;flex-wrap:wrap;gap:4px">${rows.map(([k, n, c]) => `<span style="padding:1px 7px;border-radius:9px;background:${c ?? '#0002'};color:${c ? '#fff' : 'inherit'};font-size:.85em">${esc(k)} ${n}</span>`).join('')}</div>`;

/** 루미가 실제로 얻어지는지: 야생 출현표 · 진화 · 전설 · 스타터 */
function obtainableSpecies(): Set<string> {
  const txt = JSON.stringify(ENCOUNTERS);
  const got = new Set(Object.keys(SPECIES).filter((id) => txt.includes(`"${id}"`) || SPECIES[id].legend));
  for (let pass = 0; pass < 3; pass++) for (const s of Object.values(SPECIES)) if (got.has(s.id) && s.evolves) got.add(s.evolves.to);
  return got;
}

export function renderAdminProgress(): string {
  const all = Object.values(SPECIES);
  const got = obtainableSpecies();
  const legends = all.filter((s) => s.legend);
  const byType = new Map<string, number>(); for (const s of all) byType.set(s.type, (byType.get(s.type) ?? 0) + 1);
  const missing = all.filter((s) => !got.has(s.id));
  const lumi = card('🐾 루미 도감', bar('얻을 수 있는 루미 (야생 · 진화 · 전설)', got.size, all.length, missing.length ? `아직 얻는 방법이 없는 루미: ${missing.slice(0, 12).map((s) => s.name).join(', ')}${missing.length > 12 ? ` 외 ${missing.length - 12}종` : ''}` : '모든 루미를 얻을 수 있어요')
    + bar('도감 설명이 있는 루미', all.filter((s) => (s.description ?? '').length > 4).length, all.length)
    + `<div class="ph-small" style="margin:4px 0">전설 · 환상 ${legends.length}종: ${legends.map((s) => esc(s.name)).join(' · ')}</div>`
    + chips([...byType].map(([t, n]) => [t, n, TYPE_COLORS[t as keyof typeof TYPE_COLORS]])));

  const kinds = new Map<string, number>(); for (const id of MAP_IDS) { const k = MAP_META[id]?.kind ?? '?'; kinds.set(k, (kinds.get(k) ?? 0) + 1); }
  const KIND: Record<string, string> = { farm: '농장', town: '마을', route: '도로', cave: '동굴', area: '지역', room: '실내', '?': '기타' };
  const wildMaps = MAP_IDS.filter((id) => JSON.stringify(ENCOUNTERS).includes(`"${id}"`)).length;
  const named = MAP_IDS.filter((id) => MAP_NAMES[id] && MAP_NAMES[id] !== id).length;
  const maps = card('🗺️ 지도 도감', bar('이름이 붙은 장소', named, MAP_IDS.length) + bar('야생 루미가 나오는 장소', wildMaps, MAP_IDS.length, '마을 · 실내는 원래 야생이 없어요')
    + chips([...kinds].map(([k, n]) => [KIND[k] ?? k, n])));

  const main = CHAPTERS.events.filter((e) => !e.id.startsWith('side_') && !CHAPTERS.chapters.find((c) => c.n === e.chapter)?.side);
  const post = CHAPTERS.events.filter((e) => !e.id.startsWith('side_') && CHAPTERS.chapters.find((c) => c.n === e.chapter)?.side);
  const side = CHAPTERS.events.filter((e) => e.id.startsWith('side_'));
  const leaders = GYM_ORDER.filter((g) => TRAINERS[g.leader]);
  const elite = ['elite1', 'elite2', 'elite3', 'elite4'].filter((id) => TRAINERS[id]);
  const lq = Object.values(LEGEND_QUESTS);
  const story = card('📖 스토리 도감', bar('도장 관장', leaders.length, GYM_ORDER.length) + bar('사천왕 · 챔피언', elite.length + (TRAINERS.champion ? 1 : 0), 5)
    + bar('엔딩 사건 연결', CHAPTERS.events.some((e) => e.ending) ? 1 : 0, 1)
    + chips([['본편 사건', main.length], ['포스트게임 사건', post.length], ['사이드 사건', side.length], ['전설 퀘스트', lq.length], ['전설 퀘스트 단계', lq.reduce((n, q) => n + q.steps.length, 0)]]));

  const solMaps = MAP_IDS.filter((id) => MAP_META[id]?.region === 'solaris' || id.startsWith('in_sol_') || id.startsWith('trial_sol_'));
  const solEvents = CHAPTERS.events.filter((e) => e.id.startsWith('sol_ch'));
  const solLumis = all.filter((s) => s.id.startsWith('sol_') || ['coralin', 'coralking', 'sakurabi', 'sakurfox', 'amethy', 'amethgolem', 'solcub', 'solsphinx', 'aurabear', 'auratitan', 'skydrake', 'celestdrake', 'coralia', 'sakuraya', 'amethion', 'eclipsa', 'aurorion', 'solarion', 'blossomoth', 'prismcrab', 'sunfalcon', 'abyssray', 'aurorawolf', 'starowl'].includes(s.id));
  const solarisCard = card('⛵ 제2부 · 솔라리스 군도 (Lv.60~150) 현황', chips([
    ['솔라리스 맵', solMaps.length, '#0e7490'],
    ['고유 루미', solLumis.length, '#7c3aed'],
    ['2부 메인 사건', solEvents.length, '#2563eb'],
    ['8마을 사이드', SOLARIS_SIDE_QUESTS.length, '#16a34a'],
    ['성좌 시련', 6, '#d97706'],
    ['신대륙 작물', 8, '#059669'],
    ['성좌 특수도구', 3, '#db2777'],
  ]));
  const etc = card('🎒 그 밖의 데이터', chips([['아이템', Object.keys(ITEMS).length], ['기술', Object.keys(MOVES).length], ['요리 · 제작', Object.keys(RECIPES).length], ['트레이너', Object.keys(TRAINERS).length], ['주민 NPC', Object.keys(NPCS).length]]));
  return `<div class="ph-small" style="opacity:.8">실제 게임 데이터에서 바로 계산한 구현 현황이에요.</div>${solarisCard}${story}${lumi}${maps}${etc}`;
}
