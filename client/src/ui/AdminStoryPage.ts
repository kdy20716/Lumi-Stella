// 운영자 전용: 스토리 전체 대본을 새 브라우저 탭(별도 페이지)으로 열기 (휴대폰 › 관리자 › 운영 현황 › 📜 스토리 흐름)
//   chapters.json · trainers · riddles.json · 전설 퀘스트 데이터에서 바로 그림 → 데이터를 고치면 페이지도 저절로 맞춰짐
//   프롤로그만 StoryDirector.ts 의 코드 연출이라 여기서 줄거리로 정리해 둠 (그쪽 대사를 바꾸면 같이 고칠 것)
import { CHAPTERS, GYM_ORDER, ITEMS, SPECIES, TRAINERS, ENCOUNTERS } from '@shared/data';
import { LEGEND_QUESTS } from '@shared/sim/legendQuest';
import { MAP_NAMES } from '@shared/types';
import riddles from '@shared/data/riddles.json';

/** 대사 속 자리표시자를 사람이 읽기 좋게: {me} 주인공 이름 · {rival} 라이벌 이름 */
const fill = (s: unknown) => String(s ?? '').replace(/{me}/g, '(주인공)').replace(/{rival}/g, '(라이벌)');
const esc = (s: unknown) => fill(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const mapName = (id: string) => MAP_NAMES[id] ?? id;
const spName = (id: string) => (id === '@starter' ? '라이벌의 스타터' : SPECIES[id]?.name ?? id);
const itemName = (id: string) => ITEMS[id]?.name ?? id;

type Cast = { name: string; title?: string; color?: string };
const CAST = CHAPTERS.cast as Record<string, Cast>;
function who(id: string): Cast {
  if (id === 'rival') return { name: '라이벌 (한결 / 새봄)', title: '소꿉친구', color: '#3a8ad0' };
  if (CAST[id]) return CAST[id];
  const t = TRAINERS[id];
  if (t) return { name: t.name, title: t.title };
  return { name: id };
}
const team = (tm?: [string, number][]) => (tm?.length ? tm.map(([s, l]) => `<span class="mon">${esc(spName(s))} <small>Lv.${l}</small></span>`).join(' ') : '');

/** 대사 묶음 [화자, 대사, 대사…] 를 말풍선 목록으로 */
function lines(scene?: string[][]): string {
  if (!scene?.length) return '';
  return `<div class="talk">${scene.map(([id, ...ls]) => {
    const c = who(id);
    return ls.map((l) => `<div class="line"><b style="color:${c.color ?? '#555'}">${esc(c.name)}</b><span>${esc(l)}</span></div>`).join('');
  }).join('')}</div>`;
}
const say = (name: string, ls?: string[], color = '#555') => (ls?.length ? `<div class="talk">${ls.map((l) => `<div class="line"><b style="color:${color}">${esc(name)}</b><span>${esc(l)}</span></div>`).join('')}</div>` : '');

function needTxt(n: string[]) {
  return n.map((k) => {
    if (k.startsWith('caught:')) return `${spName(k.slice(7))} 포획`;
    if (k.startsWith('!')) return `‘${k.slice(1)}’ 아직 안 봄`;
    if (TRAINERS[k]) return `${TRAINERS[k].name} 승리`;
    if (ITEMS[k]) return `${ITEMS[k].name} 보유`;
    if (CHAPTERS.events.some((e) => e.id === k)) return `사건 ‘${k}’ 이후`;
    return k;
  }).join(' · ');
}

function prologue(): string {
  const st = (ENCOUNTERS.starters ?? []).map(spName).join(' · ');
  const steps: [string, string, string][] = [
    ['🏠 내 방 (집 2층)', '열다섯 살 생일 아침', 'TV 특별방송: 별마루산 먹구름 속에 거대한 전설 루미의 실루엣이 비쳤다는 뉴스. 소꿉친구 라이벌이 방에 와 있다가 “드디어 우리도 열다섯 살! 루미 트레이너가 되는 날이야!” 하고 마을회관까지 달리기 승부를 걸고 먼저 뛰어나간다.'],
    ['🌾 농장 → 마을 길', '라이벌이 앞서 달려 나감', '농장 오른쪽(동쪽) 길 끝이 마을. 라이벌은 “먼저 간다~!” 하고 사라진다.'],
    ['🏘️ 별빛 마을 입구', '엄마의 생일 선물', '엄마가 쫓아와 “오늘부터 어엿한 별빛 마을의 일원”이라며 생일 선물로 휴대폰을 준다 (R 키 홈 화면). 라이벌은 호수 왼쪽 가로등 밑에서 기다린다고 알려 준다.'],
    ['💡 호숫가 가로등', '라이벌과 합류', '“늦었잖아! 이번 경주는 내 승리야.” 라이벌이 광장 북쪽 마을회관(연구소)으로 안내하고 먼저 들어간다.'],
    ['🏛️ 마을회관', '오 이장의 전통 이야기 · 파트너 선택', `오 이장이 마을의 전통을 설명한다: 열다섯 살이 되면 이장이 ‘루미’를 한 마리씩 맡긴다. 루미는 별빛이 땅에 내려와 깃든 정령이며, 별빛 마을 트레이너는 약초로 회복약을 달이고 광석으로 루미볼을 직접 만든다(집 작업대). 휴대폰에 지도 앱(M 키)을 넣어 준 뒤 스타터를 고르게 한다: ${esc(st)}.`],
    ['⚔️ 마을회관', '라이벌 첫 승부', '라이벌은 언제나 주인공에게 상성이 불리한 루미를 고른다 (새록→찰랑, 찰랑→모락, 모락→새록을 라이벌이 가져감). “첫 여행의 시작은… 너와의 대결이야!!!” → 첫 배틀. 지면 “칫, 분하다! 다음에는 완벽한 승리로 되갚아 주겠어.”'],
    ['🗺️ 이후', '모험 시작', '이장이 바람골과 바다 마을 · 산 마을 이야기를 하며 모험을 권하고, 1장(바람이 부는 쪽으로)으로 이어진다.'],
  ];
  return `<section id="prologue"><h2>프롤로그 · 열다섯 살의 아침 <span class="tag main">본편</span></h2>
    <p class="note">프롤로그는 코드 연출(StoryDirector.ts)이라 대사를 줄거리로 정리했어요.</p>
    <ol class="steps">${steps.map(([where, t, d]) => `<li><div class="ev-h"><b>${esc(t)}</b> <span class="where">${esc(where)}</span></div><p>${d}</p></li>`).join('')}</ol></section>`;
}

function chapterSections(): string {
  // 본편(엔딩 포함) 먼저, 그다음 포스트게임 · 사이드 스토리
  const order = [...CHAPTERS.chapters].sort((a, b) => Number(!!(a as { side?: boolean }).side) - Number(!!(b as { side?: boolean }).side) || a.n - b.n);
  return order.map((c) => {
    const side = (c as { side?: boolean }).side;
    const tag = side ? (c.title.startsWith('포스트게임') ? '<span class="tag post">포스트게임</span>' : '<span class="tag side">사이드</span>') : '<span class="tag main">본편</span>';
    const evs = CHAPTERS.events.filter((e) => e.chapter === c.n);
    const body = evs.map((e) => {
      const ev = e as typeof e & { give?: Record<string, number>; toast?: string; ending?: boolean; bgm?: string; walkIn?: unknown };
      const b = ev.battle as { cast: string; team?: [string, number][]; reward?: number } | undefined;
      const meta = [
        `📍 ${esc(mapName(ev.map))}`,
        ev.needs.length ? `조건: ${esc(needTxt(ev.needs))}` : '조건 없음 (처음부터)',
        ev.gate ? `🚧 이 사건 전까지 <b>${esc(mapName(ev.gate.map))}</b> 막힘 — “${esc(ev.gate.msg)}”` : '',
      ].filter(Boolean).map((m) => `<div>${m}</div>`).join('');
      const battle = b ? `<div class="battle">⚔️ 배틀: <b>${esc(who(b.cast).name)}</b>${who(b.cast).title ? ` <small>(${esc(who(b.cast).title)})</small>` : ''} ${team(b.team)}${b.reward ? ` · 상금 ${b.reward}G` : ''}</div>` : '';
      const give = ev.give ? `<div class="give">🎁 받는 것: ${Object.entries(ev.give).map(([k, n]) => `${esc(itemName(k))} ×${n}`).join(', ')}</div>` : '';
      const toast = ev.toast ? `<div class="give">💬 알림: ${esc(ev.toast)}</div>` : '';
      return `<article class="ev" id="ev-${esc(ev.id)}">
        <div class="ev-h"><b>${esc(ev.id)}</b>${ev.ending ? ' <span class="tag end">🎬 엔딩</span>' : ''}</div>
        <div class="meta">${meta}</div>
        ${lines(ev.scene as string[][])}
        ${battle}
        ${ev.after?.length ? `<div class="sub">배틀 · 사건 뒤</div>${lines(ev.after as string[][])}` : ''}
        ${give}${toast}
      </article>`;
    }).join('');
    return `<section id="ch-${c.n}"><h2>${esc(c.title)} ${tag}</h2>${body || '<p class="note">사건 없음</p>'}</section>`;
  }).join('');
}

function gyms(): string {
  const rows = GYM_ORDER.map((g, i) => {
    const t = TRAINERS[g.leader];
    if (!t) return '';
    return `<article class="ev"><div class="ev-h"><b>${i + 1}. ${esc(t.name)}</b> <small>${esc(t.title)}</small> <span class="where">📍 ${esc(mapName(g.town))} · ${esc(itemName(g.badge))}</span></div>
      <div class="battle">팀: ${team(t.team as [string, number][])} · 상금 ${t.reward ?? 0}G</div>
      <div class="sub">도전할 때</div>${say(t.name, t.intro as string[] | undefined, '#c0442a')}
      <div class="sub">졌을 때</div>${say(t.name, t.defeat as string[] | undefined, '#c0442a')}
      <div class="sub">그 뒤</div>${say(t.name, t.after as string[] | undefined, '#c0442a')}</article>`;
  }).join('');
  const league = ['elite1', 'elite2', 'elite3', 'elite4', 'champion'].map((id) => {
    const t = TRAINERS[id];
    if (!t) return '';
    return `<article class="ev"><div class="ev-h"><b>${esc(t.name)}</b> <small>${esc(t.title)}</small></div>
      <div class="battle">팀: ${team(t.team as [string, number][])}</div>
      ${say(t.name, t.intro as string[] | undefined, '#6a4ab0')}<div class="sub">졌을 때</div>${say(t.name, t.defeat as string[] | undefined, '#6a4ab0')}</article>`;
  }).join('');
  return `<section id="gyms"><h2>도장 관장 8명 <span class="tag main">본편</span></h2>${rows}</section>
    <section id="league"><h2>루미 리그 · 사천왕과 챔피언 <span class="tag post">포스트게임</span></h2>${league}
    <p class="note">엔딩 뒤: 강해진 관장 8명 재대결 (최종 진화 6마리 · Lv.60~74 · 관장마다 하루 한 번) · 도감 완성 시 루미 마스터 재대결.</p></section>`;
}

function riddleVillage(): string {
  type Q = { name?: string; q: string; choices: string[]; answer: number; hint?: string; intro?: string[]; solved?: string[]; explain?: string; locked?: string[] };
  const R = riddles as unknown as { _about: string; town: string; villagers: Q[]; door: Q; gymQuiz: Record<string, Q> };
  const qa = (q: Q) => `<div class="riddle"><div>❓ ${esc(q.q)}</div><ol class="choices">${q.choices.map((c, i) => `<li${i === q.answer ? ' class="ok"' : ''}>${esc(c)}${i === q.answer ? ' ✅' : ''}</li>`).join('')}</ol>
    ${q.hint ? `<div class="note">힌트: ${esc(q.hint)}</div>` : ''}${q.explain ? `<div class="note">풀이: ${esc(q.explain)}</div>` : ''}</div>`;
  const vill = R.villagers.map((v, i) => `<article class="ev"><div class="ev-h"><b>${i + 1}. ${esc(v.name)}</b> <span class="where">보상 150G</span></div>
    ${say(v.name ?? '', v.intro, '#8a5a2a')}${qa(v)}<div class="sub">맞혔을 때</div>${say(v.name ?? '', v.solved, '#8a5a2a')}</article>`).join('');
  const door = R.door;
  const quiz = Object.entries(R.gymQuiz).map(([id, q]) => `<article class="ev"><div class="ev-h"><b>${esc(TRAINERS[id]?.name ?? id)}</b> <small>도장 관원 · 맞히면 승부 없이 통과 (상금 절반), 틀리면 배틀</small></div>${qa(q)}</article>`).join('');
  return `<section id="riddle"><h2>3장 곁가지 · 수수께끼 마을 ${esc(mapName(R.town))} <span class="tag main">본편</span></h2>
    <p class="note">${esc(R._about)}</p>${vill}
    <article class="ev"><div class="ev-h"><b>🕳️ ${esc(door.name ?? '오래된 우물')}</b> <span class="where">8명을 다 풀어야 열림 → 정답이면 도장 안으로</span></div>
      <div class="sub">아직 잠겼을 때</div>${say(door.name ?? '우물', door.locked, '#556')}${qa(door)}<div class="sub">맞혔을 때</div>${say(door.name ?? '우물', door.solved, '#556')}</article>
    ${quiz}</section>`;
}

function legends(): string {
  const KIND: Record<string, string> = { talk: '💬 대화', visit: '🔎 조사', offer: '🎒 재료 건네기', party: '🐾 파티 조건', order: '🔥 순서 퍼즐', riddle: '❓ 수수께끼', guardian: '⚔️ 수호자 배틀', legend: '🌟 전설 조우' };
  return `<section id="legend"><h2>전설 루미 사이드 퀘스트 <span class="tag side">사이드</span></h2>${Object.values(LEGEND_QUESTS).map((q) => {
    const qq = q as typeof q & { need?: { badges?: number; level?: number } };
    return `<article class="ev"><div class="ev-h"><b>${esc(q.icon ?? '')} ${esc(q.title)}</b> <span class="where">${esc(spName(q.species))} Lv.${q.level} · 시작 조건: 배지 ${qq.need?.badges ?? 0}개${qq.need?.level ? ` · 루미 Lv.${qq.need.level}` : ''}</span></div>
      <ol class="steps">${q.steps.map((s) => {
        const st = s as unknown as { kind: string; map?: string; name?: string; lines?: string[]; hint?: string; q?: string; choices?: string[]; answer?: number;
          items?: Record<string, number>; type?: string; minLv?: number; names?: string[]; order?: number[]; time?: string; wait?: string; fail?: string;
          trainer?: { name: string; title?: string; team?: [string, number][]; reward?: number; intro?: string[]; defeat?: string[] } };
        const need = [
          st.items ? `필요: ${Object.entries(st.items).map(([k, n]) => `${esc(itemName(k))} ×${n}`).join(', ')}` : '',
          st.type ? `필요: Lv.${st.minLv ?? 1} 이상 ${esc(st.type)} 타입 루미를 파티에` : '',
          st.names && st.order ? `정답 순서: ${st.order.map((i) => esc(st.names![i])).join(' → ')}` : '',
          st.time === 'night' ? '밤(19시 이후)에만' : '',
          st.wait ? `조건이 안 되면: “${esc(st.wait)}”` : '', st.fail ? `틀리면: “${esc(st.fail)}”` : '',
        ].filter(Boolean).map((t) => `<div class="note">${t}</div>`).join('');
        const tr = st.trainer ? `<div class="battle">⚔️ <b>${esc(st.trainer.name)}</b> ${st.trainer.title ? `<small>(${esc(st.trainer.title)})</small>` : ''} ${team(st.trainer.team)}${st.trainer.reward ? ` · 상금 ${st.trainer.reward}G` : ''}</div>${say(st.trainer.name, st.trainer.intro, '#c0442a')}${st.trainer.defeat?.length ? `<div class="sub">졌을 때</div>${say(st.trainer.name, st.trainer.defeat, '#c0442a')}` : ''}` : '';
        return `<li><div class="ev-h">${esc(KIND[st.kind] ?? st.kind)} ${st.name ? `<b>${esc(st.name)}</b>` : ''} ${st.map ? `<span class="where">📍 ${esc(mapName(st.map))}</span>` : ''}</div>
          ${st.hint ? `<div class="note">할 일: ${esc(st.hint)}</div>` : ''}${need}${say(st.name ?? '', st.lines, '#7a5a20')}${tr}
          ${st.q ? `<div class="riddle">❓ ${esc(st.q)}${st.choices ? `<ol class="choices">${st.choices.map((c, i) => `<li${i === st.answer ? ' class="ok"' : ''}>${esc(c)}${i === st.answer ? ' ✅' : ''}</li>`).join('')}</ol>` : ''}</div>` : ''}</li>`;
      }).join('')}</ol></article>`;
  }).join('')}</section>`;
}

function overview(): string {
  const flow = [
    '프롤로그 — 열다섯 살 생일, 엄마의 휴대폰 선물, 마을회관에서 파트너 선택, 라이벌과 첫 승부',
    ...GYM_ORDER.slice(0, 7).map((g, i) => `${i + 1}번째 도장 — ${mapName(g.town)} ${TRAINERS[g.leader]?.name ?? g.leader}`),
    '7장 · 별마루산의 밤 — 성간단 총수 흑야 격파 → 전설 별무리 포획 = 본편 엔딩',
    '포스트게임 — 8번째 관장 → 20번 도로 라이벌 → 루미 리그 사천왕 · 챔피언 → 관장 재대결 · 별의 요람 · 네 개의 탑 · 태초의 선율',
  ];
  const cast = Object.entries(CAST).map(([, c]) => `<li><b style="color:${c.color ?? '#333'}">${esc(c.name)}</b>${c.title ? ` — ${esc(c.title)}` : ''}</li>`).join('');
  return `<section id="overview"><h2>한눈에 보기</h2><ol>${flow.map((f) => `<li>${esc(f)}</li>`).join('')}</ol>
    <h3>등장인물</h3><ul class="cast"><li><b style="color:#3a8ad0">라이벌 (한결 / 새봄)</b> — 주인공과 반대 성별의 소꿉친구</li>${cast}</ul></section>`;
}

/** 새 탭으로 열기 — 팝업이 막히면 false */
export function openAdminStoryPage(): boolean {
  const toc = [['overview', '한눈에 보기'], ['prologue', '프롤로그'],
    ...[...CHAPTERS.chapters].sort((a, b) => Number(!!(a as { side?: boolean }).side) - Number(!!(b as { side?: boolean }).side) || a.n - b.n).map((c) => [`ch-${c.n}`, c.title]), ['gyms', '도장 관장'], ['riddle', '수수께끼 마을'], ['league', '루미 리그'], ['legend', '전설 퀘스트']];
  const lineCount = CHAPTERS.events.reduce((n, e) => n + e.scene.reduce((m, s) => m + s.length - 1, 0) + (e.after ?? []).reduce((m, s) => m + s.length - 1, 0), 0);
  const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>루미 스텔라 · 스토리 대본 (운영자)</title><style>
*{box-sizing:border-box}body{margin:0;font:15px/1.65 'Pretendard','Apple SD Gothic Neo','Malgun Gothic',sans-serif;background:#f6f1e6;color:#2b2520}
nav{position:fixed;top:0;left:0;bottom:0;width:230px;overflow:auto;background:#3b2f25;color:#f3e6cf;padding:16px 10px}
nav h1{font-size:15px;margin:0 6px 12px}nav a{display:block;color:#f3e6cf;text-decoration:none;padding:4px 8px;border-radius:6px;font-size:13px}nav a:hover{background:#5a4838}
main{margin-left:230px;padding:24px 32px 80px;max-width:1000px}
h2{margin:36px 0 12px;padding-bottom:6px;border-bottom:2px solid #d8c8a8;font-size:20px}h3{margin:18px 0 6px}
.note{color:#7a6a58;font-size:13px;margin:4px 0}.tag{font-size:11px;padding:2px 8px;border-radius:10px;color:#fff;vertical-align:middle}
.main{background:#4fae4a}.post{background:#d09a20}.side{background:#5a88c8}.end{background:#e0608a}
.ev{background:#fffaf0;border:1px solid #e6d8bc;border-radius:10px;padding:12px 16px;margin:10px 0}
.ev-h{margin-bottom:4px}.where{color:#7a6a58;font-size:13px;margin-left:6px}.meta{font-size:13px;color:#5a4a3a;margin-bottom:6px}
.talk{border-left:3px solid #e0d0b0;padding-left:10px;margin:6px 0}.line{display:flex;gap:10px;margin:3px 0}.line b{flex:0 0 150px;text-align:right;font-size:13px}
.sub{font-size:12px;font-weight:700;color:#9a8a70;margin-top:8px}.battle{background:#fbe9e2;border-radius:8px;padding:6px 10px;margin:6px 0;font-size:14px}
.give{background:#e8f3e1;border-radius:8px;padding:4px 10px;margin:4px 0;font-size:13px}.mon{display:inline-block;background:#fff;border:1px solid #e6c8b8;border-radius:12px;padding:0 8px;margin:1px;font-size:13px}
.riddle{background:#eef2fa;border-radius:8px;padding:8px 12px;margin:6px 0}.choices{margin:4px 0}.choices .ok{font-weight:700;color:#2a7a2a}
.steps>li{margin:8px 0}.cast{columns:2}
@media (max-width:800px){nav{position:static;width:auto}main{margin:0;padding:16px}.line{flex-direction:column;gap:0}.line b{text-align:left;flex:none}.cast{columns:1}}
@media print{nav{display:none}main{margin:0}}
</style></head><body>
<nav><h1>📜 스토리 대본</h1>${toc.map(([id, t]) => `<a href="#${esc(id)}">${esc(t)}</a>`).join('')}
<p class="note" style="color:#cbb">사건 ${CHAPTERS.events.length}개 · 대사 ${lineCount}줄<br>게임 데이터에서 바로 만든 페이지예요.</p></nav>
<main><p class="note">운영자 전용 · ${esc(new Date().toLocaleString('ko-KR'))} 기준</p>
${overview()}${prologue()}${chapterSections()}${gyms()}${riddleVillage()}${legends()}</main></body></html>`;
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
  const w = window.open(url, '_blank');
  if (!w) { URL.revokeObjectURL(url); return false; }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}
