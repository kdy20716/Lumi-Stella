// 운영자 전용: 배경음악 배정표를 새 브라우저 탭으로 (휴대폰 › 관리자 › 운영 현황 › 🎵 BGM 표)
//   누구(배틀 상대) · 어디(맵) · 언제(시간 · 사건 · 연출) 에 어떤 곡이 나오는지 — bgm.json · tracks.ts · chapters.json 에서 바로 그림
//   그림은 게임 에셋을 그대로 씀: 인물 일러스트 · 픽셀 초상화 · 배틀 배경 · 월드맵 · 루미 스프라이트
//   게임 화면 위 덮는 창(iframe)으로 열고, ▶ 버튼은 게임 창의 음악 엔진(window.parent.__lumiBgm)으로 미리듣기
import { CHAPTERS, REGION_MAPS, TRAINERS } from '@shared/data';
import legendQuests from '@shared/data/legend_quests.json';
import { TRACKS } from '../audio/tracks';
import { BGM_TABLE, battleMusic, pickMapTrack, trainerRule } from '../audio/bgmRules';
import { music } from '../audio/Music';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const sec = (id: string) => { const t = TRACKS[id]; return t ? Math.round((t.bars * 4 * 60) / t.bpm) : 0; };
const title = (id: string) => TRACKS[id]?.title ?? `(없는 곡: ${id})`;
/** 새 탭(blob 주소)에서도 그림이 보이게 게임 주소 기준 절대 경로로 */
let A = 'assets/';
const portrait = (id: string, cls = 'pt') => `<img class="${cls}" src="${A}portraits/${esc(id)}.png" alt="" loading="lazy" onerror="this.remove()">`;
/** 인물 일러스트(큰 그림) → 없으면 픽셀 초상화 */
const art = (id: string) => `<img class="art" src="${A}illust/${esc(id)}.jpg" alt="" loading="lazy" onerror="this.onerror=null;this.src='${A}portraits/${esc(id)}.png';this.classList.add('px')">`;
const lumi = (id: string, big = false) => `<span class="lumi${big ? ' big' : ''}" style="background-image:url('${A}lumi/${big ? 'big_' : ''}${esc(id)}.png')"></span>`;
const play = (id: string, then?: string, label = '▶') => `<button class="play" data-id="${esc(id)}"${then ? ` data-then="${esc(then)}"` : ''} data-name="${esc(then ? `${title(id)} → ${title(then)}` : title(id))}" title="게임 창에서 미리듣기">${label}</button>`;
/** 곡 이름 + 미리듣기 한 줄 */
const trk = (id: string, tag = '') => `<div class="trk">${play(id)}<div><b>${esc(title(id))}</b><small>${tag ? `${esc(tag)} · ` : ''}${TRACKS[id]?.bpm ?? '?'} BPM · ${TRACKS[id]?.once ? '한 번' : `${sec(id)}초 반복`}</small></div></div>`;
/** EventDirector.ts 와 같은 목록 (성간단 인물이 말을 꺼내는 사건은 그림자 테마) */
const VILLAIN_CAST = new Set(['boss', 'c1', 'c2', 'c3', 'c4', 'sci1', 'grunt_m', 'grunt_f', 'elite_m', 'elite_f']);

/** 곡마다 쓰이는 곳을 모아 곡 목록에 '쓰이는 곳' 으로 보여 줌 */
const usedBy: Record<string, string[]> = {};
const use = (id: string, where: string) => { (usedBy[id] ??= []).push(where); };

// ── 그림 고르기 ──────────────────────────────────────
/** 상대 규칙별 대표 그림 (일러스트 id) */
const RULE_ART: Record<string, string> = {
  battle_master: 'champion', battle_boss: 'villain_boss', battle_admin: 'villain_c1', battle_villain: 'grunt_m', battle_rival: 'rival_m',
  battle_champion: 'champion', battle_leader: 'leader_harbor', battle_gymtrainer: 'ace_f', battle_guardian: 'explorer', battle_riddle: 'res_maple_1',
  battle_casino: 'gentleman', battle_trainer: 'tr_ranger_f',
};
/** 규칙 label 로 대표 그림을 고를 때 (같은 곡을 쓰는 규칙이 둘 이상이면) */
const LABEL_ART: Record<string, string> = { '사천왕': 'elite1', '도전의 탑 주인': 'gentleman', '숲속 폐저택의 창백한 소녀': 'lady' };
/** 야생 지역 → 배틀 배경 · 대표 루미 · 색 보정 */
const ZONE_ART: Record<string, { bg: string; mon: string; filter?: string }> = {
  grass: { bg: 'bg_grass', mon: 'saerok' }, forest: { bg: 'bg_grass', mon: 'posil', filter: 'hue-rotate(-25deg) saturate(1.3) brightness(.8)' },
  ground: { bg: 'bg_town', mon: 'kongkong' }, cave: { bg: 'bg_cave', mon: 'jagal' }, water: { bg: 'bg_water', mon: 'pongpong' },
  snow: { bg: 'bg_snow', mon: 'poreureu' }, volcano: { bg: 'bg_summit', mon: 'busit', filter: 'sepia(.8) hue-rotate(-35deg) saturate(2.4) brightness(.85)' },
  desert: { bg: 'bg_sand', mon: 'ikkigom' }, cosmic: { bg: 'bg_origin', mon: 'astra' },
};
/** 마을 → 그 마을 사람 초상화 */
const townFace = (id: string) => (id === 'farm' ? 'player' : id === 'town' ? 'mayor' : `res_${id}_1`);
/** 월드맵(720×480) 위 위치를 잘라 보여 줌 (맵 좌표는 360×240 기준) */
const mapCrop = (x: number, y: number) => {
  const px = x * 2, py = y * 2;
  return `<div class="crop"><div class="wm" style="background-image:url('${A}ui/worldmap.png');left:calc(50% - ${px}px);top:calc(50% - ${py}px)"></div><i class="pin"></i></div>`;
};

function flowSection(): string {
  const step = (img: string, t: string, d: string) => `<div class="step"><div class="sart">${img}</div><b>${t}</b><small>${d}</small></div>`;
  return `<section id="flow"><h2><span>⚡</span> 배틀이 걸렸을 때</h2>
    <div class="flow">
      ${step(`<div class="bgimg" style="background-image:url('${A}battle/bg_grass.png')">${lumi('saerok')}</div>`, '① 만남', '풀숲에서 루미가 튀어나오거나 트레이너와 눈이 마주침')}
      <div class="arrow">→</div>
      ${step(`<div class="sting">♪♪</div>`, '② 조우 스팅', '1~2마디 짧은 곡 + 화면 전환 연출 (상대마다 다름)')}
      <div class="arrow">→</div>
      ${step(`<div class="bgimg" style="background-image:url('${A}battle/bg_cave.png')">${portrait('leader_harbor', 'pt big')}</div>`, '③ 배틀 곡', '스팅이 끝나는 바로 그 박자에 끊김 없이 이어짐')}
      <div class="arrow">→</div>
      ${step(`<div class="sting win">🏆</div>`, '④ 승리!', '이기거나 잡으면 승리 곡 → 그 맵의 곡 (관장이면 배지 획득 곡)')}
    </div>
    <p class="note">음악을 꺼 둔 경우엔 예전처럼 짧은 ‘삐빅’ 효과음만 나요. 아래 카드의 <b>▶ 스팅 → 배틀</b> 버튼으로 실제 흐름 그대로 들어 볼 수 있어요.</p></section>`;
}

function whoSection(): string {
  // 실제 게임 데이터의 상대 → 어떤 규칙에 걸리는지 (칭호 · 이름 · 초상화)
  const people: Record<string, Map<string, string>> = {};
  const add = (ttl?: string, name?: string, sprite?: string) => {
    if (!ttl) return;
    const key = trainerRule(ttl)?.label ?? BGM_TABLE.trainerDefault.label;
    const m = (people[key] ??= new Map());
    const k = name && !/^(소녀|소년)$/.test(ttl) ? `${ttl} ${name}` : ttl;
    if (!m.has(k)) m.set(k, sprite ?? '');
  };
  for (const t of Object.values(TRAINERS)) add(t.title, t.name, t.sprite);
  for (const c of Object.values(CHAPTERS.cast)) add(c.title, c.name, c.sprite);
  add('소꿉친구', '한결', 'rival_m'); add('소꿉친구', '새봄', 'rival_f');   // 라이벌은 주인공 성별에 따라 한결 / 새봄
  JSON.stringify(legendQuests, (_k, v) => { if (v && typeof v === 'object' && v.title && v.team) add(v.title, v.name, v.sprite); return v; });

  const card = (r: { label: string; track: string; sting: string; match?: string }, hero: string, extra = '') => {
    use(r.track, `배틀 · ${r.label}`); use(r.sting, `조우 · ${r.label}`);
    const who = [...(people[r.label] ?? new Map()).entries()];
    const faces = [...new Set(who.map(([, s]) => s).filter(Boolean))].slice(0, 6);
    return `<article class="card who" data-search="${esc(`${r.label} ${who.map(([n]) => n).join(' ')}`)}">
      <div class="hero${r.track === 'battle_master' ? ' gold' : ''}">${hero}${r.track === 'battle_master' ? '<span class="badge">👑 엔딩 뒤</span>' : ''}<div class="faces">${faces.map((s) => portrait(s)).join('')}</div></div>
      <div class="body"><h3>${esc(r.label)}</h3>${r.match ? `<p class="sub">칭호에 ‘${esc(String(r.match).replace(/\$$/, '').replace(/\|/g, '’ · ‘'))}’ 이(가) 들어가면</p>` : ''}${extra}
        ${trk(r.sting, '조우 스팅')}${trk(r.track, '배틀 곡')}
        <div class="row">${play(r.sting, r.track, '▶ 스팅 → 배틀 이어 듣기')}</div>
        ${who.length ? `<details><summary>해당하는 상대 ${who.length}명</summary><div class="chips">${who.map(([n, s]) => `<span class="chip">${s ? portrait(s, 'pt mini') : ''}${esc(n)}</span>`).join('')}</div></details>` : '<p class="sub">지금 데이터엔 해당하는 상대가 없어요</p>'}
      </div></article>`;
  };
  const rules = [...BGM_TABLE.trainers, BGM_TABLE.trainerDefault].map((r) => card(r, art(LABEL_ART[r.label] ?? RULE_ART[r.track] ?? 'player'))).join('');
  const legends = [
    card(BGM_TABLE.legend, `<div class="bgimg" style="background-image:url('${A}battle/bg_summit.png')">${lumi('stella', true)}</div>`, '<p class="sub">별무리 · 스텔라 · 해랑 · 화륜 … 야생으로 만났을 때</p>'),
    card(BGM_TABLE.myth, `<div class="bgimg" style="background-image:url('${A}battle/bg_origin.png')">${lumi('onnuri', true)}</div>`, '<p class="sub">태초의 방 · 제네시스</p>'),
  ].join('');
  const wild = Object.entries(BGM_TABLE.wild).map(([z, w]) => {
    use(w.track, `야생 · ${w.label}`);
    const za = ZONE_ART[z] ?? ZONE_ART.grass;
    return `<article class="card zone"><div class="bgimg" style="background-image:url('${A}battle/${za.bg}.png')${za.filter ? `;filter:${za.filter}` : ''}"></div><div class="zmon">${lumi(za.mon)}</div>
      <div class="body"><h3>${esc(w.label)}</h3>${trk(w.track, '배틀 곡')}<div class="row">${play(BGM_TABLE.wildSting, w.track, '▶ 스팅 → 배틀')}</div></div></article>`;
  }).join('');
  use(BGM_TABLE.wildSting, '조우 · 야생 루미');
  return `<section id="who"><h2><span>⚔️</span> 누구와 싸우나 — 상대별 곡</h2>
    <p class="note">위에서부터 차례로 보고 <b>처음 맞는 칭호</b>의 곡이 나와요 (‘· 재대결’ 은 떼고 비교). 카드 아래 ‘해당하는 상대’ 를 펼치면 실제 게임 속 인물이 나와요.</p>
    <input class="search" data-for="#who .who" placeholder="🔍 상대 · 칭호 검색 (예: 관장, 세나, 성간단)">
    <div class="grid">${rules}</div>
    <h3 class="h3">🌟 전설 · 환상의 루미</h3><div class="grid">${legends}</div>
    <h3 class="h3">🌿 야생 루미 — 만난 곳에 따라</h3>
    <p class="note">야생 루미는 풀숲 · 동굴 · 물 위(파도타기) · 낚시에서만 나와요. 풀숲은 그 맵의 지형(초원 / 숲 · 습지 / 설원 / 화산 / 사막)에 따라 곡이 달라요. 조우 스팅은 모두 <b>${esc(title(BGM_TABLE.wildSting))}</b>.</p>
    <div class="grid zones">${wild}</div></section>`;
}

function whereSection(): string {
  const towns: string[] = [];
  const byTrack: Record<string, { why: string; maps: string[] }> = {};
  const KIND_ICON: Record<string, string> = { route: '🛤️', area: '🌲', cave: '⛰️', room: '🏠', town: '🏘️', farm: '🌾' };
  for (const [id, m] of Object.entries(REGION_MAPS)) {
    const { track, why } = pickMapTrack({ id, kind: m.kind, biome: m.biome, tier: m.tier, interior: m.interior });
    use(track, m.name);
    if (m.kind === 'town' || m.kind === 'farm') {
      towns.push(`<article class="card town" data-search="${esc(`${m.name} ${title(track)}`)}">${mapCrop(m.x, m.y)}<div class="tface">${portrait(townFace(id))}</div>
        <div class="body"><h3>${esc(m.name)} <small class="sub">${esc(id)}</small></h3>${trk(track, why)}<p class="sub">🌙 밤엔 8% 느리고 부드럽게</p></div></article>`);
    } else {
      const g = (byTrack[track] ??= { why, maps: [] });
      g.maps.push(`<span class="chip">${KIND_ICON[m.kind] ?? ''} ${esc(m.name)}</span>`);
    }
  }
  const groups = Object.entries(byTrack).sort((a, b) => b[1].maps.length - a[1].maps.length).map(([track, g]) => `<article class="card place" data-search="${esc(`${title(track)} ${g.maps.join(' ').replace(/<[^>]+>/g, '')}`)}">
      <div class="body">${trk(track, g.why)}<details${g.maps.length <= 8 ? ' open' : ''}><summary>이 곡이 흐르는 곳 ${g.maps.length}곳</summary><div class="chips">${g.maps.join('')}</div></details></div></article>`).join('');
  return `<section id="where"><h2><span>🗺️</span> 어디에서 — 맵별 곡</h2>
    <h3 class="h3">🏘️ 마을 · 농장 <small>${towns.length}곳 · 마을마다 전용 곡</small></h3>
    <input class="search" data-for="#where .town" placeholder="🔍 마을 검색">
    <div class="grid towns">${towns.join('')}</div>
    <h3 class="h3">🛤️ 도로 · 야외 · 동굴 · 실내 <small>곡별로 묶어 보기</small></h3>
    <input class="search" data-for="#where .place" placeholder="🔍 맵 이름 · 곡 검색 (예: 3번 도로, 동굴)">
    <div class="grid places">${groups}</div></section>`;
}

function whenSection(): string {
  const fixed: [string, string, string, string][] = [
    ['title', '타이틀 화면', '게임을 켰을 때', art('player')],
    ['victory', '배틀 승리', '마지막 상대를 쓰러뜨리거나 루미를 잡았을 때 → 끝나면 그 맵의 곡으로', `<div class="sting win">🏆</div>`],
    ['jingle_heal', '회복 (한 번)', '루미 센터 · 집에서 쉬기 · 회복 아이템 → 끝나면 원래 곡으로', art('nurse')],
    ['jingle_badge', '배지 획득 (한 번)', '관장을 이기고 배틀 화면이 닫힌 직후', art('leader')],
    ['crisis', '위기', '스토리 모드에서 성간단이 일을 벌이고 있는 맵에 들어갔을 때 (맵 곡 대신)', art('grunt_f')],
    ['villain', '성간단 사건', '성간단 인물이 말을 꺼내는 스토리 사건 (곡 지정이 없을 때)', art('villain_c2')],
    ['rival', '소꿉친구 사건', '소꿉친구가 말을 꺼내는 스토리 사건 (곡 지정이 없을 때)', art('rival_f')],
    ['omen', '태초의 숨결', '태초의 루미가 깨어나는 장면', `<div class="bgimg" style="background-image:url('${A}battle/bg_origin.png')">${lumi('onnuri', true)}</div>`],
    ['ending', '엔딩', '본편 엔딩 크레딧', art('champion')],
    ['homecoming', '다녀왔어 (한 번)', '엔딩 뒤 집으로 돌아왔을 때', art('mom')],
  ];
  for (const [id, what] of fixed) use(id, what);
  const moments = fixed.map(([id, what, when, img]) => `<article class="card moment"><div class="hero">${img}</div><div class="body"><h3>${esc(what)}</h3><p class="sub">${esc(when)}</p>${trk(id)}</div></article>`).join('');
  const evs = CHAPTERS.events.map((ev) => {
    const speaker = ev.battle?.cast ?? ev.scene[0]?.[0] ?? '';
    const bgm = ev.bgm ?? (VILLAIN_CAST.has(speaker) ? 'villain' : speaker === 'rival' ? 'rival' : ev.ending ? 'league' : '');
    if (!bgm && !ev.afterBgm && !ev.battle) return '';
    if (bgm) use(bgm, `사건 ${ev.id}`);
    const sp = speaker === 'rival' ? 'rival_m' : CHAPTERS.cast[speaker]?.sprite ?? '';
    const who = speaker === 'rival' ? '소꿉친구' : CHAPTERS.cast[speaker]?.name ?? '';
    const bt = ev.battle ? battleMusic({ kind: 'trainer', title: ev.battle.rival ? '소꿉친구' : CHAPTERS.cast[ev.battle.cast]?.title }) : null;
    return `<tr><td class="ch">${ev.chapter}장</td><td><div class="spk">${sp ? portrait(sp, 'pt mini') : ''}<div><b>${esc(who || ev.id)}</b><small>${esc(REGION_MAPS[ev.map]?.name ?? ev.map)} · ${esc(ev.id)}</small></div></div></td>
      <td>${bgm ? `${play(bgm)} ${esc(title(bgm))}${ev.bgm ? '' : ' <small class="sub">(말하는 사람 기준)</small>'}` : '<small class="sub">맵 곡 그대로</small>'}</td>
      <td>${bt ? `${play(bt.sting!, bt.track)} ${esc(title(bt.track))}` : ''}</td><td>${ev.afterBgm ? `${play(ev.afterBgm)} ${esc(title(ev.afterBgm))}` : ''}</td></tr>`;
  }).filter(Boolean).join('');
  return `<section id="when"><h2><span>⏰</span> 언제 — 시간 · 연출 · 스토리 사건</h2>
    <div class="daynight">
      <div class="dn day" style="background-image:url('${A}battle/bg_town.png')"><b>☀️ 낮 06:00 ~ 19:00</b><span>맵 곡을 원래 빠르기 · 밝은 소리 그대로</span></div>
      <div class="dn night" style="background-image:url('${A}battle/bg_town.png')"><b>🌙 밤 19:00 ~ 06:00</b><span>바깥 맵 곡이 8% 느려지고 높은 소리가 부드럽게 깎여요 · 실내 · 배틀 곡은 그대로</span></div>
    </div>
    <p class="note">맵 곡은 3초마다 다시 확인해서 시간이 바뀌면 자연스럽게 넘어가요.</p>
    <h3 class="h3">🎬 정해진 순간</h3><div class="grid moments">${moments}</div>
    <h3 class="h3">📜 스토리 사건</h3>
    <p class="note">사건이 시작되면 ‘사건 곡’, 승부가 있으면 상대에 맞는 배틀 곡(스팅부터), 끝난 뒤 ‘사건 뒤 곡’ 이 있으면 그 곡으로 바뀌어요.</p>
    <div class="tablewrap"><table><tr><th>장</th><th>누가 · 어디서</th><th>사건 곡</th><th>승부 곡</th><th>사건 뒤 곡</th></tr>${evs}</table></div></section>`;
}

/** 곡 분류 (목록 필터) */
function category(id: string): string {
  if (id.startsWith('enc_')) return '스팅';
  if (id.startsWith('battle_')) return '배틀';
  if (id.startsWith('jingle_') || id === 'victory' || id === 'homecoming') return '짧은 곡';
  if (id.startsWith('town') || ['hometown', 'city', 'snow', 'harbor', 'island'].includes(id)) return '마을';
  if (id.startsWith('route') || ['cave', 'mystic', 'challenge'].includes(id)) return '필드';
  return '이벤트 · 실내';
}

function listSection(): string {
  const cats = ['전체', '마을', '필드', '배틀', '스팅', '짧은 곡', '이벤트 · 실내'];
  const rows = Object.values(TRACKS).map((t) => {
    const u = [...new Set(usedBy[t.id] ?? [])];
    return `<tr data-cat="${esc(category(t.id))}" data-search="${esc(`${t.title} ${t.id} ${u.join(' ')}`)}"><td>${play(t.id)}</td><td><b>${esc(t.title)}</b><div class="sub">${esc(t.id)}</div></td><td><span class="cat">${esc(category(t.id))}</span></td><td>${t.bpm}</td><td>${t.once ? '한 번' : '반복'} · ${sec(t.id)}초</td>
      <td>${u.length ? `<div class="chips">${u.slice(0, 8).map((w) => `<span class="chip">${esc(w)}</span>`).join('')}${u.length > 8 ? `<small class="sub">외 ${u.length - 8}</small>` : ''}</div>` : '<small class="sub">(배정 없음)</small>'}</td></tr>`;
  }).join('');
  return `<section id="list"><h2><span>🎵</span> 전체 곡 목록 <small>${Object.keys(TRACKS).length}곡</small></h2>
    <p class="note">모든 곡은 파일이 아니라 악보(tracks.ts · tracks2.ts)를 브라우저가 실시간으로 연주해요. 이 게임을 위해 새로 쓴 곡이에요.</p>
    <div class="filters">${cats.map((c, i) => `<button class="fcat${i ? '' : ' on'}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}<input class="search" data-for="#list tr[data-cat]" placeholder="🔍 곡 · 장소 검색"></div>
    <div class="tablewrap"><table><tr><th></th><th>곡</th><th>분류</th><th>BPM</th><th>길이</th><th>쓰이는 곳</th></tr>${rows}</table></div></section>`;
}

const CSS = `
:root{--bg:#f4ecdc;--card:#fffaf0;--ink:#3a2e22;--sub:#8a7a64;--line:#e6d8bc;--acc:#4fae4a;--pink:#e0608a;--dark:#2a2019}
*{box-sizing:border-box}body{margin:0;font:15px/1.55 system-ui,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;background:var(--bg);color:var(--ink)}
header.top{position:relative;height:210px;background:#2a3a20 center/cover no-repeat;image-rendering:pixelated;display:flex;align-items:flex-end;overflow:hidden}
header.top::after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,#0000 20%,#1a120bcc 100%)}
header.top .in{position:relative;z-index:1;padding:20px 32px;color:#fff;width:100%;max-width:1240px;margin:0 auto}
header.top h1{margin:0;font-size:30px;text-shadow:0 2px 0 #0008}header.top p{margin:4px 0 10px;opacity:.85;font-size:14px}
.stats{display:flex;gap:8px;flex-wrap:wrap}.stats span{background:#fff2;backdrop-filter:blur(4px);border:1px solid #fff4;border-radius:20px;padding:3px 12px;font-size:13px}
nav.tabs{position:sticky;top:0;z-index:5;background:var(--dark);display:flex;gap:4px;padding:6px 24px;overflow:auto}
nav.tabs a{color:#f6e0b0;text-decoration:none;padding:6px 14px;border-radius:16px;font-size:14px;white-space:nowrap}nav.tabs a:hover,nav.tabs a.on{background:#f6e0b0;color:var(--dark)}
main{max-width:1240px;margin:0 auto;padding:8px 24px 120px}
h2{margin:40px 0 10px;font-size:22px;display:flex;align-items:center;gap:10px}h2 span{display:inline-grid;place-items:center;width:38px;height:38px;border-radius:12px;background:var(--dark);font-size:20px}
.h3{margin:26px 0 8px;font-size:17px}.h3 small,h2 small{color:var(--sub);font-weight:400;font-size:13px}
.note{color:var(--sub);font-size:13px;margin:4px 0 12px}.sub{color:var(--sub);font-size:12px;margin:2px 0}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;overflow:hidden;box-shadow:0 2px 0 #e2d2b0;display:flex;flex-direction:column;transition:transform .15s}
.card:hover{transform:translateY(-2px)}.card .body{padding:12px 14px 14px;display:flex;flex-direction:column;gap:8px}.card h3{margin:0;font-size:16px}
.hero{position:relative;height:150px;background:linear-gradient(160deg,#f7e6c4,#e9d2a6);overflow:hidden}
.hero.gold{background:linear-gradient(160deg,#ffe9a0,#d9a030)}.hero.gold::after{content:'';position:absolute;inset:0;box-shadow:inset 0 0 0 4px #e8b830,inset 0 0 30px #b8801888}
.badge{position:absolute;left:8px;top:8px;background:#2a2019d0;color:#ffe9a0;border-radius:12px;padding:2px 10px;font-size:12px;z-index:1}
.art{width:100%;height:100%;object-fit:cover;object-position:50% 12%}.art.px{object-fit:contain;image-rendering:pixelated;padding:12px}
.faces{position:absolute;right:6px;bottom:6px;display:flex;gap:2px}.faces .pt{width:30px;height:34px;background:#fffc;border-radius:8px;border:1px solid #fff}
.pt{image-rendering:pixelated;object-fit:contain}.pt.mini{width:20px;height:22px;vertical-align:middle;margin-right:4px}.pt.big{width:72px;height:80px}
.bgimg{position:relative;width:100%;height:100%;min-height:120px;background:center/cover no-repeat;image-rendering:pixelated;display:flex;align-items:flex-end;justify-content:center}
.lumi{display:inline-block;width:32px;height:32px;background-repeat:no-repeat;background-position:0 0;image-rendering:pixelated;transform:scale(2.6);transform-origin:bottom center;margin-bottom:10px}
.lumi.big{width:96px;height:96px;transform:scale(1.35)}
.zone{position:relative}.zone .bgimg{height:120px}.zmon{position:absolute;left:0;right:0;top:54px;display:flex;justify-content:center;pointer-events:none}
.trk{display:flex;gap:10px;align-items:center;background:#f3e7cf;border-radius:12px;padding:6px 10px}.trk b{display:block;font-size:14px}.trk small{color:var(--sub);font-size:11px}
.play{border:0;background:var(--acc);color:#fff;border-radius:20px;padding:4px 11px;cursor:pointer;font-size:12px;white-space:nowrap;flex:none;box-shadow:0 2px 0 #2f7a2c}
.play:hover{filter:brightness(1.1)}.play.on{background:var(--pink);box-shadow:0 2px 0 #a03a5c}.row .play{width:100%;padding:7px;font-size:13px}
details summary{cursor:pointer;font-size:13px;color:#6a5a44}.chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}
.chip{display:inline-flex;align-items:center;background:#fff;border:1px solid #e6c8b8;border-radius:12px;padding:1px 8px;font-size:12px}
.crop{position:relative;height:110px;overflow:hidden;border-bottom:1px solid var(--line);background:#7ab8d8}.wm{position:absolute;width:720px;height:480px;image-rendering:pixelated}
.pin{position:absolute;left:50%;top:50%;width:14px;height:14px;margin:-7px;border-radius:50%;background:var(--pink);border:3px solid #fff;box-shadow:0 0 0 4px #e0608a55;animation:pulse 1.6s infinite}
@keyframes pulse{50%{box-shadow:0 0 0 9px #e0608a22}}
.town{position:relative}.tface{position:absolute;right:10px;top:72px;background:var(--card);border:2px solid var(--line);border-radius:12px;padding:2px}.tface .pt{width:44px;height:50px;display:block}
.flow{display:flex;align-items:stretch;gap:8px;flex-wrap:wrap}.flow .arrow{align-self:center;font-size:24px;color:var(--sub)}
.step{flex:1 1 180px;background:var(--card);border:1px solid var(--line);border-radius:16px;overflow:hidden;display:flex;flex-direction:column}.step b{padding:8px 12px 0}.step small{padding:0 12px 12px;color:var(--sub)}
.sart{height:110px;display:flex}.sart>*{flex:1}
.sting{display:grid;place-items:center;font-size:40px;color:#fff;background:linear-gradient(135deg,#3a2e22,#7a4a8a);letter-spacing:-6px}.sting.win{background:linear-gradient(135deg,#f0b030,#e0608a);letter-spacing:0}
.moment .hero{height:130px}.hero>.sting,.hero>.bgimg{height:100%}
.daynight{display:grid;grid-template-columns:1fr 1fr;gap:14px}.dn{position:relative;min-height:130px;border-radius:16px;overflow:hidden;background:center/cover;image-rendering:pixelated;display:flex;flex-direction:column;justify-content:flex-end;padding:14px;color:#fff}
.dn::before{content:'';position:absolute;inset:0;background:linear-gradient(180deg,#0000,#0009)}.dn.night{filter:none}.dn.night::before{background:linear-gradient(180deg,#0a1440cc,#000c)}
.dn b,.dn span{position:relative;text-shadow:0 1px 2px #000}.dn span{font-size:13px;opacity:.9}
.tablewrap{overflow:auto;border-radius:14px;border:1px solid var(--line)}table{border-collapse:collapse;width:100%;background:var(--card)}
th,td{padding:7px 10px;border-bottom:1px solid #efe4cc;text-align:left;vertical-align:middle;font-size:14px}th{background:#efe2c6;font-size:12px;position:sticky;top:0}
td.ch{font-weight:700;white-space:nowrap}.spk{display:flex;gap:6px;align-items:center}.spk small{display:block;color:var(--sub);font-size:11px}
.cat{font-size:11px;background:var(--dark);color:#f6e0b0;border-radius:10px;padding:1px 8px;white-space:nowrap}
.search{width:100%;max-width:420px;padding:8px 14px;border-radius:20px;border:1px solid var(--line);background:#fff;font-size:14px;margin:0 0 12px}
.filters{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:10px}.filters .search{margin:0 0 0 auto;max-width:280px}
.fcat{border:1px solid var(--line);background:#fff;border-radius:16px;padding:4px 12px;cursor:pointer;font-size:13px}.fcat.on{background:var(--dark);color:#f6e0b0;border-color:var(--dark)}
#bar{position:fixed;left:50%;transform:translateX(-50%);bottom:16px;z-index:9;display:flex;align-items:center;gap:12px;background:var(--dark);color:#fff;border-radius:30px;padding:8px 10px 8px 18px;box-shadow:0 6px 24px #0005;font-size:14px;max-width:calc(100vw - 24px)}
#bar #now{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#bar button{border:0;border-radius:20px;padding:6px 14px;cursor:pointer;background:var(--pink);color:#fff;white-space:nowrap}
.eq{display:flex;gap:2px;align-items:flex-end;height:16px}.eq i{width:3px;background:#f6e0b0;height:4px;border-radius:2px}
.playing .eq i{animation:eq .8s infinite ease-in-out}.playing .eq i:nth-child(2){animation-delay:.2s}.playing .eq i:nth-child(3){animation-delay:.4s}.playing .eq i:nth-child(4){animation-delay:.1s}
@keyframes eq{50%{height:16px}}.hide{display:none!important}
@media (max-width:700px){header.top{height:170px}header.top h1{font-size:22px}main{padding:8px 12px 120px}.daynight{grid-template-columns:1fr}.flow .arrow{display:none}}
`;

const SCRIPT = `
const bridge = () => { try { return (window.opener && window.opener.__lumiBgm) || (window.parent !== window && window.parent.__lumiBgm) || null; } catch (e) { return null; } };
const bar = document.getElementById('bar'), now = document.getElementById('now');
const setNow = (t) => { now.textContent = t || '미리듣기 대기 중 · ▶ 를 누르면 바로 소리가 나요'; bar.classList.toggle('playing', !!t); };
document.addEventListener('click', (e) => {
  const b = e.target.closest('.play');
  if (b) {
    const m = bridge(); if (!m) { alert('음악 엔진을 찾지 못했어요. 창을 닫고 휴대폰에서 다시 열어 주세요.'); return; }
    document.querySelectorAll('.play.on').forEach((x) => x.classList.remove('on')); b.classList.add('on');
    m.preview(b.dataset.id, b.dataset.then || undefined); setNow('♪ ' + b.dataset.name); return;
  }
  const f = e.target.closest('.fcat');
  if (f) { document.querySelectorAll('.fcat').forEach((x) => x.classList.toggle('on', x === f)); applyList(); }
});
document.getElementById('stop').onclick = () => { const m = bridge(); if (m) m.stop(); document.querySelectorAll('.play.on').forEach((x) => x.classList.remove('on')); setNow(''); };
window.addEventListener('pagehide', () => { const m = bridge(); if (m) m.stop(); });
function applyList() {
  const cat = (document.querySelector('.fcat.on') || {}).dataset?.cat || '전체';
  const q = (document.querySelector('#list .search').value || '').trim().toLowerCase();
  document.querySelectorAll('#list tr[data-cat]').forEach((r) => r.classList.toggle('hide', (cat !== '전체' && r.dataset.cat !== cat) || (q && !r.dataset.search.toLowerCase().includes(q))));
}
document.querySelectorAll('.search').forEach((inp) => inp.addEventListener('input', () => {
  if (inp.closest('#list')) return applyList();
  const q = inp.value.trim().toLowerCase();
  document.querySelectorAll(inp.dataset.for).forEach((el) => el.classList.toggle('hide', !!q && !(el.dataset.search || el.textContent).toLowerCase().includes(q)));
}));
const tabs = [...document.querySelectorAll('nav.tabs a')];
const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) tabs.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + en.target.id)); }), { rootMargin: '-40% 0px -55% 0px' });
document.querySelectorAll('main section').forEach((s) => io.observe(s));
setNow('');
`;

/** BGM 표 페이지 HTML (게임 데이터에서 바로 만듦) */
export function buildAdminBgmHtml(): string {
  for (const k of Object.keys(usedBy)) delete usedBy[k];
  A = new URL('assets/', location.href).href;
  // 미리듣기 다리: 새 탭(같은 출처)에서 window.opener.__lumiBgm 으로 게임 창의 음악 엔진을 씀
  (window as unknown as { __lumiBgm?: unknown }).__lumiBgm = {
    preview: (id: string, then?: string) => music.preview(id, then),
    stop: () => music.endPreview(),
  };
  const flow = flowSection(), who = whoSection(), where = whereSection(), when = whenSection(), list = listSection();
  const towns = Object.values(REGION_MAPS).filter((m) => m.kind === 'town').length;
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>🎵 BGM 배정표 · 루미 스텔라</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><style>${CSS}</style></head><body>
<header class="top" style="background-image:url('${A}battle/bg_grass.png')"><div class="in"><h1>🎵 BGM 배정표</h1>
<p>누가 · 어디서 · 언제 어떤 곡이 나오는지 한눈에 · 운영자 전용 · ${esc(new Date().toLocaleString('ko-KR'))} 기준</p>
<div class="stats"><span>🎼 ${Object.keys(TRACKS).length}곡</span><span>🏘️ 마을 ${towns}곳 전용 곡</span><span>⚔️ 상대 규칙 ${BGM_TABLE.trainers.length + 1}가지</span><span>🌿 야생 지역 ${Object.keys(BGM_TABLE.wild).length}곳</span><span>✏️ client/src/audio/bgm.json</span></div></div></header>
<nav class="tabs"><a href="#flow">⚡ 배틀 흐름</a><a href="#who">⚔️ 누구</a><a href="#where">🗺️ 어디</a><a href="#when">⏰ 언제</a><a href="#list">🎵 전체 곡</a></nav>
<main>${flow}${who}${where}${when}${list}</main>
<div id="bar"><div class="eq"><i></i><i></i><i></i><i></i></div><span id="now"></span><button id="stop">■ 멈추고 원래 곡으로</button></div>
<script>${SCRIPT}</script></body></html>`;
}

/** BGM 표 열기: 게임 화면 위에 덮는 창(iframe)으로 띄움.
 *  새 탭으로 열면 게임 탭이 뒤로 가려져 브라우저가 오디오 · 타이머를 멈춰 미리듣기 소리가 안 났음 */
export function openAdminBgmPage(): boolean {
  document.getElementById('admin-bgm-ov')?.remove();
  const ov = document.createElement('div');
  ov.id = 'admin-bgm-ov';
  ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#0008;display:flex;flex-direction:column;padding:12px;';
  const close = document.createElement('button');
  close.textContent = '✕ 닫기 (Esc)';
  close.style.cssText = 'align-self:flex-end;margin-bottom:6px;padding:6px 14px;border:0;border-radius:16px;background:#fff;color:#3b2414;font:600 14px sans-serif;cursor:pointer;';
  const frame = document.createElement('iframe');
  frame.style.cssText = 'flex:1;width:100%;border:0;border-radius:12px;background:#fbf4e6;';
  frame.srcdoc = buildAdminBgmHtml();
  const shut = () => { music.endPreview(); ov.remove(); window.removeEventListener('keydown', onKey, true); };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); } };
  close.onclick = shut;
  window.addEventListener('keydown', onKey, true);
  frame.addEventListener('load', () => frame.contentWindow?.addEventListener('keydown', onKey, true));
  ov.append(close, frame);
  document.body.appendChild(ov);
  return true;
}
