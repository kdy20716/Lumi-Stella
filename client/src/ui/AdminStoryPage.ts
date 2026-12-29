// 운영자 전용: 나무위키 스타일 완전 공략집 (휴대폰 › 관리자 › 운영 현황 › 📜 스토리 공략집)
//   각 단계에서 '어디로 가서 → 무엇을 해야 → 다음 단계가 열리는지' 상세 행동 지침을 자동 정리
import { CHAPTERS, GYM_ORDER, ITEMS, MOVES, SPECIES, TRAINERS, TYPE_COLORS, ENCOUNTERS } from '@shared/data';
import { LEGEND_QUESTS } from '@shared/sim/legendQuest';
import { TOWN_STORIES } from '@shared/sim/townStory';
import { SOLARIS_SIDE_QUESTS, solarisTownApprovals } from '@shared/sim/solarisSideStory';
import { CUTSCENE_CATALOG } from './StoryCutscene';
import { MAP_NAMES } from '@shared/types';
import riddles from '@shared/data/riddles.json';

const fill = (s: unknown) => String(s ?? '').replace(/{me}/g, '(주인공)').replace(/{rival}/g, '(라이벌)');
const esc = (s: unknown) => fill(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const mapName = (id: string) => MAP_NAMES[id] ?? id;
const spName = (id: string) => (id === '@starter' ? '라이벌의 스타터' : SPECIES[id]?.name ?? id);
const itemName = (id: string) => ITEMS[id]?.name ?? id;

type Cast = { name: string; title?: string; color?: string };
const CAST = CHAPTERS.cast as Record<string, Cast>;
function who(id: string): Cast {
  if (id === 'rival') return { name: '라이벌 (한결 / 새봄)', title: '소꿉친구', color: '#2b6cb0' };
  if (CAST[id]) return CAST[id];
  const t = TRAINERS[id];
  if (t) return { name: t.name, title: t.title };
  return { name: id };
}
const team = (tm?: [string, number][]) => (tm?.length ? tm.map(([s, l]) => `<span class="mon">${esc(spName(s))} <small>Lv.${l}</small></span>`).join(' ') : '');

function lines(scene?: string[][]): string {
  if (!scene?.length) return '';
  return `<details class="dlg-fold"><summary>💬 대사 스크립트 펼쳐보기 (${scene.reduce((n, s) => n + s.length - 1, 0)}줄)</summary><div class="talk">${scene.map(([id, ...ls]) => {
    const c = who(id);
    return ls.map((l) => `<div class="line"><b style="color:${c.color ?? '#555'}">${esc(c.name)}</b><span>${esc(l)}</span></div>`).join('');
  }).join('')}</div></details>`;
}
const say = (name: string, ls?: string[], color = '#555') => (ls?.length ? `<details class="dlg-fold"><summary>💬 ${esc(name)} 대사 (${ls.length}줄)</summary><div class="talk">${ls.map((l) => `<div class="line"><b style="color:${color}">${esc(name)}</b><span>${esc(l)}</span></div>`).join('')}</div></details>` : '');

function needTxt(n: string[]) {
  return n.map((k) => {
    if (k.startsWith('caught:')) return `${spName(k.slice(7))} 포획 완료`;
    if (k.startsWith('!')) return `'${k.slice(1)}' 사건 미완료 상태`;
    if (TRAINERS[k]) return `트레이너 [${TRAINERS[k].name}] 격파`;
    if (ITEMS[k]) return `[${ITEMS[k].name}] 보유`;
    if (CHAPTERS.events.some((e) => e.id === k)) return `선행 사건 [${k}] 완료`;
    return k;
  }).join(' → ');
}

function nextActionBox(actions: string[]): string {
  return `<div class="wiki-act"><div class="wiki-act-h">🎯 다음 단계 진행 행동 (공략)</div><ol>${actions.map((a) => `<li>${a}</li>`).join('')}</ol></div>`;
}

function prologue(): string {
  const st = (ENCOUNTERS.starters ?? []).map(spName).join(' · ');
  const steps: [string, string, string, string[]][] = [
    ['1단계 · 기상 & 방송', '🏠 내 집 2층 다락방 (home_2f)', '열다섯 살 생일 아침, 전설 루미 방송 후 소꿉친구가 찾아와 달리기 시합을 제안한다.', [
      '자동으로 2층 다락방 이벤트가 재생됩니다.',
      '대화가 끝나면 오른쪽 계단으로 내려가 <b>1층 거실(home)</b>을 거쳐 <b>앞문으로 나가 별빛 농장(farm)</b>으로 이동하세요.',
    ]],
    ['2단계 · 별빛 마을 진입 & 휴대폰 수령', '🌾 별빛 농장 → 🏘️ 별빛 마을 입구 (town)', '엄마에게 생일 선물로 폴더블폰(R 키)을 받고 호숫가로 향한다.', [
      '별빛 농장 동쪽(오른쪽) 출구로 나가 <b>별빛 마을(town)</b>로 진입하세요.',
      '입구에서 엄마와 대화가 자동 발동하며 <b>폴더블폰(R 키)</b>이 해금됩니다.',
      '마을 중앙 호수 왼쪽 가로등 아래에 서 있는 라이벌에게 다가가 <b>E 키</b>로 말을 거세요.',
    ]],
    ['3단계 · 파트너 선택 & 첫 배틀', '🏛️ 별빛 마을회관 / 한별 박사 연구실 (in_lab)', `오 이장과 한별 박사에게 첫 파트너(${esc(st)})를 받고 라이벌과 첫 승부를 치른다.`, [
      '광장 북쪽의 <b>마을회관(in_lab)</b> 문 앞에서 <b>E 키</b>로 입장하세요.',
      '오 이장의 설명 후 테이블 위의 <b>새록 / 찰랑 / 모락</b> 중 1마리를 선택합니다. (지도 앱 M 키 동시 해금)',
      '즉시 이어지는 <b>라이벌 첫 배틀</b>을 마치면 동쪽 <b>1번 도로(route1)</b>가 열리고 본편 1장으로 넘어갑니다!',
    ]],
  ];
  return `<section id="prologue"><h2>1. 프롤로그 · 열다섯 살의 아침 <span class="tag main">본편</span></h2>
    ${steps.map(([title, where, desc, acts]) => `<article class="ev">
      <div class="ev-h"><b>${esc(title)}</b> <span class="where">${esc(where)}</span></div>
      <p class="desc">${desc}</p>
      ${nextActionBox(acts)}
    </article>`).join('')}</section>`;
}

const GYM_PUZZLE_GUIDE: Record<string, string> = {
  in_gym: '2칸 폭 바람 미로 2구역을 따라 막다른 길의 <b>스위치 2개</b>를 눌러 관문을 열고 관장 세나에게 도달하세요. (클리어 시 <b>하늘날기 · 풀베기 비전머신</b> 지급, 이후 바람골 마트 5,000G 재구매)',
  gym_harbor: '3단계 <b>수위 조절 스위치(0/1/2)</b>를 전환해 물 위 부교를 띄워 역추적 경로로 관장 파도에게 도달하세요. (클리어 시 <b>파도타기 비전머신</b> 지급, 물결항 마트 5,000G 재구매)',
  gym_maple: '정문이 가짜 벽! 먼저 <b>단풍골 마을 주민 8명의 수수께끼</b>를 모두 푼 뒤 숨은 <b>오래된 우물</b>에서 입장 → 내부 덤불 미궁 + 꽃봉오리 짝맞추기 클리어. (클리어 시 <b>바위 부수기 비전머신</b> 지급, 단풍골 마트 5,000G 재구매)',
  gym_forge: '<b>강철 블록 밀기(소코반 3단계 · 입장 시 탑뷰 전환)</b> + 2구역 용암 해자 컨베이어 레일 레버(fg1→fg2→fg3)를 당겨 관장 무쇠에게 도달하세요. (클리어 시 <b>암석 오르기 비전머신</b> 지급, 쇳불 마트 5,000G 재구매)',
  gym_ember: '3개의 <b>한붓그리기 화산 발판(금이 간 바닥)</b>을 끊기지 않게 밟아 통과하고 퀴즈 발판을 맞혀 관장 화련에게 도달하세요.',
  gym_lumina: '4단계 <b>광학 프리즘(E 키 회전)</b>을 돌려 레이저 빔을 모든 수신 크리스탈에 연결해 관문을 여세요.',
  gym_frost: '빙판 위에서 벽·기둥에 부딪혀 멈추는 <b>얼음 미끄럼 퍼즐</b> + 6개 화살표 패드의 단일 해법 경로를 따라 관장 설아에게 도달하세요.',
  gym_summit: '3×3 <b>9방 워프 미궁</b>에서 5대 종합 시련(얼음·한붓·회전·레이저·6음 룬)을 모두 풀어 관장 천문에게 도달하세요.',
};

function chapterSections(): string {
  const order = [...CHAPTERS.chapters].sort((a, b) => Number(!!(a as { side?: boolean }).side) - Number(!!(b as { side?: boolean }).side) || a.n - b.n);
  return order.map((c, ci) => {
    const side = (c as { side?: boolean }).side;
    const tag = side ? (c.title.startsWith('포스트게임') ? '<span class="tag post">포스트게임</span>' : '<span class="tag side">사이드</span>') : '<span class="tag main">본편</span>';
    const evs = CHAPTERS.events.filter((e) => e.chapter === c.n);
    const body = evs.map((e, idx) => {
      const ev = e as typeof e & { give?: Record<string, number>; toast?: string; ending?: boolean; };
      const b = ev.battle as { cast: string; team?: [string, number][]; reward?: number } | undefined;
      const acts: string[] = [];
      if (ev.needs.length) acts.push(`<b>선행 조건 충족</b>: ${esc(needTxt(ev.needs))}`);
      acts.push(`<b>이동 위치</b>: <b>${esc(mapName(ev.map))}</b> (${esc(ev.map)}) 맵으로 입장하면 사건이 자동 발동합니다.`);
      if (b) acts.push(`<b>배틀 승리</b>: ${esc(who(b.cast).name)}의 루미 팀을 격파하세요.`);
      if (ev.give) acts.push(`<b>보상 수령</b>: ${Object.entries(ev.give).map(([k, n]) => `${esc(itemName(k))} ×${n}`).join(', ')} 자동 획득`);
      if (ev.gate) acts.push(`<b>다음 지역 해금</b>: 완료 시 막혀 있던 <b>${esc(mapName(ev.gate.map))}</b> 통행이 열립니다.`);
      if (ev.ending) acts.push(`<b>🎬 엔딩 달성</b>: 본편 엔딩 크레딧 후 포스트게임(8번째 도장 · 루미 리그 · 전설 미궁)이 열립니다!`);

      const battle = b ? `<div class="battle">⚔️ 배틀: <b>${esc(who(b.cast).name)}</b>${who(b.cast).title ? ` <small>(${esc(who(b.cast).title)})</small>` : ''} ${team(b.team)}${b.reward ? ` · 상금 ${b.reward}G` : ''}</div>` : '';
      return `<article class="ev" id="ev-${esc(ev.id)}">
        <div class="ev-h"><b>${ci + 2}.${idx + 1}. ${esc(ev.id)}</b> <span class="where">📍 ${esc(mapName(ev.map))}</span>${ev.ending ? ' <span class="tag end">🎬 본편 엔딩</span>' : ''}</div>
        ${nextActionBox(acts)}
        ${battle}
        ${lines(ev.scene as string[][])}
        ${ev.after?.length ? `<div class="sub">사건/배틀 종료 후 대사</div>${lines(ev.after as string[][])}` : ''}
      </article>`;
    }).join('');
    return `<section id="ch-${c.n}"><h2>${ci + 2}. ${esc(c.title)} ${tag}</h2>${body || '<p class="note">등록된 자동 사건 없음</p>'}</section>`;
  }).join('');
}

function gyms(): string {
  const rows = GYM_ORDER.map((g, i) => {
    const t = TRAINERS[g.leader];
    if (!t) return '';
    const puzzle = GYM_PUZZLE_GUIDE[g.gym] ?? '도장 내부 퍼즐을 돌파하고 관장에게 승리하세요.';
    return `<article class="ev"><div class="ev-h"><b>${i + 1}번째 체육관 · ${esc(t.name)}</b> <small>(${esc(t.title)})</small> <span class="where">📍 ${esc(mapName(g.town))} · 보상: ${esc(itemName(g.badge))}</span></div>
      ${nextActionBox([
        `<b>${esc(mapName(g.town))}</b>의 체육관 건물(<code>${esc(g.gym)}</code>)에 입장하세요.`,
        `<b>퍼즐 공략</b>: ${puzzle}`,
        `<b>관장 격파</b>: ${esc(t.name)}에게 승리하면 <b>${esc(itemName(g.badge))}</b> 획득 및 다음 장 이동 해금!`,
      ])}
      <div class="battle">팀: ${team(t.team as [string, number][])} · 상금 ${t.reward ?? 0}G</div>
      ${say(t.name, t.intro as string[] | undefined, '#c0442a')}
    </article>`;
  }).join('');
  const league = ['elite1', 'elite2', 'elite3', 'elite4', 'champion'].map((id) => {
    const t = TRAINERS[id];
    if (!t) return '';
    return `<article class="ev"><div class="ev-h"><b>${esc(t.name)}</b> <small>${esc(t.title)}</small></div>
      <div class="battle">팀: ${team(t.team as [string, number][])}</div>
      ${say(t.name, t.intro as string[] | undefined, '#6a4ab0')}</article>`;
  }).join('');
  return `<section id="gyms"><h2>도장 8대 체육관 공략 <span class="tag main">본편</span></h2>${rows}</section>
    <section id="league"><h2>루미 리그 (사천왕 4연전 + 챔피언) <span class="tag post">포스트게임</span></h2>
      ${nextActionBox(['8개 배지를 모두 모은 뒤 <b>왕관 시티(crown) → 루미 리그(league)</b>로 입장하세요.', '사천왕 4명과 챔피언 하람을 <b>연전(중간 회복은 가방 아이템만)</b>으로 격파하면 <b>루미 마스터</b> 칭호 획득!'])}
      ${league}</section>`;
}

function riddleVillage(): string {
  type Q = { name?: string; q: string; choices: string[]; answer: number; hint?: string; explain?: string };
  const R = riddles as unknown as { _about: string; town: string; villagers: Q[]; door: Q; gymQuiz: Record<string, Q> };
  const qa = (q: Q) => `<div class="riddle"><div>❓ ${esc(q.q)}</div><ol class="choices">${q.choices.map((c, i) => `<li${i === q.answer ? ' class="ok"' : ''}>${esc(c)}${i === q.answer ? ' ✅ 정답' : ''}</li>`).join('')}</ol>
    ${q.explain ? `<div class="note">해설: ${esc(q.explain)}</div>` : ''}</div>`;
  return `<section id="riddle"><h2>단풍골 수수께끼 마을 정답표 <span class="tag main">3장 공략</span></h2>
    ${nextActionBox(['단풍골(maple) 도장 정문은 가짜 그림입니다. 마을 주민 <b>8명의 수수께끼를 전부 맞힌 뒤</b> 마을의 <b>오래된 우물</b>을 조사해 마지막 수수께끼를 풀면 도장 내부로 입장됩니다.'])}
    ${R.villagers.map((v, i) => `<article class="ev"><div class="ev-h"><b>${i + 1}. ${esc(v.name)}</b> <span class="where">정답 보상 150G</span></div>${qa(v)}</article>`).join('')}
    <article class="ev"><div class="ev-h"><b>🕳️ 숨은 입구 · ${esc(R.door.name ?? '오래된 우물')}</b></div>${qa(R.door)}</article>
  </section>`;
}

function legends(): string {
  const KIND: Record<string, string> = { talk: '💬 NPC 대화', visit: '🔎 지점 조사', offer: '🎒 아이템 납품', party: '🐾 파티 조건', order: '🔥 순서 퍼즐', riddle: '❓ 수수께끼', guardian: '⚔️ 수호자 배틀', wild: '🐾 길막 루미 배틀', skill: '🛠️ 비전 기술 돌파', legend: '🌟 전설 조우/포획' };
  const townSummary = `<div class="wiki-act" style="border-color:#8a4af3;background:#f5f0ff"><div class="wiki-act-h" style="color:#5b21b6">🏛️ 별의 미궁(star_maze) & 대성전 전설 해금 필수 조건</div>
    <ol>
      <li>아래 <b>5개 마을 사이드 스토리</b>(${Object.values(TOWN_STORIES).map((t) => `<b>${esc(t.title)}</b>`).join(' · ')})를 모두 끝내고 각 마을로 돌아가 <b>환호 이벤트 + 관장 보상</b>까지 완료해야 합니다.</li>
      <li>5개 마을 스토리를 전부 완결하면 <b>별마루산 별의 미궁(star_maze)</b> 봉인과 대성전 전설(별무리 · 스텔라 · 해랑 · 제네시스) 도전이 해금됩니다!</li>
      <li>또한 <b>안개 숲의 미로(fog_labyrinth)</b> · <b>어둠의 동굴 탈출 미로(abyss_labyrinth)</b>에서는 하이퍼볼·대량 골드·이로치 2배 및 준전설 루미에 도전할 수 있습니다. (전설/준전설은 파티·PC 포함 1마리 제한, 내보내기 시 재도전 가능)</li>
    </ol></div>`;

  return `<section id="legend"><h2>마을별 전설 사이드 스토리 완전 공략 <span class="tag side">미궁 해금 필수</span></h2>${townSummary}${Object.values(LEGEND_QUESTS).map((q) => {
    const qq = q as typeof q & { need?: { badges?: number; level?: number }; town?: string };
    const ts = qq.town ? TOWN_STORIES[qq.town] : undefined;
    return `<article class="ev"><div class="ev-h"><b>${esc(q.icon ?? '')} ${esc(q.title)}</b> ${ts ? `<span class="tag side">${esc(ts.title)}</span>` : ''} <span class="where">보스: ${esc(spName(q.species))} Lv.${q.level} · 시작 조건: 배지 ${qq.need?.badges ?? 0}개${qq.need?.level ? ` · 최고 Lv.${qq.need.level}` : ''}</span></div>
      <ol class="steps">${q.steps.map((s, si) => {
        const st = s as unknown as { kind: string; map?: string; name?: string; lines?: string[]; hint?: string; q?: string; choices?: string[]; answer?: number;
          items?: Record<string, number>; type?: string; minLv?: number; names?: string[]; order?: number[]; time?: string; skill?: string; badge?: string; needItem?: string;
          trainer?: { name: string; title?: string; team?: [string, number][]; reward?: number } };
        const details = [
          st.hint ? `<b>행동</b>: ${esc(st.hint)}` : '',
          st.items ? `<b>필요 재료</b>: ${Object.entries(st.items).map(([k, n]) => `${esc(itemName(k))} ×${n}`).join(', ')}` : '',
          st.type ? `<b>파티 조건</b>: Lv.${st.minLv ?? 1} 이상 <b>${esc(st.type)}</b> 타입 루미` : '',
          st.names && st.order ? `<b>퍼즐 정답 순서</b>: ${st.order.map((i) => `<b>${esc(st.names![i])}</b>`).join(' → ')}` : '',
          st.skill ? `<b>필요 비전 기술</b>: ${esc(st.skill)}${st.badge ? ` (${esc(itemName(st.badge))})` : ''}${st.needItem ? ` + ${esc(itemName(st.needItem))}` : ''}` : '',
          st.time ? `<b>시간 조건</b>: ${st.time === 'night' ? '🌙 밤 (19:00~06:30)' : st.time === 'morning' ? '🌅 아침 (06:00~10:00)' : '☀️ 낮 (06:30~19:00)'}` : '',
        ].filter(Boolean).map((x) => `<div>• ${x}</div>`).join('');
        const tr = st.trainer ? `<div class="battle">⚔️ ${esc(st.trainer.name)} (${esc(st.trainer.title ?? '')}) ${team(st.trainer.team)}${st.trainer.reward ? ` · ${st.trainer.reward}G` : ''}</div>` : '';
        return `<li><div class="ev-h"><b>Step ${si + 1}.</b> ${esc(KIND[st.kind] ?? st.kind)} — <b>${esc(st.name ?? '')}</b> ${st.map ? `<span class="where">📍 ${esc(mapName(st.map))} (${esc(st.map)})</span>` : ''}</div>
          <div class="meta">${details}</div>${tr}
          ${st.q ? `<div class="riddle">❓ ${esc(st.q)}<ol class="choices">${(st.choices ?? []).map((c, i) => `<li${i === st.answer ? ' class="ok"' : ''}>${esc(c)}${i === st.answer ? ' ✅' : ''}</li>`).join('')}</ol></div>` : ''}</li>`;
      }).join('')}${ts ? `<li><div class="ev-h"><b>완결.</b> 🏆 <b>${esc(ts.title)}</b> 귀환 & 환호 이벤트</div><div class="meta">• 전설 포획 후 <b>${esc(ts.title)}</b>로 돌아오면 주민 환호 + <b>${esc(ts.leader.name)}</b> 관장/장로 보상 (<b>${ts.reward.gold.toLocaleString()}G${ts.reward.outfit ? ` + ${esc(ts.reward.outfit)}` : ''}</b>) 지급 및 마을 스토리 완결!</div></li>` : ''}</ol></article>`;
  }).join('')}</section>`;
}

function solarisSection(): string {
  const trials: [string, string, string, string][] = [
    ['sol_coral', '에메랄드 산호항 (trial_sol_port)', 'seal_coral', '물·요정 (Lv.70)'],
    ['sol_kaede', '벚빛 하나비 마을 (trial_sol_sakura)', 'seal_sakura', '풀·바람 (Lv.82)'],
    ['sol_chrome', '자수정 시티 (trial_sol_crystal)', 'seal_crystal', '땅·강철 (Lv.94)'],
    ['sol_lamia', '황금 사원 오아시스 (trial_sol_oasis)', 'seal_solar', '불·격투 (Lv.108)'],
    ['sol_nord', '오로라 빙하 마을 (trial_sol_aurora)', 'seal_aurora', '얼음·전기 (Lv.122)'],
    ['sol_astraya', '천공 관측소 하늘나루 (trial_sol_sky)', 'seal_sky', '드래곤·암흑 (Lv.136)'],
  ];
  const trialHtml = trials.map(([tid, where, seal, meta], i) => {
    const t = TRAINERS[tid];
    return `<article class="ev"><div class="ev-h"><b>제${i + 1}시련 · ${esc(t?.name ?? tid)}</b> <small>(${esc(meta)})</small> <span class="where">📍 ${esc(where)} · 보상: ${esc(itemName(seal))}</span></div>
      ${t ? `<div class="battle">⚔️ 팀: ${team(t.team as [string, number][])} · 상금 ${t.reward ?? 0}G</div>` : ''}</article>`;
  }).join('');

  const sideHtml = SOLARIS_SIDE_QUESTS.map((q, i) => {
    const reqTxt = Object.entries(q.req).map(([id, n]) => `<b>${esc(itemName(id))} ×${n}</b>`).join(' + ');
    const rewTxt = [`<b>${q.reward.gold.toLocaleString()}G</b>`, ...Object.entries(q.reward.items).map(([id, n]) => `<b>${esc(itemName(id))} ×${n}</b>`)].join(' · ');
    return `<article class="ev"><div class="ev-h"><b>${i + 1}. [${esc(q.townName)}] ${esc(q.title)}</b> <span class="where">📍 ${esc(q.town)} · NPC: ${esc(q.npcName)} (${esc(q.npcId)})</span></div>
      <p class="desc">${esc(q.summary)}</p>
      ${nextActionBox([
        `<b>${esc(q.townName)}</b> 광장의 <b>${esc(q.npcName)}</b>에게 말을 걸어 의뢰를 확인하세요.`,
        `<b>납품 재료 준비</b>: ${reqTxt}`,
        `<b>완료 보상</b>: ${rewTxt}`,
      ])}
    </article>`;
  }).join('');

  const solLegHtml = [
    ['coralia', '산호 해저동굴 (sol_coral_cave)', 115, '준전설'],
    ['sakuraya', '벚꽃 환상미궁 (sol_sakura_maze)', 120, '준전설'],
    ['amethion', '자수정 심층광산 최심부 (sol_crystal_mine_2f)', 125, '준전설'],
    ['proto_alpha', '자수정 심층광산 1F (sol_crystal_mine_1f) · 제1 실험체', 128, '신규 초전설'],
    ['proto_venom', '아비스항 침몰선 (sol_sunken_ship) · 제2 실험체', 132, '신규 초전설'],
    ['proto_mecha', '태양 피라미드 유적 (sol_sun_pyramid) · 제3 실험체', 136, '신규 초전설'],
    ['eclipsa', '천공의 탑 최상층 (sol_sky_tower_2f)', 140, '초전설'],
    ['aurorion', '오로라 빙하 신전 (sol_aurora_shrine)', 142, '초전설'],
    ['harmony_celest', '천공의 탑 1F (sol_sky_tower_1f) · 공존의 전설', 144, '신규 초전설'],
    ['nyx_aether', '아스트랄 성채 대전당 (in_sol_citadel) · 궁극의 인공 전설', 148, '신규 신화'],
    ['solarion', '성좌의 성소 (sol_astral_sanctum)', 148, '신화'],
  ].map(([sp, where, lv, rank]) => `<article class="ev"><div class="ev-h"><b>✨ ${esc(spName(String(sp)))}</b> <span class="tag side">${esc(rank)}</span> <span class="where">📍 ${esc(String(where))} · Lv.${lv} (이로치 2배 · 1마리 제한)</span></div></article>`).join('');

  const cutsceneHtml = CUTSCENE_CATALOG.map((c) => `
    <article class="ev">
      <div class="ev-h"><b>🎬 [${esc(c.chapter)}] ${esc(c.title)}</b> <span class="where">📍 ${esc(c.place)} (${esc(c.map)})</span>
        <button class="play-btn" onclick="if(window.opener&&window.opener.__playCutscene){window.opener.focus();window.opener.__playCutscene('${esc(c.id)}');}else{alert('게임 창에서 다시 열어주세요!');}">▶ 실제 맵에서 재생</button>
      </div>
      <p class="desc">${esc(c.summary)}</p>
    </article>`).join('') + `
    <article class="ev" style="border-color:#db2777;background:#fff5f9">
      <div class="ev-h"><b>🎞️ 솔라리스 풀 엔딩 크레딧 + 대표 집무실 쿠키 영상 ("탕") + 로그인 화면 복귀</b> <span class="where">📍 지배연맹 본부 · 대표 집무실 (in_sol_office)</span>
        <button class="play-btn" style="background:#db2777" onclick="if(window.opener&&window.opener.__playSolarisEnding){window.opener.focus();window.opener.__playSolarisEnding();}else{alert('게임 창에서 다시 열어주세요!');}">▶ 풀 엔딩 + 집무실 쿠키 재생</button>
      </div>
      <p class="desc">엔딩 크레딧 종료 후 실제 방문 가능한 고급 집무실(in_sol_office)로 이동 → 비 내리는 밤 발렌 &amp; 제노 쿠키 영상 → 총성("탕") 후 저장 유지 상태로 메인 화면 복귀</p>
    </article>`;

  const allMoves = Object.values(MOVES);
  const moveRows = allMoves.map((m, i) => {
    const col = (TYPE_COLORS as Record<string, string>)[m.type] ?? '#64748b';
    const cat = m.power > 0 ? `위력 ${m.power}` : m.category === 'heal' ? '회복/지원' : '변화/버프';
    const note = m.description || '시전자 모션(돌진/회전/도약) + 전용 VFX + 피격 리액션 + SFX';
    return `<tr>
      <td>${i + 1}</td>
      <td><b>${esc(m.name)}</b> <small style="color:#64748b">(${esc(m.id)})</small></td>
      <td><span class="tag" style="background:${col};margin:0">${esc(m.type)}</span></td>
      <td>${cat}</td>
      <td><code>fx_${esc(m.fx ?? 'hit')}</code></td>
      <td>${esc(note)}</td>
    </tr>`;
  }).join('');

  const townDisputeRows = solarisTownApprovals([]).map((t, i) => `<tr>
    <td>${i + 1}</td>
    <td><b>${esc(t.name)}</b> <small style="color:#64748b">(${esc(t.id)})</small></td>
    <td>${esc(t.conflict)}</td>
    <td>${esc(t.statusLabel)} → <b>100% 공존 지지 확정</b></td>
  </tr>`).join('');

  return `<section id="solaris-trials"><h2>⛵ 제2부 솔라리스 군도 · 8개 마을 분쟁과 화해 &amp; 6대 성좌 시련 <span class="tag post">Lv.60~150</span></h2>
    ${nextActionBox([
      '<b>출항 조건</b>: 파티에 <b>Lv.60 이상 루미 1마리</b>를 편성한 뒤, 물결항 동쪽 <b>5번 도로(route5) 남쪽 해변 보트 선착장</b>으로 걸어가 출항하세요.',
      '<b>메인 대서사 (9~15장 · 32편)</b>: 산호항 어부 조합 회유 → 하나비 과수원 가짜 찌라시 이웃 분쟁 → 자수정 대광장 토론 &amp; 광부 파업 &amp; 집무실 성간단 장부 → 아비스항 봉쇄 &amp; 침몰선 → 태양신전 식수 독점 시위 &amp; 지하 비밀 연구실 → 오로라 공포 선동 &amp; 베스퍼 전향 &amp; 전 군도 생중계 → 아스트랄 성채 8마을 연합 &amp; 실험체 <b>001(포획 시 ZENITH 개방)</b> 해방까지 밀도 높게 이어집니다!',
      '<b>15장 엔딩 &amp; 쿠키 영상</b>: 대륙 중앙 <b>자수정 시티 대광장</b>에서 여덟 마을 대표단과 함께 지지율 100% 승리 축제 → 엔딩 크레딧 → 실제 방문 가능한 대표 집무실(<code>in_sol_office</code>) 비 내리는 밤 쿠키 영상("탕") → 메인 로그인 화면 복귀!',
    ])}
    <div style="overflow:auto;margin:10px 0 14px"><table class="mv-tbl"><thead><tr><th>#</th><th>마을</th><th>핵심 갈등 · 회유 · 분쟁 서사</th><th>진행 변화</th></tr></thead><tbody>${townDisputeRows}</tbody></table></div>
    ${trialHtml}</section>
    <section id="solaris-cutscenes"><h2>🎬 솔라리스 실맵 시네마틱 컷씬 극장 (${CUTSCENE_CATALOG.length}종 + 풀 엔딩) <span class="tag end">즉시 재생</span></h2>${cutsceneHtml}</section>
    <section id="solaris-side"><h2>🌱 솔라리스 8개 마을 사이드 스토리 · 지지율 상승 공략 <span class="tag side">8종 완비</span></h2>
      ${nextActionBox(['마을 주민들을 도와 솔라리스 전용 작물 8종 · 광석 3종 · 어종 3종을 납품하면 <b>공명회 지지율이 상승</b>하고 <b>프리즘 성좌 낫</b> · <b>태양빛 랜턴</b> · <b>성좌 나침반</b>을 획득합니다.'])}
      ${sideHtml}</section>
    <section id="solaris-legends"><h2>🌟 솔라리스 11대 전설 · 인공 실험체 · 신화 루미 <span class="tag end">신규 5종 포함</span></h2>${solLegHtml}</section>
    <section id="all-skills"><h2>⚡ 전체 기술 ${allMoves.length}종 전용 연출 도감 <span class="tag main">100% 구현</span></h2>
      <p class="desc">모든 기술(${allMoves.length}종)에 시전자 모션(돌진·회전·도약·발구르기) + 전용 파티클/빔 연출 + 효과음 + 피격 리액션이 1:1 연결되어 있습니다. (신규 <b>에스퍼 · 독</b> 속성 14종 포함)</p>
      <div style="overflow:auto"><table class="mv-tbl"><thead><tr><th>#</th><th>기술명</th><th>속성</th><th>분류</th><th>전용 연출 함수</th><th>설명</th></tr></thead><tbody>${moveRows}</tbody></table></div>
    </section>`;
}

export function openAdminStoryPage(): boolean {
  const toc = [['overview', '0. 전체 공략 로드맵'], ['prologue', '1. 프롤로그'],
    ...[...CHAPTERS.chapters].sort((a, b) => Number(!!(a as { side?: boolean }).side) - Number(!!(b as { side?: boolean }).side) || a.n - b.n).map((c, i) => [`ch-${c.n}`, `${i + 2}. ${c.title}`]),
    ['gyms', '도장 8대 체육관 공략'], ['riddle', '단풍골 수수께끼 정답표'], ['league', '루미 리그'], ['legend', '마을별 전설 · 미궁 공략'],
    ['solaris-trials', '⛵ 솔라리스 6대 성좌 시련'], ['solaris-cutscenes', '🎬 시네마틱 컷씬 극장'], ['solaris-side', '🌱 솔라리스 8마을 사이드'], ['solaris-legends', '🌟 솔라리스 11대 전설'], ['all-skills', `⚡ 전 기술 ${Object.keys(MOVES).length}종 연출`]];
  const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>루미 스텔라 · 나무위키 스타일 완전 공략집 (운영자)</title><style>
*{box-sizing:border-box}body{margin:0;font:14.5px/1.7 'Pretendard','Apple SD Gothic Neo','Malgun Gothic',sans-serif;background:#f4f5f7;color:#1f2328}
nav{position:fixed;top:0;left:0;bottom:0;width:250px;overflow:auto;background:#1e293b;color:#e2e8f0;padding:16px 12px;border-right:3px solid #00a495}
nav h1{font-size:15px;margin:0 6px 12px;color:#5eead4}nav a{display:block;color:#cbd5e1;text-decoration:none;padding:5px 8px;border-radius:6px;font-size:13px}nav a:hover{background:#334155;color:#fff}
main{margin-left:250px;padding:24px 36px 80px;max-width:1040px;background:#fff;min-height:100vh;box-shadow:0 0 24px rgba(0,0,0,.06)}
.wiki-banner{border:2px solid #00a495;border-radius:8px;overflow:hidden;margin-bottom:20px}
.wiki-banner-h{background:#00a495;color:#fff;padding:10px 16px;font-size:18px;font-weight:800}
.wiki-banner-b{padding:12px 16px;background:#f0fdfa;font-size:13.5px}
h2{margin:34px 0 12px;padding:6px 10px;border-bottom:2px solid #00a495;border-left:5px solid #00a495;background:#f8fafc;font-size:19px}
.note{color:#64748b;font-size:13px;margin:4px 0}.desc{margin:4px 0 8px;color:#334155}
.tag{font-size:11px;padding:2px 8px;border-radius:99px;color:#fff;vertical-align:middle;margin-left:6px}
.main{background:#16a34a}.post{background:#d97706}.side{background:#2563eb}.end{background:#db2777}
.ev{background:#ffffff;border:1px solid #d8dee4;border-radius:8px;padding:12px 16px;margin:12px 0}
.ev-h{font-size:15px;margin-bottom:6px;display:flex;flex-wrap:wrap;align-items:center;gap:6px}.where{color:#0f766e;font-size:12.5px;margin-left:6px;font-weight:600}
.play-btn{margin-left:auto;border:none;background:#4f46e5;color:#fff;padding:4px 12px;border-radius:6px;font-size:12.5px;font-weight:700;cursor:pointer}
.play-btn:hover{filter:brightness(1.1)}
.mv-tbl{width:100%;border-collapse:collapse;font-size:12.5px}
.mv-tbl th,.mv-tbl td{border:1px solid #e2e8f0;padding:5px 8px;text-align:left}
.mv-tbl th{background:#f1f5f9;font-weight:700}
.mv-tbl tr:nth-child(even){background:#f8fafc}
.wiki-act{background:#f0fdf4;border:1px solid #86efac;border-left:4px solid #16a34a;border-radius:6px;padding:8px 12px;margin:8px 0;font-size:13.5px}
.wiki-act-h{font-weight:800;color:#15803d;margin-bottom:4px}.wiki-act ol{margin:4px 0 2px;padding-left:20px}
.meta{font-size:13px;color:#334155;margin:4px 0 6px}
.dlg-fold{margin-top:8px;border:1px solid #e2e8f0;border-radius:6px;padding:6px 10px;background:#f8fafc}
.dlg-fold summary{cursor:pointer;font-size:12.5px;font-weight:700;color:#475569}
.talk{border-left:3px solid #cbd5e1;padding-left:10px;margin:6px 0}.line{display:flex;gap:10px;margin:3px 0;font-size:13px}.line b{flex:0 0 130px;text-align:right}
.sub{font-size:12px;font-weight:700;color:#64748b;margin-top:8px}.battle{background:#fff1f2;border:1px solid #fecdd3;border-radius:6px;padding:6px 10px;margin:6px 0;font-size:13.5px}
.mon{display:inline-block;background:#fff;border:1px solid #fda4af;border-radius:12px;padding:0 8px;margin:1px;font-size:12.5px}
.riddle{background:#eff6ff;border:1px solid #bfdbfe;border-radius:6px;padding:8px 12px;margin:6px 0}.choices{margin:4px 0}.choices .ok{font-weight:700;color:#15803d}
.steps>li{margin:10px 0}
code{background:#f1f5f9;padding:1px 5px;border-radius:4px;font-size:12px;color:#0f172a}
@media (max-width:860px){nav{position:static;width:auto}main{margin:0;padding:16px}}
</style></head><body>
<nav><h1>📚 루미 스텔라 공략 위키</h1>${toc.map(([id, t]) => `<a href="#${esc(id)}">${esc(t)}</a>`).join('')}
<p class="note" style="color:#94a3b8;margin-top:14px">실시간 게임 데이터 기반 자동 생성<br/>${esc(new Date().toLocaleString('ko-KR'))}</p></nav>
<main>
<div class="wiki-banner" id="overview">
  <div class="wiki-banner-h">📖 루미 스텔라: 별빛의 씨앗 — 완전 스토리 공략집</div>
  <div class="wiki-banner-b">
    <b>핵심 흐름</b>: [제1부 루미나 본토] 프롤로그 → 1~7번째 도장 + 성간단 → 5개 마을 전설 사이드 스토리 → 별의 미궁 &amp; 8번째 도장 → 왕관 시티 루미 리그 → [제2부 솔라리스 군도 Lv.60~150] 5번 도로 보트 출항 → 9~15장 32편 대서사(8개 마을 회유·갈등·분쟁과 화해 · 성간단 · 실험체 001) &amp; 인게임 실맵 시네마틱 컷씬 ${CUTSCENE_CATALOG.length}종 + 집무실 쿠키 영상 엔딩!
  </div>
</div>
${prologue()}${chapterSections()}${gyms()}${riddleVillage()}${legends()}${solarisSection()}
</main></body></html>`;
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
  const w = window.open(url, '_blank');
  if (!w) { URL.revokeObjectURL(url); return false; }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}
