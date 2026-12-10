// 운영자 전용: 배경음악 배정표를 새 브라우저 탭으로 (휴대폰 › 관리자 › 운영 현황 › 🎵 BGM 표)
//   누구(배틀 상대) · 어디(맵) · 언제(시간 · 사건 · 연출) 에 어떤 곡이 나오는지 — bgm.json · tracks.ts · chapters.json 에서 바로 그림
//   ▶ 버튼은 게임 창(이 탭을 연 창)의 음악 엔진으로 미리듣기 → 게임 탭을 닫으면 미리듣기도 안 됨
import { CHAPTERS, REGION_MAPS, TRAINERS } from '@shared/data';
import legendQuests from '@shared/data/legend_quests.json';
import { TRACKS } from '../audio/tracks';
import { BGM_TABLE, battleMusic, pickMapTrack, trainerRule } from '../audio/bgmRules';
import { music } from '../audio/Music';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const sec = (id: string) => { const t = TRACKS[id]; return t ? Math.round((t.bars * 4 * 60) / t.bpm) : 0; };
const title = (id: string) => TRACKS[id]?.title ?? `(없는 곡: ${id})`;
const chip = (id: string) => `<span class="trk" title="${esc(id)}">${esc(title(id))}</span>`;
const btn = (id: string, then?: string, label = '▶') => `<button class="play" data-id="${esc(id)}"${then ? ` data-then="${esc(then)}"` : ''} title="게임 창에서 미리듣기">${label}</button>`;
/** EventDirector.ts 와 같은 목록 (성간단 인물이 말을 꺼내는 사건은 그림자 테마) */
const VILLAIN_CAST = new Set(['boss', 'c1', 'c2', 'c3', 'c4', 'sci1', 'grunt_m', 'grunt_f', 'elite_m', 'elite_f']);

const KIND: Record<string, string> = { farm: '🌾 농장', town: '🏘️ 마을', route: '🛤️ 도로', area: '🌲 야외 지역', cave: '⛰️ 동굴 · 탑', room: '🏠 실내 · 도장' };

/** 곡마다 쓰이는 곳을 모아 곡 목록에 '쓰이는 곳' 으로 보여 줌 */
const usedBy: Record<string, string[]> = {};
const use = (id: string, where: string) => { (usedBy[id] ??= []).push(where); };

function whoSection(): string {
  // 실제 게임 데이터의 상대 칭호 → 어떤 규칙에 걸리는지
  const people: Record<string, Set<string>> = {};
  const add = (title?: string, name?: string) => {
    if (!title) return;
    const r = trainerRule(title);
    const key = r?.label ?? BGM_TABLE.trainerDefault.label;
    (people[key] ??= new Set()).add(name && !/^(소녀|소년)$/.test(title) ? `${title} ${name}` : title);
  };
  for (const t of Object.values(TRAINERS)) add(t.title, t.name);
  for (const c of Object.values(CHAPTERS.cast)) add(c.title, c.name);
  JSON.stringify(legendQuests, (_k, v) => { if (v && typeof v === 'object' && v.title && v.team) add(v.title, v.name); return v; });

  const rows = [...BGM_TABLE.trainers, BGM_TABLE.trainerDefault].map((r) => {
    use(r.track, `배틀 · ${r.label}`); use(r.sting, `조우 · ${r.label}`);
    const who = [...(people[r.label] ?? [])];
    return `<tr><td><b>${esc(r.label)}</b>${'match' in r ? `<div class="sub">칭호에 ‘${esc(String(r.match).replace(/\$$/, '').replace(/\|/g, '’ · ‘'))}’</div>` : ''}</td>
      <td>${chip(r.sting)} ${btn(r.sting)}</td><td>${chip(r.track)} ${btn(r.track)}</td><td>${btn(r.sting, r.track, '▶ 스팅→배틀')}</td>
      <td class="who">${who.length ? who.slice(0, 14).map((w) => `<span class="mon">${esc(w)}</span>`).join(' ') + (who.length > 14 ? ` <small>외 ${who.length - 14}</small>` : '') : '<small>(지금 데이터엔 없음)</small>'}</td></tr>`;
  }).join('');
  const legend = [BGM_TABLE.myth, BGM_TABLE.legend].map((r) => {
    use(r.track, `배틀 · ${r.label}`); use(r.sting, `조우 · ${r.label}`);
    return `<tr><td><b>${esc(r.label)}</b></td><td>${chip(r.sting)} ${btn(r.sting)}</td><td>${chip(r.track)} ${btn(r.track)}</td><td>${btn(r.sting, r.track, '▶ 스팅→배틀')}</td><td class="who"><small>${r === BGM_TABLE.myth ? '태초의 루미' : '전설 루미 (야생으로 만났을 때)'}</small></td></tr>`;
  }).join('');
  const wild = Object.entries(BGM_TABLE.wild).map(([z, w]) => {
    use(w.track, `야생 · ${w.label}`);
    return `<tr><td><b>${esc(w.label)}</b><div class="sub">${esc(z)}</div></td><td>${chip(BGM_TABLE.wildSting)}</td><td>${chip(w.track)} ${btn(w.track)}</td><td>${btn(BGM_TABLE.wildSting, w.track, '▶ 스팅→배틀')}</td></tr>`;
  }).join('');
  use(BGM_TABLE.wildSting, '조우 · 야생 루미');
  return `<section id="who"><h2>⚔️ 누구와 싸우나 — 배틀 상대별 곡</h2>
    <p class="note">상대를 만나면 <b>조우 스팅(짧은 효과음 곡)</b>이 한 번 울리고, 스팅이 끝나는 바로 그 박자에 <b>배틀 곡</b>이 이어져요. 위에서부터 차례로 보고 처음 맞는 칭호의 곡이 나옵니다 (‘· 재대결’ 은 떼고 비교).</p>
    <table><tr><th>상대</th><th>조우 스팅</th><th>배틀 곡</th><th>이어 듣기</th><th>해당하는 사람들</th></tr>${rows}${legend}</table>
    <h3>🌿 야생 루미 — 만난 곳에 따라</h3>
    <p class="note">야생 루미는 풀숲 · 동굴 · 물 위(파도타기) · 낚시에서만 나와요. 풀숲은 그 맵의 지형(초원 / 숲 · 습지 / 설원 / 화산 / 사막)에 따라 곡이 달라요.</p>
    <table><tr><th>장소</th><th>조우 스팅</th><th>배틀 곡</th><th>이어 듣기</th></tr>${wild}</table></section>`;
}

function whereSection(): string {
  const groups: Record<string, string[]> = {};
  for (const [id, m] of Object.entries(REGION_MAPS)) {
    const { track, why } = pickMapTrack({ id, kind: m.kind, biome: m.biome, tier: m.tier, interior: m.interior });
    use(track, m.name);
    const night = m.kind !== 'room' && !m.interior && TRACKS[track]?.night !== false;
    (groups[m.kind] ??= []).push(`<tr><td>${esc(m.name)} <small class="sub">${esc(id)}</small></td><td>${chip(track)} ${btn(track)}</td><td class="sub">${esc(why)}</td><td class="sub">${night ? '🌙 밤엔 느리고 부드럽게' : ''}</td></tr>`);
  }
  const order = ['farm', 'town', 'route', 'area', 'cave', 'room'];
  return `<section id="where"><h2>🗺️ 어디에서 — 맵별 곡</h2>
    <p class="note">마을은 18곳 모두 전용 곡이 있어요 (bgm.json 의 maps). 나머지는 맵 종류 · 지형 규칙으로 정해져요.</p>
    ${order.filter((k) => groups[k]).map((k) => `<h3>${KIND[k] ?? k} <small>${groups[k].length}곳</small></h3><table><tr><th>맵</th><th>곡</th><th>정해진 이유</th><th>밤</th></tr>${groups[k].join('')}</table>`).join('')}</section>`;
}

function whenSection(): string {
  const fixed: [string, string, string][] = [
    ['title', '타이틀 화면', '게임을 켰을 때'],
    ['victory', '배틀 승리', '마지막 상대를 쓰러뜨리거나 루미를 잡았을 때 → 끝나면 그 맵의 곡으로'],
    ['jingle_heal', '회복 (한 번)', '루미 센터 · 집에서 쉬기 · 회복 아이템 → 끝나면 원래 곡으로'],
    ['jingle_badge', '배지 획득 (한 번)', '관장을 이기고 배틀 화면이 닫힌 직후'],
    ['crisis', '위기', '스토리 모드에서 성간단이 일을 벌이고 있는 맵에 들어갔을 때 (맵 곡 대신)'],
    ['villain', '성간단 사건', '성간단 인물이 말을 꺼내는 스토리 사건 (곡 지정이 없을 때)'],
    ['rival', '소꿉친구 사건', '소꿉친구가 말을 꺼내는 스토리 사건 (곡 지정이 없을 때)'],
    ['omen', '태초의 숨결', '태초의 루미가 깨어나는 장면'],
    ['ending', '엔딩', '본편 엔딩 크레딧'],
    ['homecoming', '다녀왔어 (한 번)', '엔딩 뒤 집으로 돌아왔을 때'],
  ];
  for (const [id, what] of fixed) use(id, what);
  const evs = CHAPTERS.events.map((ev) => {
    const speaker = ev.battle?.cast ?? ev.scene[0]?.[0] ?? '';
    const bgm = ev.bgm ?? (VILLAIN_CAST.has(speaker) ? 'villain' : speaker === 'rival' ? 'rival' : ev.ending ? 'league' : '');
    if (!bgm && !ev.afterBgm && !ev.battle) return '';
    if (bgm) use(bgm, `사건 ${ev.id}`);
    const bt = ev.battle ? battleMusic({ kind: 'trainer', title: ev.battle.rival ? '소꿉친구' : CHAPTERS.cast[ev.battle.cast]?.title }) : null;
    return `<tr><td>${ev.chapter}장 <small class="sub">${esc(ev.id)}</small></td><td>${esc(REGION_MAPS[ev.map]?.name ?? ev.map)}</td>
      <td>${bgm ? `${chip(bgm)} ${btn(bgm)}${ev.bgm ? '' : ' <small class="sub">(말하는 사람 기준)</small>'}` : '<small class="sub">맵 곡 그대로</small>'}</td>
      <td>${bt ? `${chip(bt.track)} ${btn(bt.sting!, bt.track, '▶')}` : ''}</td><td>${ev.afterBgm ? chip(ev.afterBgm) : ''}</td></tr>`;
  }).filter(Boolean).join('');
  return `<section id="when"><h2>⏰ 언제 — 시간 · 연출 · 스토리 사건</h2>
    <h3>🌗 낮과 밤</h3>
    <p class="note">밤(19:00 ~ 06:00)에는 바깥 맵의 곡이 <b>8% 느려지고 높은 소리가 부드럽게 깎여</b> 조용한 밤 분위기가 돼요. 실내 · 배틀 곡 · 짧은 곡은 그대로예요. 맵 곡은 3초마다 다시 확인해서 시간이 바뀌면 자연스럽게 넘어가요.</p>
    <h3>🎬 정해진 순간</h3>
    <table><tr><th>곡</th><th>언제</th><th></th></tr>${fixed.map(([id, what, when]) => `<tr><td>${chip(id)}<div class="sub">${esc(what)}</div></td><td>${esc(when)}</td><td>${btn(id)}</td></tr>`).join('')}</table>
    <h3>📜 스토리 사건</h3>
    <p class="note">사건이 시작되면 ‘사건 곡’, 승부가 있으면 상대에 맞는 배틀 곡, 끝난 뒤 ‘사건 뒤 곡’ 이 있으면 그 곡으로 바뀌어요.</p>
    <table><tr><th>사건</th><th>장소</th><th>사건 곡</th><th>승부 곡</th><th>사건 뒤 곡</th></tr>${evs}</table></section>`;
}

function listSection(): string {
  const rows = Object.values(TRACKS).map((t) => {
    const u = usedBy[t.id] ?? [];
    return `<tr><td>${btn(t.id)}</td><td><b>${esc(t.title)}</b><div class="sub">${esc(t.id)}</div></td><td>${t.bpm}</td><td>${t.once ? '한 번' : '반복'} · ${sec(t.id)}초</td>
      <td class="who">${u.length ? [...new Set(u)].slice(0, 10).map((w) => `<span class="mon">${esc(w)}</span>`).join(' ') + (u.length > 10 ? ` <small>외 ${new Set(u).size - 10}</small>` : '') : '<small>(배정 없음)</small>'}</td></tr>`;
  }).join('');
  return `<section id="list"><h2>🎵 전체 곡 목록 <small>${Object.keys(TRACKS).length}곡</small></h2>
    <p class="note">모든 곡은 파일이 아니라 악보(tracks.ts · tracks2.ts)를 브라우저가 실시간으로 연주해요. 이 게임을 위해 새로 쓴 곡이에요.</p>
    <table><tr><th></th><th>곡</th><th>BPM</th><th>길이</th><th>쓰이는 곳</th></tr>${rows}</table></section>`;
}

/** BGM 표 페이지 HTML (게임 데이터에서 바로 만듦) */
export function buildAdminBgmHtml(): string {
  for (const k of Object.keys(usedBy)) delete usedBy[k];
  // 미리듣기 다리: 새 탭(같은 출처)에서 window.opener.__lumiBgm 으로 게임 창의 음악 엔진을 씀
  (window as unknown as { __lumiBgm?: unknown }).__lumiBgm = {
    preview: (id: string, then?: string) => music.preview(id, then),
    stop: () => music.endPreview(),
  };
  const who = whoSection(), where = whereSection(), when = whenSection(), list = listSection();
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>🎵 BGM 배정표 · 루미 스텔라</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><style>
body{margin:0;font:15px/1.55 system-ui,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;background:#f6f0e4;color:#3a2e22}
nav{position:fixed;top:0;left:0;bottom:0;width:210px;background:#3a2e22;color:#f6f0e4;padding:16px;box-sizing:border-box;overflow:auto}
nav h1{font-size:18px;margin:0 0 12px}nav a{display:block;color:#f6e0b0;text-decoration:none;padding:4px 0}
main{margin-left:210px;padding:20px 32px 80px;max-width:1200px}
h2{margin:36px 0 12px;padding-bottom:6px;border-bottom:2px solid #d8c8a8;font-size:20px}h3{margin:20px 0 6px}
.note{color:#7a6a58;font-size:13px;margin:4px 0 8px}.sub{color:#9a8a70;font-size:12px}
table{border-collapse:collapse;width:100%;background:#fffaf0;border:1px solid #e6d8bc;border-radius:8px;margin:6px 0 14px}
th,td{padding:6px 10px;border-bottom:1px solid #efe4cc;text-align:left;vertical-align:top;font-size:14px}th{background:#efe2c6;font-size:13px}
.trk{display:inline-block;background:#3a2e22;color:#ffe9b0;border-radius:10px;padding:1px 9px;font-size:13px}td:first-child{min-width:150px}
.mon{display:inline-block;background:#fff;border:1px solid #e6c8b8;border-radius:12px;padding:0 8px;margin:1px;font-size:12px}
.play{border:0;background:#4fae4a;color:#fff;border-radius:12px;padding:2px 10px;cursor:pointer;font-size:12px;white-space:nowrap}.play:hover{background:#3a8a36}
.play.on{background:#e0608a}#bar{position:fixed;right:16px;bottom:16px;background:#3a2e22;color:#fff;border-radius:14px;padding:10px 14px;box-shadow:0 4px 16px #0004;font-size:14px}
#bar button{margin-left:8px;border:0;border-radius:10px;padding:4px 12px;cursor:pointer;background:#e0608a;color:#fff}
.flow{display:flex;gap:8px;align-items:center;flex-wrap:wrap;background:#fffaf0;border:1px solid #e6d8bc;border-radius:10px;padding:10px 14px}.flow b{background:#efe2c6;border-radius:8px;padding:2px 8px}
@media (max-width:800px){nav{position:static;width:auto}main{margin:0;padding:16px}}
</style></head><body>
<nav><h1>🎵 BGM 배정표</h1><a href="#flow">배틀 흐름</a><a href="#who">⚔️ 누구 (상대별)</a><a href="#where">🗺️ 어디 (맵별)</a><a href="#when">⏰ 언제 (시간 · 사건)</a><a href="#list">🎵 전체 곡 목록</a>
<p class="sub" style="color:#cbb">곡 ${Object.keys(TRACKS).length}개 · 게임 데이터에서 바로 만든 페이지예요.<br>▶ 는 게임 탭에서 소리가 나요.</p></nav>
<main><p class="note">운영자 전용 · ${esc(new Date().toLocaleString('ko-KR'))} 기준 · 배정을 바꾸려면 <code>client/src/audio/bgm.json</code></p>
<section id="flow"><h2>⚡ 배틀이 걸렸을 때</h2><div class="flow"><b>풀숲 · 시선이 마주침</b> → <b>조우 스팅 (1~2마디)</b> + 화면 전환 연출 → <b>배틀 곡</b> (스팅이 끝나는 박자에 끊김 없이) → <b>승리!</b> → <b>맵 곡</b> (관장이면 배지 획득 → 맵 곡)</div>
<p class="note">음악을 꺼 둔 경우엔 예전처럼 짧은 ‘삐빅’ 효과음만 나요.</p></section>
${who}${where}${when}${list}</main>
<div id="bar">🎧 <span id="now">미리듣기 대기 중</span><button id="stop">■ 멈추고 원래 곡으로</button></div>
<script>
const bridge = () => { try { return (window.opener && window.opener.__lumiBgm) || (window.parent !== window && window.parent.__lumiBgm) || null; } catch (e) { return null; } };
const now = document.getElementById('now');
document.addEventListener('click', (e) => {
  const b = e.target.closest('.play'); if (!b) return;
  const m = bridge(); if (!m) { alert('게임 탭이 닫혔거나 새로고침됐어요. 게임에서 이 페이지를 다시 열어 주세요.'); return; }
  document.querySelectorAll('.play.on').forEach((x) => x.classList.remove('on')); b.classList.add('on');
  m.preview(b.dataset.id, b.dataset.then || undefined);
  const row = b.closest('tr'); now.textContent = '재생 중: ' + (b.dataset.then ? b.dataset.id + ' → ' + b.dataset.then : b.dataset.id);
});
document.getElementById('stop').onclick = () => { const m = bridge(); if (m) m.stop(); document.querySelectorAll('.play.on').forEach((x) => x.classList.remove('on')); now.textContent = '미리듣기 대기 중'; };
window.addEventListener('pagehide', () => { const m = bridge(); if (m) m.stop(); });
</script></body></html>`;
  return html;
}

/** 새 탭으로 BGM 표 열기 (클릭 안에서 바로 불러야 팝업이 안 막힘). 실패하면 false */
export function openAdminBgmPage(): boolean {
  const html = buildAdminBgmHtml();
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
  const w = window.open(url, '_blank');
  if (!w) { URL.revokeObjectURL(url); return false; }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}
