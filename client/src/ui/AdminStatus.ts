// 운영자 전용: 지금 게임에 구현된 컨텐츠 진행도 · 스토리 흐름 한눈에 보기 (휴대폰 › 관리자 › 운영 현황)
//   모두 shared/data 의 실제 데이터에서 바로 계산 → 데이터를 고치면 이 화면도 저절로 맞춰짐
import { CHAPTERS, ENCOUNTERS, GYM_ORDER, ITEMS, MOVES, NPCS, RECIPES, SPECIES, TRAINERS, TYPE_COLORS } from '@shared/data';
import { LEGEND_QUESTS } from '@shared/sim/legendQuest';
import { MAP_IDS, MAP_META, MAP_NAMES } from '@shared/types';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const mapName = (id: string) => MAP_NAMES[id] ?? id;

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

  const etc = card('🎒 그 밖의 데이터', chips([['아이템', Object.keys(ITEMS).length], ['기술', Object.keys(MOVES).length], ['요리 · 제작', Object.keys(RECIPES).length], ['트레이너', Object.keys(TRAINERS).length], ['주민 NPC', Object.keys(NPCS).length]]));
  return `<div class="ph-small" style="opacity:.8">실제 게임 데이터에서 바로 계산한 구현 현황이에요.</div>${story}${lumi}${maps}${etc}`;
}

export function renderAdminStory(): string {
  const lv = (team?: [string, number][]) => (team?.length ? `Lv.${Math.max(...team.map((t) => t[1]))}` : '');
  const cast = (id?: string) => (id ? CHAPTERS.cast[id]?.name ?? (id === 'rival' ? '라이벌' : id) : '');
  const needTxt = (n: string[]) => n.map((k) => k.startsWith('caught:') ? `${SPECIES[k.slice(7)]?.name ?? k} 포획` : k.startsWith('!') ? `${k.slice(1)} 아님` : TRAINERS[k] ? `${TRAINERS[k].name} 승리` : ITEMS[k] ? ITEMS[k].name : k).join(' · ');
  const flow = ['프롤로그 (집 → 연구소 · 파트너 선택 · 라이벌 첫 승부)',
    ...GYM_ORDER.slice(0, 7).map((g, i) => `${i + 1}번째 도장 — ${mapName(g.town)} ${TRAINERS[g.leader]?.name ?? g.leader}`)];
  const chapters = CHAPTERS.chapters.map((c) => {
    const evs = CHAPTERS.events.filter((e) => e.chapter === c.n);
    const tag = c.side ? (c.title.startsWith('포스트게임') ? '<span style="color:#e0b030">포스트게임</span>' : '<span style="color:#7aa8e0">사이드</span>') : '<span style="color:#4fae4a">본편</span>';
    const rows = evs.map((e) => {
      const first = e.scene[0] ? `${cast(e.scene[0][0])}: “${e.scene[0][1]}”` : '';
      const battle = e.battle ? ` ⚔️ ${esc(cast(e.battle.cast))} ${lv(e.battle.team as [string, number][])}` : '';
      return `<li style="margin:4px 0"><b>${esc(e.id)}</b>${e.ending ? ' 🎬<b style="color:#ff8ab0">엔딩</b>' : ''} · 📍${esc(mapName(e.map))}${battle}
        ${e.needs.length ? `<div class="ph-small">조건: ${esc(needTxt(e.needs))}</div>` : ''}
        ${e.gate ? `<div class="ph-small">🚧 이 사건 전까지 ${esc(mapName(e.gate.map))} 막힘</div>` : ''}
        <div class="ph-small" style="opacity:.8">${esc(first.slice(0, 90))}${first.length > 90 ? '…' : ''}</div></li>`;
    }).join('');
    return card(`${esc(c.title)} ${tag}`, `<ul style="margin:0;padding-left:16px">${rows || '<li class="ph-small">사건 없음</li>'}</ul>`);
  }).join('');
  const lq = Object.values(LEGEND_QUESTS).map((q) => `<li>${q.icon ?? ''} <b>${esc(q.title)}</b> — ${esc(SPECIES[q.species]?.name ?? q.species)} Lv.${q.level} · ${q.steps.length}단계 · 시작: 배지 ${q.need?.badges ?? 0}개</li>`).join('');
  const post = card('🏆 엔딩 뒤 (포스트게임)', `<ul style="margin:0;padding-left:16px">
    <li>8번째 관장 천문 → 20번 도로 라이벌 → 루미 리그 사천왕 ${['elite1', 'elite2', 'elite3', 'elite4'].map((id) => esc(TRAINERS[id]?.name ?? '?')).join(' · ')} → 챔피언 ${esc(TRAINERS.champion?.name ?? '?')}</li>
    <li>강해진 관장 8명 재대결 (최종 진화 6마리 · Lv.60~74 · 관장마다 하루 한 번)</li>
    <li>도감 완성 → 루미 마스터 재대결 · 별의 요람 스텔라 · 네 개의 탑 · 제네시스</li></ul>`);
  return `<div class="ph-small" style="opacity:.8">운영자 전용 · chapters.json 에서 바로 그린 스토리 흐름이에요.</div>
    ${card('🧭 본편 큰 흐름', `<ol style="margin:0;padding-left:18px">${flow.map((f) => `<li>${esc(f)}</li>`).join('')}<li>별마루산 별의 제단 — 성간단 총수 흑야 격파 → 전설 별무리 포획 = <b>본편 엔딩</b></li></ol>`)}
    ${post}${chapters}${card('🌟 전설 루미 사이드 퀘스트', `<ul style="margin:0;padding-left:16px">${lq}</ul>`)}`;
}
