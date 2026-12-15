import { readFileSync } from 'node:fs';
// 루미나 지방 생성기: 마을 · 도로 · 랜드마크 지역 · 동굴 층 + 데이터(야생 루미 · 트레이너 · 주민)
import { MapBuilder, G, D, Wt, S, gid } from './lib.mjs';
import { ROW, WOOD, DECOR } from '../art/tiles.mjs';
import { BUILDINGS } from '../art/town.mjs';
import { ADV_BUILDINGS } from '../art/adventure.mjs';
import { rng } from '../art/lib/img.mjs';
import { buildGraph, GYMS } from './region-graph.mjs';
import { caveLayout, caveExits } from './cavegen.mjs';
import { PLACE_GATES } from './region-spec.mjs';
import { ARCS } from './side-stories.mjs';
import { applySpecialRoute } from './route-specials.mjs';

const ALL_B = { ...BUILDINGS, ...ADV_BUILDINGS };
const cells = (key) => { const b = ALL_B[key]; return { w: Math.round(b.w / 16), h: Math.ceil((b.wallH + 7) / 16), door: Math.floor((b.doorX + 7) / 16) }; };
const hashStr = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

// ── 바이옴별 소품 ───────────────────────────────────────
export const TREES = {
  meadow: ['oak', 'pine', 'oak_apple'], forest: ['pine', 'oak', 'pine', 'oak_autumn'], beach: ['palm', 'palm', 'oak'], rocky: ['pine', 'pine', 'dead_tree'],
  snow: ['pine_snow'], desert: ['cactus', 'palm', 'dead_tree'], swamp: ['dead_tree', 'oak', 'pine'], volcano: ['dead_tree', 'dead_tree', 'pine'], city: ['oak', 'oak_apple'],
  distortion: ['dead_tree'],
};
const SCATTER = {
  meadow: [['bush', 6, 2], ['bush_berry', 4, 2], ['rock', 3, 1]], forest: [['bush', 6, 2], ['stump', 4, 1], ['bush_berry', 4, 2]], beach: [['rock', 6, 1], ['bush', 2, 2]],
  rocky: [['rock', 8, 1], ['rock_big', 5, 2]], snow: [['rock', 5, 1], ['rock_big', 2, 2]], desert: [['rock', 6, 1], ['rock_big', 3, 2]],
  swamp: [['reeds', 10, 1], ['stump', 4, 1]], volcano: [['rock_big', 6, 2], ['rock', 6, 1]], city: [['bush', 4, 2], ['planter', 4, 1]], distortion: [['rock_big', 4, 2]],
};
const BATTLE_BG = { meadow: 'grass', forest: 'grass', swamp: 'grass', beach: 'water', rocky: 'grass', snow: 'snow', desert: 'sand', volcano: 'sand', city: 'town', distortion: 'cave' };

// ── 야생 루미 ───────────────────────────────────────────
// 야생 루미: 바이옴마다 어울리는 종 (진화 1단계 위주, 2단계는 깊은 곳에서 가끔)
const POOLS = {
  meadow: ['kongkong', 'poreureu', 'posil', 'n1a', 'n2a', 'n3a', 'n4a', 'n5a', 'a1a', 'a4a', 'g2a', 'l3a', 'y1a'],
  forest: ['posil', 'ikkigom', 'poreureu', 'g1a', 'g3a', 'g4a', 'g5a', 'n2a', 'n3a', 'a3a', 'f5a', 'y1a'],
  beach: ['pongpong', 'mallang', 'poreureu', 'kongkong', 'w1a', 'w2a', 'w3a', 'w5a', 'a1a'],
  rocky: ['jagal', 'ikkigom', 'busit', 'kongkong', 'e1a', 'e2a', 'e3a', 'e4a', 'e5a', 'f2a', 'f3a', 'a4a', 'l4a'],
  snow: ['kongkong', 'ikkigom', 'mallang', 'l2a', 'l3a', 'a2a', 'a4a', 'n1a', 'n5a', 'l4a', 'y2a'],
  desert: ['jagal', 'busit', 'poreureu', 'e1a', 'e5a', 'f1a', 'f2a', 'f3a', 'f4a', 'l5a', 'n5a'],
  swamp: ['pongpong', 'mallang', 'posil', 'w3a', 'w4a', 'e4a', 'g5a'],
  volcano: ['busit', 'jagal', 'f1a', 'f2a', 'f3a', 'f4a', 'e3a'],
  city: ['kongkong', 'poreureu', 'n3a', 'n5a', 'a5a', 'f3a', 'l1a', 'y2a'],
  distortion: ['astra', 'banjjak', 'l2a', 'a5a', 'l1a', 'y2a'],
  // 동굴 테마
  rock: ['jagal', 'ikkigom', 'banjjak', 'e2a', 'e3a', 'a5a'], crystal: ['banjjak', 'jagal', 'l4a', 'l2a', 'l1a'], lava: ['busit', 'jagal', 'f2a', 'f1a', 'f3a'], ice: ['mallang', 'kongkong', 'ikkigom', 'l3a', 'a2a'],
  ruin: ['astra', 'banjjak', 'l2a', 'l5a', 'e5a', 'a5a'],
  dark: ['banjjak', 'ikkigom', 'a5a', 'l1a', 'f3a'], mine: ['jagal', 'ikkigom', 'busit', 'e2a', 'e3a', 'n1a'], sea: ['pongpong', 'mallang', 'w1a', 'w3a', 'w4a', 'w2a'],
  fog: ['g2b', 'g4b', 'g5b', 'a3b', 'l3b', 'y1a', 'posil'],
  abyss: ['a5b', 'e5b', 'l1b', 'l2b', 'f4b', 'astra', 'banjjak'],
};
const RARE = { forest: 'saerok', swamp: 'saerok', beach: 'chalang', sea: 'chalang', volcano: 'morak', lava: 'morak' };
const CREATURES = JSON.parse(readFileSync(new URL('../../shared/data/creatures.json', import.meta.url), 'utf8'));
/** 레벨이 진화 레벨을 넘는 깊은 곳에서는 진화한 모습으로 나옴 */
const grown = (sp, lv) => { let s = sp; for (let k = 0; k < 2; k++) { const e = CREATURES[s]?.evolves; if (e && lv >= e.level + 2) s = e.to; } return s; };
function encounterTable(pool, tier, rareKey, seed = 0) {
  const base = 2 + tier * 5;
  // 맵마다 조금씩 다른 조합 (풀숲마다 새 루미를 만나는 재미)
  const rot = pool.length ? seed % pool.length : 0;
  const pick = [...pool.slice(rot), ...pool.slice(0, rot)].slice(0, 6);
  // 고티어 지역에서도 기본(1단계) 루미를 포획해 도감을 채울 수 있도록 일부 슬롯은 미진화 원종을 유지
  const pickStage = (sp, i) => (i >= 3 && CREATURES[sp]?.evolves ? sp : grown(sp, base));
  const day = pick.map((sp, i) => {
    const chosen = pickStage(sp, i);
    const lvLo = chosen === sp && CREATURES[sp]?.evolves ? Math.max(2, Math.min(base - 2, CREATURES[sp].evolves.level - 2)) : Math.max(2, base - 2);
    const lvHi = chosen === sp && CREATURES[sp]?.evolves ? Math.max(lvLo + 1, Math.min(base, CREATURES[sp].evolves.level)) : base + 2;
    return [chosen, lvLo, lvHi, Math.max(5, 30 - i * 4)];
  });
  const nightExtra = pick.slice(0, 5).map((sp, i) => {
    const chosen = (seed + i) % 2 === 0 ? sp : grown(sp, base);
    const lvLo = chosen === sp && CREATURES[sp]?.evolves ? Math.max(2, Math.min(base - 2, CREATURES[sp].evolves.level - 2)) : Math.max(2, base - 2);
    const lvHi = chosen === sp && CREATURES[sp]?.evolves ? Math.max(lvLo + 1, Math.min(base, CREATURES[sp].evolves.level)) : base + 2;
    return [chosen, lvLo, lvHi, Math.max(5, 22 - i * 3)];
  });
  const night = [['banjjak', Math.max(2, base - 1), base + 2, 18], ...nightExtra];
  if (RARE[rareKey] && tier >= 5) { day.push([RARE[rareKey], base, base + 2, 3]); night.push([RARE[rareKey], base, base + 2, 3]); }
  if (tier >= 7) night.push(['astra', base + 2, base + 4, 2]);
  return { day, night };
}
const FISH_ITEMS = (tier) => [['fish_crucian', 30], ['fish_trout', 25], ['fish_catfish', 15 + tier], ['fish_rainbow', 5 + tier * 2]];

// ── 트레이너 / 주민 ─────────────────────────────────────
// [직함, 필드 도트 시트, 대화창 AI 일러스트 id]
const CLASSES = {
  meadow: [
    ['조련사', 'lass', 'tr_birdkeeper'], ['캠퍼', 'hiker', 'tr_camper_m'],
    ['피크닉걸', 'lass', 'tr_camper_f'], ['화가', 'mio', 'tr_artist'], ['곤충소년', 'bugkid', 'bugkid'],
  ],
  forest: [
    ['레인저', 'woodcutter', 'tr_ranger_m'], ['레인저', 'lass', 'tr_ranger_f'],
    ['닌자', 'ace_m', 'tr_ninja'], ['나무꾼', 'woodcutter', 'woodcutter'], ['곤충소년', 'bugkid', 'bugkid'],
  ],
  beach: [
    ['선원', 'fisher', 'tr_sailor'], ['수영선수', 'swimmer', 'swimmer'],
    ['낚시꾼', 'fisher', 'fisher'], ['피크닉걸', 'lass', 'tr_camper_f'],
  ],
  rocky: [
    ['격투가', 'hiker', 'tr_blackbelt'], ['유적광', 'explorer', 'tr_ruin_maniac'],
    ['광부', 'miner', 'miner'], ['등산가', 'hiker', 'hiker'],
  ],
  snow: [
    ['스키어', 'skier', 'skier'], ['베테랑', 'ace_f', 'tr_veteran_f'],
    ['레인저', 'lass', 'tr_ranger_f'], ['등산가', 'hiker', 'hiker'],
  ],
  desert: [
    ['유적광', 'explorer', 'tr_ruin_maniac'], ['라이더', 'ace_m', 'tr_biker'],
    ['탐험가', 'explorer', 'explorer'], ['베테랑', 'ace_m', 'tr_veteran_m'],
  ],
  swamp: [
    ['초능력자', 'researcher', 'tr_psychic'], ['수집가', 'researcher', 'tr_collector'],
    ['연구원', 'researcher', 'researcher'], ['낚시꾼', 'fisher', 'fisher'],
  ],
  volcano: [
    ['용조련사', 'ace_m', 'tr_dragon_tamer'], ['베테랑', 'ace_m', 'tr_veteran_m'],
    ['격투가', 'hiker', 'tr_blackbelt'], ['광부', 'miner', 'miner'],
  ],
  city: [
    ['라이더', 'ace_m', 'tr_biker'], ['화가', 'mio', 'tr_artist'],
    ['신사', 'gentleman', 'gentleman'], ['숙녀', 'lady', 'lady'],
  ],
  cave: [
    ['유적광', 'explorer', 'tr_ruin_maniac'], ['초능력자', 'researcher', 'tr_psychic'],
    ['용조련사', 'ace_m', 'tr_dragon_tamer'], ['베테랑', 'ace_m', 'tr_veteran_m'], ['광부', 'miner', 'miner'],
  ],
};
/** 도장 속성 말투: 별마루 도장은 새 속성 없이 여러 속성 혼합 팀 */
const typeTalk = (t) => (t === '혼합' ? '여러 속성을 섞은' : `${t ?? ''} 타입`);
const NAMES = ['도현', '서연', '지호', '하은', '민준', '수아', '예준', '지유', '시우', '채원', '주원', '윤서', '건우', '다인', '우진', '나은', '선우', '소율', '현우', '아린', '태민', '가은', '로운', '세아', '준서', '하율', '은호', '서진', '이안', '보민', '재윤', '라희', '동하', '유진', '시안', '태오', '나래', '한빛', '보람', '슬기'];
const LINES = {
  intro: [['눈이 마주쳤으니 승부다!'], ['내 루미 실력 좀 볼래?'], ['여기를 지나가려면 나를 이겨야 해!'], ['오늘 컨디션 최고야. 덤벼!'], ['너도 리그를 목표로 하는구나?']],
  defeat: [['으윽, 졌다...'], ['대단한걸!'], ['다음엔 안 질 거야!'], ['역시 강하네...']],
  after: [['더 강해져서 다시 올게.'], ['이 길 끝에 멋진 곳이 있어.'], ['루미랑 더 친해져야겠다.']],
};
// 예전엔 마을 주민 외형을 여기서 아무거나 골랐음 → 지금은 마을마다 res_<마을>_1/2 (tools/art/residents.mjs)
const VILLAGER_LOOKS = ['villager', 'hana', 'mio', 'teo', 'juni', 'park', 'lass', 'woodcutter', 'lady', 'gentleman', 'researcher'];

/** 생성 마을 주민 대사: 지형별 채집·제작 팁 + 루미나 지방 공통 이야기 */
const BIOME_TIP = {
  meadow: '이 근처 들판엔 민들레랑 산딸기가 많아. 만능 회복약에 산딸기가 들어간대.',
  forest: '숲에선 야생 버섯이 잘 나. 고급 회복약 재료라던데?',
  rocky: '바위가 많아서 철광석 캐기 좋아. 슈퍼 루미볼 재료가 다 여기 있지.',
  snow: '추운 데선 약초가 잘 안 자라. 회복약은 고향 밭에서 넉넉히 만들어 와.',
  beach: '바닷가 바위 밑엔 별가루 결정이 숨어 있기도 해. 전설의 볼 재료래.',
  swamp: '늪지대 풀숲은 깊어서 루미가 자주 튀어나와. 볼 많이 챙겨.',
  desert: '모래바람 불면 앞이 안 보여. 도핑약이라도 챙겨 가.',
  volcano: '화산 근처 흙은 뜨거워서 불꽃고추가 매콤하게 잘 자란다나 봐.',
  city: '도시 사람들은 다 사서 쓰지만, 손으로 만든 볼이 더 잘 잡힌다는 말도 있어.',
};
const TOWN_LORE = [
  '별빛 마을 트레이너들은 자기 밭에서 약을 만들어 다닌다며? 대단해.',
  '배지를 여덟 개 모으면 승리의 길을 지나 루미 리그에 도전할 수 있어.',
  '하늘에서 떨어진 \'별빛의 씨앗\'에서 첫 루미가 태어났다는 옛이야기, 들어 봤어?',
  '세 호수 깊은 곳엔 오래된 루미가 잠들어 있대. 함부로 다가가면 안 된대.',
  '루미 센터는 어느 마을이든 무료야. 그래도 먼 길엔 회복약이 최고지.',
  '도장 관장들은 배지를 줄 때마다 트레이너의 눈빛을 본대.',
];

export function buildRegion() {
  const nodes = buildGraph();
  const builders = [];
  const data = { maps: {}, grass: {}, fish: {}, forage: {}, trainers: {}, npcs: {}, rooms: [] };
  const R0 = rng(777);
  let nameIdx = 0;
  const nextName = () => NAMES[(nameIdx++) % NAMES.length];
  const hands = {}; let arcIdx = 0;

  for (const n of Object.values(nodes)) {
    data.maps[n.id] = { name: n.name, kind: n.kind, biome: n.biome ?? n.theme ?? 'room', x: n.x, y: n.y, tier: n.tier ?? 1 };
    if (n.existing || n.v2) continue;   // 확장 도로(v2)는 맨 마지막에 (기존 이름 · 맵이 그대로 나오게)
    if (n.kind === 'town') builders.push(genTown(n));
    else if (n.kind === 'route') { const m = genRoute(n); applySpecialRoute(n, m); builders.push(m); }
    else if (n.kind === 'area') builders.push(genArea(n));
    else if (n.kind === 'cave') builders.push(genCave(n));
    else if (n.kind === 'room') data.rooms.push({ id: n.id, room: n.room, links: n.links });
  }
  // 체육관 실내 (도시마다 한 곳)
  for (const [town, g] of Object.entries(GYMS)) if (town !== 'windvale') data.rooms.push({ id: `gym_${town}`, room: 'gym', type: g.type, leader: `leader_${town}`, town });
  for (const r of data.rooms) data.maps[r.id] ??= { name: r.room === 'gym' ? `${nodes[r.town].name} 도장` : nodes[r.id]?.name ?? r.id, kind: 'room', biome: 'room', x: nodes[r.town ?? r.id]?.x ?? 0, y: nodes[r.town ?? r.id]?.y ?? 0, tier: nodes[r.town ?? r.id]?.tier ?? 1 };
  genLeaders();
  for (const n of Object.values(nodes)) if (n.v2 && n.kind === 'route') { const m = genRoute(n); applySpecialRoute(n, m); if (n.need) skillGate(m, n); builders.push(m); }
  // ── 비전 기술 지역 (확장분: 기존 맵은 덧붙이기만) ──
  const byId = Object.fromEntries(builders.map((m) => [m.name, m]));
  for (const [id, need] of Object.entries(PLACE_GATES)) { const m = byId[id], back = nodes[id]?.links[0]?.to; if (m && back) skillGate(m, { ends: [back], need }); }
  for (const n of Object.values(nodes)) if (n.deep) {
    const m = genCave(n); if (!n.safe && !n.noOre) enrichDeep(m, n); featureDeep(m, n); builders.push(m); byId[m.name] = m;
    const pm = byId[n.parent]; if (pm) (n.outdoor ? spireEntrance : deepEntrance)(pm, n); else console.warn(`  ! ${n.id}: 부모 맵 ${n.parent} 이(가) 없어요`);
  }
  // 바람골(손으로 만든 마을)에도 호감도 주민 2명
  { const wv = nodes.windvale; if (wv) residents(wv, ['wp_plaza', 'wp_mill']); }
  data.hands = hands;
  return { builders, data, nodes };

  /** 방 하나짜리 깊은 곳의 볼거리: 스텔라의 요람 · 탑 꼭대기 받침대 · 기둥 */
  function featureDeep(m, n) {
    if (!n.chamber) return;
    const cx = Math.floor(m.W / 2), cy = Math.floor(m.H / 2) - 2;
    for (const [dx, dy] of [[-6, -2], [6, -2], [-6, 3], [6, 3]]) m.place(n.feature === 'stella' ? 'crystal' : 'ruin_pillar', cx + dx, cy + dy, { force: true });
    if (n.feature === 'stella') { m.spawn('stella', cx, cy - 1); for (const [dx, dy] of [[-3, -3], [3, -3], [-2, 2], [2, 2]]) m.place('crystal', cx + dx, cy + dy, { force: true }); }
    if (n.feature === 'spire_top') m.place('pedestal', cx, cy - 1, { force: true, props: { interact: `spire_top:${n.spire}`, text: `${n.name.split(' · ')[0]}의 빛받이.\n(여기서 악보대로 오카리나를 불면 탑의 빛이 깨어난다고 한다)` } });
    if (n.spire && !n.feature) m.place('sign', cx + 2, cy + 4, { force: true, props: { interact: 'sign', text: `${n.name.split(' · ')[0]}\n「선율을 아는 자만 위로 오르리라」` } });
    m.reserve(cx - 2, cy - 3, cx + 2, cy + 1);
  }
  /** 탑 입구: 도로 맵의 한적한 빈 땅에 탑을 세우고, 문 앞 한 칸을 밟으면 탑 안으로 */
  function spireEntrance(m, n) {
    const W = m.W, pts = m.warps.map((w) => [(w.x + w.width / 2) / 16, (w.y + w.height / 2) / 16]);
    const ok = (x, y) => m.inb(x, y) && x > 2 && y > 6 && x < W - 3 && y < m.H - 3 && !m.cliff[y * W + x] && !m.cliff[(y - 1) * W + x] && m.terrain[y][x] !== Wt && !m.bridge[y * W + x];
    const cellOf = (o, k) => o.properties.find((p) => p.name === k)?.value;
    const big = new Set(); for (const o of m.objects) { const w = cellOf(o, 'cellW') || 1, h = cellOf(o, 'cellH') || 1; if (w * h < 4 && !cellOf(o, 'interact') && !cellOf(o, 'trainer')) continue; const cx = cellOf(o, 'cellX'), cy = cellOf(o, 'cellY'); for (let y = cy - h + 1; y <= cy; y++) for (let x = cx; x < cx + w; x++) big.add(y * W + x); }
    let best = null, bd = -1;
    for (let y = 9; y < m.H - 5; y++) for (let x = 5; x < W - 5; x++) {
      let fine = true;
      for (let dy = -4; dy <= 2 && fine; dy++) for (let dx = -2; dx <= 2; dx++) if (!ok(x + dx, y + dy) || big.has((y + dy) * W + x + dx) || (dy <= 0 && dy >= -1 && Math.abs(dx) <= 1 && m.reserved[y + dy][x + dx])) { fine = false; break; }
      if (!fine) continue;
      const d = Math.min(...pts.map(([px, py]) => Math.hypot(px - x, py - y)));
      if (d > bd) { bd = d; best = [x, y]; }
    }
    if (!best) { console.warn(`  ! ${n.id}: ${m.name} 에 탑 자리가 없어요`); return; }
    const [x, y] = best;
    const gone = m.objects.filter((o) => { const cx = cellOf(o, 'cellX'), cy = cellOf(o, 'cellY'); return Math.abs(cx - x) <= 2 && cy >= y - 4 && cy <= y + 2; });
    for (const o of gone) { const cx = cellOf(o, 'cellX'), cy = cellOf(o, 'cellY'); if (m.inb(cx, cy)) m.blocked[cy][cx] = false; }
    m.objects = m.objects.filter((o) => !gone.includes(o));
    for (let dy = -1; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (m.terrain[y + dy][x + dx] === G && dy >= 1) m.terrain[y + dy][x + dx] = S;
    m.place('spire', x - 1, y, { w: 3, h: 2, force: true, props: { interact: `spire:${n.spire}`, text: n.desc } });
    m.warp(x, y + 1, 1, 1, n.id, `from_${m.name}`);
    m.spawn(`from_${n.id}`, x, y + 2);
    m.reserve(x - 2, y - 4, x + 2, y + 2);
  }
  /** 마을 주민 2명 (호감도 · 사이드 스토리 · 텃밭 도우미) */
  function residents(n, wps = ['wp_npc1', 'wp_npc2']) {
    hands[n.id] = [];
    for (let k = 1; k <= 2; k++) {
      const id = `${n.id}_npc${k}`;
      const tip = k === 1 ? n.desc : `${n.links.filter((l) => l.type === 'edge').map((l) => nodes[l.to].name.split(' · ')[0]).join(', ')}(으)로 길이 이어져 있어.`;
      const arc = ARCS[arcIdx++ % ARCS.length], fill = (t) => t.replaceAll('{town}', n.name);
      hands[n.id].push(id);
      data.npcs[id] = { id, gen: true, name: nextName(), title: `${n.name} 주민`, sprite: `res_${n.id}_${k}`, speed: 34, color: '#7a8a5a',
        schedule: [{ time: 600, map: n.id, to: wps[k - 1], idle: 'wander', radius: 3 }],
        hand: n.id, story: arc.title, asks: arc.steps.map((st) => ({ item: st.item, qty: st.qty, ask: st.ask.map(fill), thanks: st.thanks.map(fill) })), full: arc.full.map(fill),
        dialogue: { first: [`어서 와, 트레이너! 여기는 ${n.name}이야.`, tip], morning: [tip, BIOME_TIP[n.biome] ?? BIOME_TIP.meadow], afternoon: [tip, BIOME_TIP[n.biome] ?? BIOME_TIP.meadow, TOWN_LORE[(k + n.tier) % TOWN_LORE.length]],
          evening: ['밤엔 풀숲에 다른 루미들이 나온대.', TOWN_LORE[(k * 3 + n.tier) % TOWN_LORE.length]], rain: ['비 오는 날은 물가 루미가 많아져.'],
          random: [n.gym ? `우리 마을 도장 관장은 ${typeTalk(GYMS[n.id]?.type)} 루미를 써. 단단히 준비해!` : '천천히 둘러보고 가!', TOWN_LORE[(k + n.tier * 2) % TOWN_LORE.length]] } };
    }
  }

  /** 막힌 칸을 놓기 전에 주변 3×3 열린 이웃끼리 단절되지 않는지 확인 (통로 막힘 방지) */
  function canSafeBlock(m, cx, cy) {
    if (!m.inb(cx, cy) || m.blocked[cy][cx] || m.reserved[cy][cx]) return false;
    const openN = [];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cx + dx, y = cy + dy;
      if (m.inb(x, y) && !m.blocked[y][x]) openN.push([x, y]);
    }
    if (openN.length <= 1) return false;
    const vis = new Set([`${openN[0][0]},${openN[0][1]}`]);
    const q = [openN[0]];
    while (q.length) {
      const [x, y] = q.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx === cx && ny === cy) continue;
        if (Math.abs(nx - cx) > 1 || Math.abs(ny - cy) > 1) continue;
        const k = `${nx},${ny}`;
        if (!m.inb(nx, ny) || m.blocked[ny][nx] || vis.has(k)) continue;
        vis.add(k); q.push([nx, ny]);
      }
    }
    return openN.every(([x, y]) => vis.has(`${x},${y}`));
  }
  /** 깊은 동굴: 광석이 훨씬 많고, 별가루 결정이 섞여 나옴 */
  function enrichDeep(m, n) {
    const R = rng(hashStr(n.id) ^ 4242);
    const floor = []; for (let y = 3; y < m.H - 2; y++) for (let x = 2; x < m.W - 2; x++) if (!m.blocked[y][x] && !m.reserved[y][x]) floor.push([x, y]);
    const kinds = ['ore_star', 'ore_iron', 'ore_copper', 'ore_star', 'ore_iron'];
    for (let k = 0; k < 14 && floor.length;) {
      const [x, y] = floor.splice(Math.floor(R() * floor.length), 1)[0];
      if (!canSafeBlock(m, x, y)) continue;
      const t = kinds[k % kinds.length]; m.place(t, x, y, { force: true, props: { mine: t.slice(4) } }); m.reserve(x, y, x, y); k++;
    }
  }
  /** 부모 동굴 안: 출입구에서 가장 먼 빈 바닥에 내려가는 구멍 + 둘레 두 칸을 장애물로 빙 둘러 막음 */
  function deepEntrance(m, n) {
    const OBST = { cut: 'vine', smash: 'crack_rock', climb: 'climb_wall' };
    const pts = m.warps.map((w) => [w.x / 16, w.y / 16]);
    const open = (x, y) => m.inb(x, y) && !m.blocked[y][x] && !m.reserved[y][x];
    let best = null, bd = -1;
    for (let y = 5; y < m.H - 5; y++) for (let x = 5; x < m.W - 5; x++) {
      let ok = true; for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) if (!open(x + dx, y + dy)) { ok = false; break; }
      if (!ok) continue;
      const d = Math.min(...pts.map(([px, py]) => Math.hypot(px - x, py - y)));
      if (d > bd) { bd = d; best = [x, y]; }
    }
    if (!best) { console.warn(`  ! ${n.id}: ${m.name} 안에 구멍 자리가 없어요`); return; }
    const [hx, hy] = best;
    m.objects = m.objects.filter((o) => { const cx = o.properties.find((p) => p.name === 'cellX')?.value, cy = o.properties.find((p) => p.name === 'cellY')?.value; return !(Math.abs(cx - hx) <= 2 && Math.abs(cy - hy) <= 2); });
    m.place(n.up ? 'stairs_up' : 'cave_hole', hx, hy, { force: true, block: false });
    m.warp(hx, hy, 1, 1, n.id, `from_${m.name}`);
    m.spawn(`from_${n.id}`, hx, hy + 1);
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== 2) continue;
      const x = hx + dx, y = hy + dy;
      if (!m.inb(x, y) || m.blocked[y][x] || !n.need) continue;
      m.place(OBST[n.need], x, y, { force: true, props: { skill: n.need, interact: `skill:${n.need}` } });
    }
    m.reserve(hx - 2, hy - 2, hx + 2, hy + 2);
  }

  /** 비전 기술 관문: 도로 A 쪽 입구 포켓을 옆 울타리/바위와 장애물 한 줄로 완전히 막아 비전 기술 없이 우회 불가하게 함 */
  function skillGate(m, n) {
    const OBST = { cut: 'vine', smash: 'crack_rock', climb: 'climb_wall', strength: 'boulder', surf: 'water_gate' };
    const w = m.warps.find((x) => x.properties.find((p) => p.name === 'to')?.value === n.ends[0]); if (!w) return;
    const x0 = w.x / 16, y0 = w.y / 16, ww = w.width / 16, hh = w.height / 16;
    const horiz = hh > ww;   // 동 · 서 가장자리 출구 → 길은 가로로 뻗음
    const d = 6;
    const gateCells = horiz
      ? Array.from({ length: hh + 2 }, (_, i) => [x0 === 0 ? d : m.W - 1 - d, y0 - 1 + i])
      : Array.from({ length: ww + 2 }, (_, i) => [x0 - 1 + i, y0 === 0 ? d : m.H - 1 - d]);
    const sideWalls = [];
    if (horiz) {
      const gx = x0 === 0 ? d : m.W - 1 - d;
      const sx0 = x0 === 0 ? 1 : gx, sx1 = x0 === 0 ? gx : m.W - 2;
      for (let x = sx0; x <= sx1; x++) { sideWalls.push([x, y0 - 2], [x, y0 + hh + 1]); }
    } else {
      const gy = y0 === 0 ? d : m.H - 1 - d;
      const sy0 = y0 === 0 ? 1 : gy, sy1 = y0 === 0 ? gy : m.H - 2;
      for (let y = sy0; y <= sy1; y++) { sideWalls.push([x0 - 2, y], [x0 + ww + 1, y]); }
    }
    const clearAt = (x, y) => { m.objects = m.objects.filter((o) => !(o.properties.find((p) => p.name === 'cellX')?.value === x && o.properties.find((p) => p.name === 'cellY')?.value === y)); };
    for (const [x, y] of sideWalls) {
      if (!m.inb(x, y) || m.terrain[y][x] === Wt) continue;
      clearAt(x, y);
      m.place('rock', x, y, { force: true });
    }
    for (const [x, y] of gateCells) {
      if (!m.inb(x, y) || m.terrain[y][x] === Wt) continue;
      clearAt(x, y);
      m.place(OBST[n.need] ?? 'vine', x, y, { force: true, props: { skill: n.need, interact: `skill:${n.need}` } });
    }
  }

  // ── 공통 도우미 ──────────────────────────────────────
  function spread(n, len, lo, hi) { const out = []; for (let i = 0; i < n; i++) out.push(Math.round(lo + ((hi - lo) * (i + 1)) / (n + 1))); return out; }
  /** 변 위의 출구 위치 배정: side → [{link, p}] */
  function sidePositions(node, W, H, opts = {}) {
    const bySide = { N: [], S: [], E: [], W: [] };
    for (const l of node.links) if (l.type === 'edge') bySide[l.side].push(l);
    const res = [];
    for (const [side, ls] of Object.entries(bySide)) {
      if (!ls.length) continue;
      const len = side === 'N' || side === 'S' ? W : H;
      const hi = side === 'E' && opts.eMax ? opts.eMax : side === 'E' || side === 'W' ? (opts.maxY ?? len - 6) : len - 6;
      const lo = side === 'E' || side === 'W' ? (opts.minY ?? 5) : 5;
      spread(ls.length, len, lo, hi).forEach((p, i) => res.push({ link: ls[i], side, p }));
    }
    return res;
  }
  function exitPoint(W, H, side, p) { return side === 'E' ? [W - 1, p] : side === 'W' ? [0, p] : side === 'N' ? [p, 0] : [p, H - 1]; }
  function inward(W, H, side, p, d) { return side === 'E' ? [W - 1 - d, p] : side === 'W' ? [d, p] : side === 'N' ? [p, d] : [p, H - 1 - d]; }
  /** 가장자리 출구: 워프 + 도착 스폰 + 길 시작 */
  function edgeExit(m, ex, pathType) {
    const { W, H } = m; const { side, p, link } = ex;
    if (side === 'E' || side === 'W') m.warp(side === 'E' ? W - 1 : 0, p - 1, 1, 4, link.to, `from_${m.name}`);
    else m.warp(p - 1, side === 'N' ? 0 : H - 1, 4, 1, link.to, `from_${m.name}`);
    const [sx, sy] = inward(W, H, side, p, 2);
    m.spawn(`from_${link.to}`, sx, sy);
    if (side === 'E' || side === 'W') m.path(Math.min(...[exitPoint(W, H, side, p)[0], inward(W, H, side, p, 5)[0]]), p, Math.max(exitPoint(W, H, side, p)[0], inward(W, H, side, p, 5)[0]), p, 2, pathType);
    else m.path(p, Math.min(exitPoint(W, H, side, p)[1], inward(W, H, side, p, 5)[1]), p, Math.max(exitPoint(W, H, side, p)[1], inward(W, H, side, p, 5)[1]), 2, pathType);
    return inward(W, H, side, p, 5);
  }
  function nearExit(exits, W, H) { return (x, y) => exits.some(({ side, p }) => (side === 'E' || side === 'W' ? Math.abs(y - p) <= 3 && (side === 'E' ? x > W - 7 : x < 6) : Math.abs(x - p) <= 3 && (side === 'N' ? y < 7 : y > H - 7))); }
  /** 두 점 사이 구불구불한 길 */
  function meander(m, a, b, R, type = D, wdt = 2) {
    const pts = [a];
    const k = 1 + Math.floor(R() * 2);
    for (let i = 1; i <= k; i++) { const t = i / (k + 1); pts.push([Math.round(a[0] + (b[0] - a[0]) * t + (R() - 0.5) * 8), Math.round(a[1] + (b[1] - a[1]) * t + (R() - 0.5) * 6)]); }
    pts.push(b);
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = clampP(m, pts[i]), [x1, y1] = clampP(m, pts[i + 1]);
      m.path(x0, y0, x1, y0, wdt, type); m.path(x1, Math.min(y0, y1), x1, Math.max(y0, y1), wdt, type);
    }
    return pts.map((q) => clampP(m, q));
  }
  /** 큰길: 두 점을 잇는 완만한 길. 긴 축을 따라 14칸쯤마다 한 번씩만 옆으로 꺾임 (좁은 ㄷ자 굽이가 생기지 않게) */
  function trail(m, a, b, R, type = D, wdt = 2) {
    const horiz = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]), len = horiz ? Math.abs(b[0] - a[0]) : Math.abs(b[1] - a[1]);
    const k = Math.max(0, Math.min(3, Math.floor(len / 14)));
    const pts = [a]; let prev = 0;
    for (let i = 1; i <= k; i++) {
      const t = i / (k + 1); let off = Math.round((R() - 0.5) * 9);
      if (Math.abs(off - prev) < 3) off = prev;   // 한두 칸짜리 잔굴곡은 펴 줌
      prev = off;
      pts.push(clampP(m, horiz ? [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t) + off] : [Math.round(a[0] + (b[0] - a[0]) * t) + off, Math.round(a[1] + (b[1] - a[1]) * t)]));
    }
    pts.push(b);
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      if (horiz) { m.path(x0, y0, x1, y0, wdt, type); m.path(x1, Math.min(y0, y1), x1, Math.max(y0, y1) + (wdt - 1), wdt, type); }
      else { m.path(x0, Math.min(y0, y1), x0, Math.max(y0, y1), wdt, type); m.path(Math.min(x0, x1), y1, Math.max(x0, x1) + (wdt - 1), y1, wdt, type); }
    }
    return pts;
  }
  /** 연못 자리: 바라던 곳에서 가장 가까우면서 길 · 출구에서 4칸 이상 떨어진 곳 */
  function pondSpot(m, [px, py, rx, ry], gap = 4) {
    const far = (cx, cy) => { for (let y = Math.floor(cy - ry - gap); y <= Math.ceil(cy + ry + gap); y++) for (let x = Math.floor(cx - rx - gap); x <= Math.ceil(cx + rx + gap); x++) { if (!m.inb(x, y) || x < 3 || y < 4 || x > m.W - 4 || y > m.H - 4) return false; if (m.terrain[y][x] !== G || m.reserved[y][x] || m.blocked[y][x]) return false; } return true; };
    let best = null, bd = 1e9;
    for (let cy = 6; cy < m.H - 6; cy++) for (let cx = 6; cx < m.W - 6; cx++) { const d = Math.hypot(cx - px, cy - py); if (d < bd && far(cx, cy)) { bd = d; best = [cx, cy]; } }
    return best;
  }
  // ── 탐험 보상: 보물 상자 · 반짝이는 것 ──
  function lootFor(tier, kind, R2) {
    const chest = tier <= 2 ? [['potion', 2], ['lumi_ball', 3], ['copper_ore', 3], ['seeds_lumi_herb', 6], ['quick_ball', 1]]
      : tier <= 4 ? [['super_ball', 2], ['super_potion', 1], ['iron_ore', 3], ['quick_ball', 2], ['atk_tonic', 1], ['tide_ball', 2], ['leaf_ball', 2]]
      : tier <= 6 ? [['hyper_ball', 2], ['super_potion', 2], ['star_shard', 1], ['moon_ball', 2], ['def_tonic', 2], ['ember_ball', 2], ['repeat_ball', 2]]
      : [['hyper_ball', 3], ['max_potion', 1], ['star_shard', 2], ['star_ball', 1], ['heavy_ball', 2], ['max_potion', 2]];
    const glint = [['stone', 2], ['herb', 2], ['berry', 3], ['copper_ore', 1], ['lumi_ball', 1], ['wood', 3], ['fiber', 3], ...(tier >= 5 ? [['iron_ore', 1], ['star_shard', 1], ['super_ball', 1]] : [])];
    const t = kind === 'chest' ? chest : glint;
    return t[Math.floor(R2() * t.length)];
  }
  function stash(m, n, R2, kind, x, y) {
    if (!m.inb(x, y) || m.terrain[y][x] === Wt) return false;
    const [item, qty] = lootFor(n.tier ?? 1, kind, R2);
    m.objects = m.objects.filter((o) => !(o.properties.find((p) => p.name === 'cellX')?.value === x && o.properties.find((p) => p.name === 'cellY')?.value === y));
    m.place(kind, x, y, { force: true, block: kind === 'chest', props: { interact: 'loot', loot: item, qty } });
    m.reserve(x - 1, y - 1, x + 1, y + 1);
    return true;
  }
  /** 길에서 떨어진 한적한 빈 땅 (보물 자리): 길 · 출구에서 minD 칸 이상, 서로도 떨어지게 */
  function farSpots(m, R2, count, minD = 6) {
    const isPath = (x, y) => m.terrain[y][x] === D || m.terrain[y][x] === S;
    const cand = [];
    for (let y = 6; y < m.H - 5; y++) for (let x = 5; x < m.W - 5; x++) {
      let ok = true;
      for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) if (m.terrain[y + dy][x + dx] !== G || m.blocked[y + dy][x + dx] || m.reserved[y + dy][x + dx] || m.cliff[(y + dy) * m.W + x + dx]) { ok = false; break; }
      if (!ok) continue;
      let near = false;
      for (let dy = -minD; dy <= minD && !near; dy++) for (let dx = -minD; dx <= minD; dx++) if (m.inb(x + dx, y + dy) && isPath(x + dx, y + dy) && Math.hypot(dx, dy) < minD) { near = true; break; }
      if (!near) cand.push([x, y]);
    }
    const out = [];
    for (let k = 0; k < count && cand.length; k++) {
      const pick = cand.splice(Math.floor(R2() * cand.length), 1)[0];
      if (out.some((q) => Math.hypot(q[0] - pick[0], q[1] - pick[1]) < 10)) { k--; if (cand.length < 3) break; continue; }
      out.push(pick);
    }
    return out;
  }
  /** 강 + 다리: 큰길이 곧게 지나는 곳을 골라 맵을 가로지르는 강을 내고, 길 자리에는 나무다리를 놓음 */
  function river(m, R2, horiz, avoid) {
    const isPath = (x, y) => m.inb(x, y) && m.terrain[y][x] === D;
    const L = horiz ? m.W : m.H, across = horiz ? m.H : m.W;
    const line = (k) => { const a = []; for (let j = 0; j < across; j++) if (horiz ? isPath(k, j) : isPath(j, k)) a.push(j); return a.join(','); };
    const cands = [];
    for (let k = Math.floor(L * 0.25); k <= Math.floor(L * 0.75); k++) {
      const base = line(k); if (!base || base.split(',').length > 3) continue;
      let straight = true; for (let d = -4; d <= 6; d++) if (line(k + d) !== base) { straight = false; break; }
      if (straight && !avoid.some((a) => Math.abs(a - k) < 7)) cands.push(k);
    }
    if (!cands.length) return false;
    const k0 = cands[Math.floor(R2() * cands.length)], rows = line(k0).split(',').map(Number), ph = R2() * 6;
    for (let j = 0; j < across; j++) {
      const nearPath = rows.some((r) => Math.abs(r - j) <= 3);
      const off = nearPath ? 0 : Math.round(Math.sin(j / 5 + ph) * 1.6);
      for (let w = 0; w < 3; w++) {
        const x = horiz ? k0 + off + w : j, y = horiz ? j : k0 + off + w;
        if (!m.inb(x, y)) continue;
        const was = m.terrain[y][x] === D;
        m.setT(x, y, Wt); m.reserved[y][x] = true; m.decor[y * m.W + x] = 0;
        if (was) m.setBridge(x, y, ROW.WOOD, horiz ? (rows.includes(j - 1) ? WOOD.BRIDGE_BOT : WOOD.BRIDGE_TOP) : WOOD.DOCK_H);
      }
    }
    return true;
  }
  /** 단: 세로 도로는 길을 가로지르는 절벽 한 줄(길 자리는 계단), 가로 도로는 길 북쪽에 올라갈 수 있는 윗단(샛길 + 계단) → 윗단 끝에 보물 */
  function tiers(m, n, R2, horiz) {
    const isPath = (x, y) => m.inb(x, y) && m.terrain[y][x] === D;
    if (!horiz) {
      const line = (y) => { const a = []; for (let x = 0; x < m.W; x++) if (isPath(x, y)) a.push(x); return a.join(','); };
      const c = [];
      for (let y = Math.floor(m.H * 0.3); y <= Math.floor(m.H * 0.7); y++) { const b = line(y); if (!b) continue; let ok = true; for (let d = -3; d <= 5; d++) if (line(y + d) !== b) { ok = false; break; } if (ok) c.push(y); }
      if (!c.length) return false;
      m.terrace(c[Math.floor(R2() * c.length)]);
      return true;
    }
    let top = m.H; for (let y = 0; y < m.H; y++) for (let x = 6; x < m.W - 6; x++) if (isPath(x, y)) top = Math.min(top, y);
    const faceY = top - 6; if (faceY < 10) return false;
    const left = R2() < 0.5, xs = left ? 9 + Math.floor(R2() * 6) : m.W - 11 - Math.floor(R2() * 6);
    let ry = -1; for (let y = top; y < m.H - 4; y++) if (isPath(xs, y)) { ry = y; break; }
    if (ry < 0) return false;
    m.path(xs, faceY - 1, xs, ry, 2, D);
    m.terrace(faceY);
    stash(m, n, R2, 'chest', left ? m.W - 8 : 7, faceY - 3);
    return true;
  }
  function clampP(m, [x, y]) { return [Math.max(3, Math.min(m.W - 5, x)), Math.max(4, Math.min(m.H - 5, y))]; }
  function grassPatches(m, R, n, near) {
    for (let k = 0; k < n; k++) {
      const [cx, cy] = near ? near[Math.floor(R() * near.length)] : [4 + Math.floor(R() * (m.W - 8)), 5 + Math.floor(R() * (m.H - 10))];
      const ox = cx + Math.floor((R() - 0.5) * 10), oy = cy + (R() < 0.5 ? -4 : 3) + Math.floor((R() - 0.5) * 3);
      const w = 3 + Math.floor(R() * 5), h = 2 + Math.floor(R() * 3);
      for (let y = oy; y < oy + h; y++) for (let x = ox; x < ox + w; x++) {
        if (!m.inb(x, y) || x < 2 || y < 3 || x > m.W - 3 || y > m.H - 3 || m.terrain[y][x] !== G || m.reserved[y][x] || m.blocked[y][x] || R() < 0.1) continue;
        m.place('tallgrass', x, y, { block: false, force: true }); m.reserved[y][x] = true;
      }
    }
  }
  function nature(m, biome, R, exits, density = 1) {
    m.forest(nearExit(exits, m.W, m.H), biome === 'forest' ? 0.35 : 0.15, TREES[biome] ?? TREES.meadow);
    const trees = TREES[biome] ?? TREES.meadow;
    for (let i = 0; i < Math.round(12 * density); i++) m.scatter(trees[i % trees.length], 1);
    for (const [t, c, w] of SCATTER[biome] ?? SCATTER.meadow) m.scatter(t, Math.round(c * density), { w });
    if (biome !== 'desert' && biome !== 'snow' && biome !== 'volcano' && biome !== 'distortion') { m.scatter('tuft', Math.round(40 * density), { block: false }); m.flowers(Math.round(14 * density)); }
    m.sprinkle(Math.round(50 * density));
  }
  function forageSpots(m, R, n) {
    for (let k = 0, tries = 0; k < n && tries < 3000; tries++) {
      const x = 3 + Math.floor(R() * (m.W - 6)), y = 4 + Math.floor(R() * (m.H - 8));
      if (m.terrain[y][x] !== G || m.blocked[y][x] || m.reserved[y][x]) continue;
      m.spawn('forage', x, y); m.reserved[y][x] = true; k++;
    }
  }
  function ores(m, R, n, tier) {
    const kinds = tier >= 7 ? ['ore_iron', 'ore_star', 'ore_copper', 'ore_stone'] : tier >= 4 ? ['ore_copper', 'ore_iron', 'ore_stone', 'ore_stone'] : ['ore_stone', 'ore_stone', 'ore_copper'];
    for (let k = 0, tries = 0; k < n && tries < 2000; tries++) {
      const x = 3 + Math.floor(R() * (m.W - 6)), y = 4 + Math.floor(R() * (m.H - 8));
      if (m.blocked[y][x] || m.reserved[y][x] || m.terrain[y][x] !== G || m.cliff[y * m.W + x]) continue;
      const t = kinds[Math.floor(R() * kinds.length)];
      m.place(t, x, y, { force: true, props: { mine: t.slice(4) } }); k++;
    }
  }
  /** 길가 트레이너 (시선 4칸): 길 밖 풀밭에 서서 길 안쪽을 바라봄 — 길 위에 서서 길 방향을 보지 않음 */
  function trainers(m, node, R, path, count, cls) {
    const tier = node.tier;
    const pool = POOLS[node.biome] ?? POOLS[node.theme] ?? POOLS.meadow;
    const isP = (x, y) => m.inb(x, y) && (m.terrain[y][x] === D || m.terrain[y][x] === S);
    const free = (x, y) => m.inb(x, y) && x > 1 && y > 2 && x < m.W - 2 && y < m.H - 2 && m.terrain[y][x] === G && !m.blocked[y][x] && !m.reserved[y][x] && !m.cliff[y * m.W + x];
    const cellsOnPath = [];
    for (let y = 3; y < m.H - 3; y++) for (let x = 3; x < m.W - 3; x++) if (isP(x, y) && Math.min(x, y, m.W - 1 - x, m.H - 1 - y) > 6) cellsOnPath.push([x, y]);
    // 길이 없는 곳(동굴 등): 주어진 지점 옆 2칸에 서서 그 지점을 바라봄
    if (!cellsOnPath.length) {
      for (const q of path) { if (!q) continue; cellsOnPath.push(q); }
      if (!cellsOnPath.length) return;
      const free2 = (x, y) => m.inb(x, y) && x > 1 && y > 2 && x < m.W - 2 && y < m.H - 2 && !m.blocked[y][x] && !m.reserved[y][x] && m.terrain[y][x] !== Wt && !m.cliff[y * m.W + x];
      for (let k = 0; k < count; k++) {
        const [px, py] = cellsOnPath[Math.floor(((k + 0.5) / count) * cellsOnPath.length)];
        const opts = [[0, -2, 'down'], [0, 2, 'up'], [-2, 0, 'right'], [2, 0, 'left']].filter(([dx, dy]) => free2(px + dx, py + dy));
        if (!opts.length) continue;
        const [dx, dy, face] = opts[Math.floor(R() * opts.length)];
        addTrainer(m, node, R, cls, k, px + dx, py + dy, face, pool, tier);
      }
      return;
    }
    // 길을 따라 고르게 나눈 자리
    cellsOnPath.sort((p1, p2) => (m.W > m.H ? p1[0] - p2[0] : p1[1] - p2[1]));
    void path;
    for (let k = 0; k < count; k++) {
      let spot = null;
      for (let t = 0; t < 30 && !spot; t++) {
        const [px, py] = cellsOnPath[Math.min(cellsOnPath.length - 1, Math.floor(((k + 0.3 + R() * 0.4) / count) * cellsOnPath.length))];
        const horiz = isP(px - 1, py) || isP(px + 1, py);
        // 길 바깥쪽으로 1~2칸 (길 가장자리를 찾은 뒤 한 칸 더)
        const dirs = horiz ? [[0, -1], [0, 1]] : [[-1, 0], [1, 0]];
        if (R() < 0.5) dirs.reverse();
        for (const [dx, dy] of dirs) {
          let x = px, y = py; while (isP(x + dx, y + dy)) { x += dx; y += dy; }
          const tx = x + dx * 2, ty = y + dy * 2;
          if (free(tx, ty) && free(x + dx, y + dy)) { spot = [tx, ty, dx > 0 ? 'left' : dx < 0 ? 'right' : dy > 0 ? 'up' : 'down']; break; }
        }
      }
      if (!spot) continue;
      addTrainer(m, node, R, cls, k, spot[0], spot[1], spot[2], pool, tier);
    }
  }
  function addTrainer(m, node, R, cls, k, x, y, face, pool, tier) {
    {
      const [title, sprite, portrait] = cls[Math.floor(R() * cls.length)];
      const id = `${m.name}_t${k}`;
      const n = 1 + Math.floor(R() * Math.min(3, 1 + tier / 3));
      const lv = 3 + tier * 5;
      data.trainers[id] = {
        id, name: nextName(), title, sprite, ...(portrait && portrait !== sprite ? { portrait } : {}), map: m.name, sight: 4,
        team: Array.from({ length: n }, (_, i) => [pool[Math.floor(R() * pool.length)], Math.max(2, lv - 2 + i)]), reward: 30 * lv,
        intro: LINES.intro[Math.floor(R() * LINES.intro.length)], defeat: LINES.defeat[Math.floor(R() * LINES.defeat.length)], after: LINES.after[Math.floor(R() * LINES.after.length)],
      };
      m.spawn(`trainer:${id}`, x, y, { face }); m.reserve(x - 1, y - 1, x + 1, y + 1);
    }
  }
  /** 동굴 입구 (바위 아치) */
  function caveMouth(m, link, hub, R) {
    const side = link.side ?? 'N';
    let x, y;
    if (side === 'N' || side === 'S') { x = Math.max(4, Math.min(m.W - 7, hub[0] + Math.floor((R() - 0.5) * 12))); y = side === 'N' ? 5 : m.H - 6; }
    else { x = side === 'W' ? 4 : m.W - 8; y = Math.max(6, Math.min(m.H - 7, hub[1] + Math.floor((R() - 0.5) * 6))); }
    for (let yy = y - 2; yy <= y + 1; yy++) for (let xx = x - 1; xx <= x + 3; xx++) if (m.inb(xx, yy)) m.setT(xx, yy, G);
    m.place('cave_mouth', x, y, { w: 3, h: 2, force: true, props: { text: m.name } });
    m.blocked[y][x + 1] = false;                              // 가운데 입구 칸은 열어 둠
    m.warp(x + 1, y, 1, 1, link.to, `from_${m.name}`);
    m.spawn(`from_${link.to}`, x + 1, y + 1);
    m.reserve(x - 1, y - 2, x + 3, y + 1);
    meander(m, hub, [x + 1, y + 1], R, m.name === 'altar' ? S : D, 2);
    m.place('sign', x + 3, y + 1, { force: true, props: { interact: 'sign', text: `${nodes[link.to].name}\n${nodes[link.to].desc ?? '어두운 동굴 입구다.'}` } });
  }
  /** 부두 (배 타기): 바다 쪽으로 다리 + 끝에 워프 */
  function dock(m, link, x, seaTop) {
    for (let y = seaTop - 1; y <= seaTop + 3; y++) { m.setBridge(x, y, ROW.WOOD, WOOD.DOCK_H); m.setBridge(x + 1, y, ROW.WOOD, WOOD.DOCK_H); m.reserved[y][x] = m.reserved[y][x + 1] = true; }
    m.warp(x, seaTop + 3, 2, 1, link.to, `from_${m.name}`, { ferry: 1 });
    m.spawn(`from_${link.to}`, x, seaTop - 2);
    m.place('sign', x - 1, seaTop - 2, { force: true, props: { interact: 'sign', text: `⛵ 정기선 선착장\n부두 끝까지 걸어가면 배를 타고 「${nodes[link.to].name}」(으)로 가요.` } });
  }
  /** 언덕 윗면 꾸미기: 마을은 꽃 · 화분 · 가로등, 들판은 바이옴 나무 */
  function decorateHill(m, [x0, y0, x1, y1], R, town, biome = 'meadow') {
    const cxh = Math.floor((x0 + x1) / 2);
    if (town) {
      m.place('lamp', x0 + 1, y1, { force: true }); m.place('planter', x1 - 1, y1, { force: true });
      if (y1 - y0 >= 2) m.place('planter', x0 + 1, y0 + 1, { force: true });
    } else {
      const trees = TREES[biome] ?? TREES.meadow;
      const t = trees[Math.floor(R() * trees.length)];
      if (t) m.place(t, cxh, y1, { force: true, props: { frameOffset: Math.floor(R() * 4) } });
    }
    for (let y = y0 + 1; y <= y1; y++) for (let x = x0 + 1; x < x1; x++) if (!m.blocked[y][x] && R() < 0.35) m.decor[y * m.W + x] = gid(ROW.DECOR, R() < 0.7 ? DECOR.FLOWER0 + Math.floor(R() * DECOR.FLOWER_COUNT) : DECOR.CLOVER0);
  }
  function signAt(m, x, y, text) { if (m.inb(x, y) && !m.blocked[y][x]) m.place('sign', x, y, { force: true, props: { interact: 'sign', text } }); }
  function finish(m, node, R) {
    m.props.push({ name: 'biome', type: 'string', value: node.biome ?? 'meadow' }, { name: 'battleBg', type: 'string', value: BATTLE_BG[node.biome] ?? 'grass' }, { name: 'title', type: 'string', value: node.name });
    if (!m.spawns.some((s) => s.name === 'player')) { const f = m.spawns.find((s) => s.name.startsWith('from_')); if (f) m.spawn('player', Math.floor(f.x / 16), Math.floor(f.y / 16)); }
    void R;
  }
  function addEncounters(id, pool, tier, rareKey, water) {
    data.grass[id] = encounterTable(pool, tier, rareKey, hashStr(id));
    if (water) data.fish[id] = { items: FISH_ITEMS(tier), lumi: [['pongpong', 2 + tier * 5, 4 + tier * 5, 12], ['mallang', 2 + tier * 5, 4 + tier * 5, 8], ...(tier >= 6 ? [['chalang', 3 + tier * 5, 5 + tier * 5, 2]] : [])] };
  }

  // ── 마을 ─────────────────────────────────────────────
  function genTown(n) {
    const R = rng(hashStr(n.id));
    const tSeed = hashStr(n.id);
    // 도장은 마을 입구(출구)에서 가장 먼 곳: 출구가 없는 북쪽(또는 남쪽) 끝에 따로 넓힌 땅
    const hasSide = (sd) => n.links.some((l) => l.type === 'edge' && l.side === sd);
    // 네 방향 모두 길이 나 있으면 동쪽 끝에 두고, 동쪽 출구는 도장 지붕보다 위로 올림
    const gymSide = n.gym ? (!hasSide('N') ? 'N' : !hasSide('S') && !n.coastal ? 'S' : !hasSide('E') ? 'E' : !hasSide('W') ? 'W' : 'E') : null;
    const vert = gymSide === 'N' || gymSide === 'S';
    const EXTRA = gymSide === 'S' ? 19 : vert ? 15 : 0, top = gymSide === 'N' ? EXTRA : 0, EXW = gymSide === 'E' || gymSide === 'W' ? 16 : 0, left = gymSide === 'W' ? EXW : 0;
    // 마을마다 크기 · 가로세로 비 · 지형 컨셉을 다르게 배정
    const TOWN_ARCHS = n.coastal || n.biome === 'swamp' ? ['canal', 'harbor_plaza'] : ['rocky', 'snow', 'volcano'].includes(n.biome) ? ['highland', 'ridge'] : ['highland', 'canal', 'plaza'];
    const arch = TOWN_ARCHS[tSeed % TOWN_ARCHS.length];
    const [baseW, baseH] = n.city ? [58, 44]
      : arch === 'highland' || arch === 'ridge' ? [[42, 46], [44, 48], [46, 44]][tSeed % 3]
        : arch === 'canal' || arch === 'harbor_plaza' ? [[54, 40], [52, 42], [50, 38]][tSeed % 3]
          : [[48, 42], [44, 44], [52, 38], [46, 40]][tSeed % 4];
    const W = baseW + EXW, H = baseH + EXTRA, CH = H - EXTRA;
    const m = new MapBuilder(n.id, W, H, tSeed);
    const coastal = n.coastal, seaTop = H - 7;
    if (coastal) { for (let y = seaTop - 2; y < H; y++) for (let x = 0; x < W; x++) m.setT(x, y, y >= seaTop ? Wt : D); }
    const cx = left + Math.floor((W - EXW) / 2) + (arch === 'plaza' ? ((tSeed % 3) - 1) * 2 : 0);
    const cy = top + (coastal ? Math.floor(CH / 2) - 3 : arch === 'highland' ? Math.floor(CH * 0.56) : Math.floor(CH / 2));
    const exits = sidePositions(n, W, H, { minY: top + 5, maxY: coastal ? seaTop - 4 : gymSide === 'S' ? CH - 6 : H - 6, eMax: gymSide === 'E' && hasSide('E') ? cy - 10 : undefined });
    if (coastal) for (const ex of exits) if (ex.side === 'S') for (let y = seaTop - 2; y < H; y++) for (let x = ex.p - 2; x <= ex.p + 3; x++) m.setT(x, y, D);   // 바다를 가로지르는 모래톱 길
    // 광장
    m.ellipse(cx, cy, n.city ? 9 : arch === 'canal' ? 8 : 6.5, n.city ? 4.5 : arch === 'highland' ? 3.2 : 3.8, S, 0.02);
    if (n.city) { m.ellipse(cx, cy, 2.2, 1.4, Wt, 0); }
    m.reserve(cx - 9, cy - 4, cx + 9, cy + 4);
    for (const ex of exits) { const inner = edgeExit(m, ex, S); m.path(inner[0], inner[1], cx, inner[1], 2, S); m.path(cx, Math.min(inner[1], cy), cx, Math.max(inner[1], cy), 2, S); }
    // 건물: 북쪽 줄 (쉼터·상점·도장·리그) / 남쪽 줄 (집)
    // 마을별 개성(복붙 탈피): 단풍골·꽃구름·안개·조개·모래바람·별마루마다 건물 간격·단차·광장 조경을 다르게 구성
    const north = ['center', 'shop_w', ...(n.gym && !gymSide ? ['gym'] : []), ...(n.league ? ['hall'] : [])];
    // 카페는 모든 마을에, 카지노는 도시에만
    const south = n.city ? ['cafe', 'casino', 'house_a', 'house_b', 'house_c'] : ['cafe', 'house_b', 'house_c'];
    const rowN = cy - (arch === 'highland' ? 8 : 7), rowS = coastal ? Math.min(cy + 9, seaTop - 4) : cy + (arch === 'highland' ? 9 : 8);
    const northGap = n.id === 'bloom' ? 5 : n.id === 'sand' ? 4 : n.id === 'mist' ? 5 : n.id === 'maple' ? 4 : 3;
    const northRowOffset = (idx) => (n.id === 'maple' ? (idx % 2 === 0 ? 0 : -1) : n.id === 'mist' ? (idx % 2 === 0 ? -1 : 0) : n.id === 'shell' ? (idx % 2 === 0 ? -1 : 0) : 0);
    const placeRow = (list, row, gap = 3, isNorth = false) => {
      let lft = cx - gap, right = cx + gap, side = 0;
      for (let li = 0; li < list.length; li++) {
        const key = list[li];
        const c = cells(key); let x0;
        const r = row + (isNorth ? northRowOffset(li) : 0);
        if (side % 2 === 0) { x0 = lft - c.w; if (x0 < 3 + left) { side++; } else { lft = x0 - 2; } }
        if (side % 2 === 1) { x0 = right; if (x0 + c.w > W - 3 - (gymSide === 'E' ? EXW : 0)) continue; right = x0 + c.w + 2; }
        side++;
        if (r - c.h < 3) continue;
        const interior = key === 'gym' ? `gym_${n.id}` : key === 'hall' ? 'league' : undefined;
        const interact = key === 'center' ? 'center' : key === 'shop_w' ? 'shop:windvale' : key === 'gym' ? 'gym' : key === 'hall' ? 'league' : key === 'casino' ? 'casino' : key === 'cafe' ? 'shop:cafe' : `home:${n.id}`;
        const doorX = x0 + c.door;
        m.place(key, x0, r, { w: c.w, h: c.h, force: true, props: { interact, doorCellX: doorX, ...(interior ? { interior } : {}) } });
        m.reserve(x0 - 1, r - c.h - 3, x0 + c.w, r + 1);
        // 북쪽 건물 앞 깔끔한 테라스 보행로 연결 (계단 폭이 과도해지지 않도록 row+2 보행로로 모아 중앙 계단으로 연결)
        if (isNorth) {
          m.path(doorX, r + 1, doorX, row + 2, 1, S);
          m.path(Math.min(doorX, cx), row + 2, Math.max(doorX, cx), row + 2, 1, S);
          m.path(cx, row + 2, cx, cy, 2, S);
        } else {
          m.path(doorX, Math.min(r + 1, cy), doorX, Math.max(r + 1, cy), 1, S);
        }
        m.spawn(key === 'center' ? 'wp_center' : key === 'shop_w' ? 'wp_shop' : key === 'gym' ? 'wp_gym' : key === 'casino' ? 'wp_casino' : key === 'cafe' ? 'wp_cafe' : `wp_${key}_${doorX}`, doorX, r + 1);
      }
    };
    placeRow(north, rowN, northGap, true); placeRow(south, rowS, 3, false);
    // 부두
    const docks = n.links.filter((l) => l.type === 'dock');
    docks.forEach((l, i) => dock(m, l, Math.round(W * (i + 1) / (docks.length + 1)) + 4, seaTop));
    if (coastal) m.path(cx, cy, cx, seaTop - 2, 2, S);
    // 동굴 입구 / 옆길
    for (const l of n.links.filter((x) => x.type === 'mouth')) caveMouth(m, l, [cx, cy], R);
    // 소품 · 입구 가로등 및 이정표 (모험 방향 감각 강화)
    for (const [dx, dy] of [[-10, -3], [10, -3], [-10, 3], [10, 3]]) if (m.inb(cx + dx, cy + dy)) m.place('lamp', cx + dx, cy + dy, { force: true });
    m.place('bench', cx - 5, cy + 3, { w: 2, force: true, props: { interact: 'bench' } });
    if (m.inb(cx + 5, cy - 3) && !m.blocked[cy - 3][cx + 5]) m.place('planter', cx + 5, cy - 3, { force: true });
    if (m.inb(cx - 5, cy - 3) && !m.blocked[cy - 3][cx - 5]) m.place('planter', cx - 5, cy - 3, { force: true });
    signAt(m, cx + 4, cy + 3, `${n.name}\n${n.desc ?? ''}`);
    for (const ex of exits) {
      const [ix, iy] = inward(W, H, ex.side, ex.p, 3);
      const sx = ix + (ex.side === 'N' || ex.side === 'S' ? 2 : 0);
      const sy = iy + (ex.side === 'E' || ex.side === 'W' ? 2 : 0);
      const lx = ix + (ex.side === 'N' || ex.side === 'S' ? -2 : 0);
      const ly = iy + (ex.side === 'E' || ex.side === 'W' ? -2 : 0);
      const arrow = ({ N: '↑', S: '↓', E: '→', W: '←' })[ex.side] ?? '→';
      const target = nodes[ex.link.to];
      if (target && canSafeBlock(m, sx, sy)) signAt(m, sx, sy, `${arrow} ${target.name}${target.desc ? `\n${target.desc}` : ''}`);
      if (canSafeBlock(m, lx, ly)) m.place('lamp', lx, ly, { force: true });
    }
    m.spawn('wp_npc1', cx - 4, cy); m.spawn('wp_npc2', cx + 5, cy - 1); m.spawn('wp_plaza', cx, cy + 1);
    const maxH = Math.max(...north.map((k) => cells(k).h));
    const backY = rowN - maxH - 4;
    // 도장: 맨 안쪽 단 위(북) 또는 맨 아래 단(남)의 따로 떨어진 광장
    if (gymSide) {
      const g = cells('gym');
      const side = !vert;   // 동 · 서 끝: 광장 높이 아래쪽에 따로
      const gx = side ? (gymSide === 'E' ? W - 4 - g.w + g.door : 3 + g.door) : cx;
      const x0 = gx - g.door, gy = gymSide === 'N' ? backY - 2 : gymSide === 'S' ? H - 6 : cy + 3;
      m.ellipse(gx, gy + 1.5, 7.5, 1.8, S, 0.02);
      m.place('gym', x0, gy, { w: g.w, h: g.h, force: true, props: { interact: 'gym', doorCellX: gx, interior: `gym_${n.id}` } });
      m.reserve(x0 - 1, gy - 10, x0 + g.w, gy + 3);
      if (gymSide === 'N') m.path(cx, gy + 1, cx, cy, 2, S);
      else if (gymSide === 'S') {
        const lx = Math.max(4, x0 - 4), rx = Math.min(W - 6, x0 + g.w + 2);
        m.path(cx, cy, cx, rowS + 1, 2, S);
        m.path(lx, rowS + 1, rx + 1, rowS + 1, 2, S);
        m.path(lx, rowS + 1, lx, gy + 2, 2, S);
        m.path(rx, rowS + 1, rx, gy + 2, 2, S);
        m.path(lx, gy + 1, rx + 1, gy + 1, 3, S);
        m.reserve(lx - 1, rowS + 5, rx + 2, gy + 3);
        m.terrace(rowS + 2, 0, W - 1, { maxStairRun: 3, stairCenter: cx });
      }
      else { m.path(cx, cy, cx, gy + 2, 2, S); m.path(Math.min(cx, gx), gy + 2, Math.max(cx, gx), gy + 2, 2, S); }
      m.spawn('wp_gym', gx, gy + 1);
      m.place('planter', x0 - 1, gy + 1, { force: true }); m.place('planter', x0 + g.w, gy + 1, { force: true });
      signAt(m, cx + 2, gymSide === 'N' ? backY + 4 : gymSide === 'S' ? rowS + 2 : gy + 4, `${n.name} 도장 ${({ N: '↑', S: '↓', E: '→', W: '←' })[gymSide]}\n관장 ${GYMS[n.id]?.name ?? ''} · ${GYMS[n.id]?.type ?? ''} 타입`);
    }
    // 2.5D 단차: 건물 지붕·몸체를 절대 꿰뚫지 않도록 앞쪽 테라스(rowN+2)만 깔끔한 2~3칸 계단으로 배치하고,
    // 평지/해변/사막 마을(shell, sand, bloom)은 불필요한 뒤쪽 옹벽을 생략해 개방감·개성을 살림
    const frontTerraceY = rowN + 2;
    if (frontTerraceY + 2 < cy - 2 && n.id !== 'shell') {
      m.terrace(frontTerraceY, 0, W - 1, { maxStairRun: 3, stairCenter: cx });
    }
    if (backY >= 4 && !['bloom', 'shell', 'sand', 'mist'].includes(n.id)) {
      m.terrace(backY, 0, W - 1, { maxStairRun: 3, stairCenter: cx });
    }
    if ((arch === 'highland' || arch === 'ridge') && gymSide !== 'S' && rowS + 3 < (coastal ? seaTop - 4 : H - 6)) {
      m.terrace(rowS + 3, 0, W - 1, { maxStairRun: 3, stairCenter: cx });
    }
    // 마을별 시그니처 랜드마크 (5개 마을 복붙 완전 해소)
    if (n.id === 'bloom') {
      // 꽃구름 마을: 중앙 꽃밭 정원 + 화분·벤치·풍성한 꽃 군락
      for (const [dx, dy] of [[-4, -2], [4, -2], [-4, 2], [4, 2], [0, -3]]) m.place('planter', cx + dx, cy + dy, { force: true });
      m.flowers(18, (x, y) => m.terrain[y][x] === G);
    } else if (n.id === 'maple') {
      // 단풍골: 붉은 단풍 정원 + 벤치 쉼터
      for (const [dx, dy] of [[-6, 1], [6, 1]]) if (m.inb(cx + dx, cy + dy) && !m.blocked[cy + dy][cx + dx]) m.place('oak_autumn', cx + dx, cy + dy, { force: true });
      m.place('bench', cx + 2, cy + 3, { w: 2, force: true, props: { interact: 'bench' } });
    } else if (n.id === 'mist') {
      // 안개 마을: 광장 동쪽 갈대 연못과 휴식 벤치
      const px0 = Math.min(W - 7, cx + 10), py0 = cy + 1;
      m.ellipse(px0, py0, 3.2, 2.1, Wt, 0.08);
      m.reserve(px0 - 4, py0 - 3, px0 + 4, py0 + 3);
      m.place('bench', px0 - 1, py0 + 3, { w: 2, force: true, props: { interact: 'bench' } });
    } else if (n.id === 'sand') {
      // 모래바람 마을: 사막 오아시스 연못과 야자수 링
      const ox = Math.max(7, cx - 11), oy = cy + 1;
      m.ellipse(ox, oy, 3.4, 2.2, Wt, 0.06);
      m.reserve(ox - 5, oy - 3, ox + 5, oy + 4);
      for (const [dx, dy] of [[-4, -2], [4, -2], [-4, 2], [4, 2]]) if (m.inb(ox + dx, oy + dy) && m.terrain[oy + dy][ox + dx] !== Wt) m.place('palm', ox + dx, oy + dy, { force: true });
    } else if (n.id === 'shell') {
      // 조개 마을: 해변 시장 노점과 야자수 산책로
      m.place('stall', cx - 6, cy + 2, { w: 3, force: true, props: { interact: 'shop:mart3' } });
      m.place('stall_b', cx + 4, cy + 2, { w: 3, force: true, props: { interact: 'shop:cafe' } });
      for (const dx of [-8, 8]) if (m.inb(cx + dx, cy - 1)) m.place('palm', cx + dx, cy - 1, { force: true });
    }
    // 수로 마을: 건물이 비어 있는 세로 줄에 맑은 시냇물 + 3D 목조 다리
    if (arch === 'canal' && !coastal && !n.city) {
      const scanX = [left + 7, W - 9 - (gymSide === 'E' ? EXW : 0)];
      for (const sx of scanX) {
        let clear = sx > 4 && sx < W - 6 && Math.abs(sx - cx) > 13;
        for (let y = 3; y < H - 3 && clear; y++) for (let dx = -1; dx <= 2; dx++) {
          if (m.blocked[y][sx + dx] || m.cliff[y * W + sx + dx]) clear = false;
        }
        for (const w of m.warps) if (Math.abs(w.x / 16 - sx) < 4) clear = false;
        if (!clear) continue;
        for (let y = 2; y < H - 2; y++) for (let dx = 0; dx < 2; dx++) {
          const x = sx + dx;
          const onRoad = m.terrain[y][x] === D || m.terrain[y][x] === S;
          m.setT(x, y, Wt); m.reserved[y][x] = true; m.decor[y * W + x] = 0;
          if (onRoad) m.setBridge(x, y, ROW.WOOD, WOOD.BRIDGE_TOP);
        }
        break;
      }
    }
    // 광장 양옆의 꽃 언덕 (옆 절벽 · 계단)
    for (const area of [[1, cy - 2, cx - 11, cy + 7], [cx + 11, cy - 2, W - 2, cy + 7]]) {
      const h = m.hill(5 + Math.floor(R() * 3), 2 + Math.floor(R() * 2), area);
      if (h) decorateHill(m, h, R, n.city);
    }
    // 마을 텃밭은 두지 않음: 농사는 집(별빛 농장)에서만
    // 마을마다 다른 볼거리: 우물 광장 · 석상과 가로수 · 연못 쉼터 · 노점 거리
    {
      const R2 = rng(hashStr(n.id) ^ 0x7e11a), v = hashStr(`${n.id}:look`) % 4, tree = (TREES[n.biome] ?? TREES.meadow)[0];
      const avenue = () => { for (const ex of exits) { if (ex.side !== 'E' && ex.side !== 'W') continue; for (let x = 4; x < W - 4; x += 4) { if (Math.abs(x - cx) < 10) continue; for (const yy of [ex.p - 2, ex.p + 3]) if (tree) m.place(tree, x, yy, { props: { frameOffset: (x + yy) % 4 } }); } } };
      if (!n.city && !n.coastal && v === 0) { m.place('well', cx - 3, cy + 1, { force: true, props: { interact: 'sign', text: `${n.name}의 우물.\n두레박을 내리면 차가운 물이 찰랑인다.` } }); for (const [dx, dy] of [[-5, 2], [4, 2], [-5, -2], [4, -2]]) m.place('planter', cx + dx, cy + dy, { force: true }); }
      else if (!n.city && (v === 1 || (n.coastal && v === 0))) { m.place('statue', cx - 3, cy + 1, { force: true, props: { interact: 'sign', text: `${n.name}을(를) 처음 일군 사람과 그 곁을 지킨 루미의 석상.\n「땅을 아는 이가 길을 연다」` } }); avenue(); }
      else if (v === 2) { const at = pondSpot(m, [cx + (R2() < 0.5 ? -13 : 13), cy + 4, 2.6, 1.7], 2); if (at) { m.ellipse(at[0], at[1], 2.6, 1.7, Wt, 0.05); m.reserve(Math.floor(at[0] - 4), Math.floor(at[1] - 3), Math.ceil(at[0] + 4), Math.ceil(at[1] + 3)); m.place('bench', Math.round(at[0]) - 1, Math.round(at[1]) + 3, { w: 2, force: true, props: { interact: 'bench' } }); } }
      else { const tier = n.tier ?? 2, mart = tier <= 2 ? 'windvale' : tier <= 4 ? 'mart2' : tier <= 6 ? 'mart3' : 'mart4'; m.place('stall', cx + 3, cy + 2, { w: 3, force: true, props: { interact: `shop:${mart}` } }); m.place('stall_b', cx - 6, cy + 2, { w: 3, force: true, props: { interact: 'shop:cafe' } }); avenue(); }
      farSpots(m, R2, 2, 4).forEach(([x, y]) => stash(m, n, R2, 'glint', x, y));
    }
    nature(m, n.biome === 'city' ? 'city' : n.biome, R, exits, n.city ? 0.5 : 0.8);
    finish(m, n, R);
    // 주민 2명
    R(); R();
    residents(n);
    if (coastal) addEncounters(n.id, POOLS.beach, n.tier, 'beach', true); else if (n.biome === 'swamp') addEncounters(n.id, POOLS.swamp, n.tier, 'swamp', true);
    return m;
  }

  // ── 도로 ─────────────────────────────────────────────
  function genRoute(n) {
    const rSeed = hashStr(n.id);
    const R = rng(rSeed);
    const [a, b] = n.ends.map((e) => nodes[e]);
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    const edgeSides = n.links.filter((l) => l.type === 'edge').map((l) => l.side);
    const horiz = edgeSides.filter((s) => s === 'E' || s === 'W').length >= edgeSides.filter((s) => s === 'N' || s === 'S').length;
    const biome = n.biome;
    const widths = ['rocky', 'snow', 'volcano'].includes(biome) ? [32, 38, 42, 46] : [32, 36, 40, 44];
    const across = widths[rSeed % widths.length];
    const L = Math.max(48, Math.min(94, Math.round(dist * 1.15) + ((rSeed % 5) - 2) * 3));
    const W = horiz ? L : across, H = horiz ? across : L;
    const m = new MapBuilder(n.id, W, H, rSeed);
    // 물: 해변은 긴 쪽 가장자리 바다, 늪은 웅덩이 여러 개, 그 밖엔 연못 하나
    let water = false, pond = null; const bogs = [];
    const exits = sidePositions(n, W, H);
    const usedSides = new Set(exits.map((e) => e.side));
    if (biome === 'beach') {
      const seaSide = horiz ? (usedSides.has('S') ? 'N' : 'S') : (usedSides.has('E') ? 'W' : 'E');
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const d = seaSide === 'S' ? H - 1 - y : seaSide === 'N' ? y : seaSide === 'E' ? W - 1 - x : x;
        const wob = Math.round(Math.sin((horiz ? x : y) / 6) * 1.5);
        if (d < 6 + wob) m.setT(x, y, Wt); else if (d < 9 + wob) m.setT(x, y, D);
      }
      water = true;
    } else if (biome === 'swamp') { for (let k = 0; k < 7; k++) bogs.push([5 + R() * (W - 10), 6 + R() * (H - 12), 2 + R() * 2.5, 1.5 + R() * 1.5]); water = true; }
    else if (biome !== 'desert' && R() < 0.65) pond = [6 + R() * (W - 12), 6 + R() * (H - 12), 3 + R() * 3, 2 + R() * 2];
    // 출구 → 중심
    const hub = [Math.floor(W / 2) + Math.floor((R() - 0.5) * 6), Math.floor(H / 2) + Math.floor((R() - 0.5) * 4)];
    let path = [hub];
    {
      const inners = exits.map((ex) => edgeExit(m, ex, D));
      if (inners.length >= 2) {
        let ia = 0, ib = 1, bd = -1;
        for (let i = 0; i < inners.length; i++) for (let j = i + 1; j < inners.length; j++) { const d = Math.hypot(inners[i][0] - inners[j][0], inners[i][1] - inners[j][1]); if (d > bd) { bd = d; ia = i; ib = j; } }
        const main = trail(m, inners[ia], inners[ib], R, D, 2);
        const mid = main[Math.floor(main.length / 2)]; hub[0] = mid[0]; hub[1] = mid[1];
        path = [hub, ...main];
        inners.forEach((q, i) => { if (i === ia || i === ib) return; const to = main.slice(1, -1).sort((u, v) => Math.hypot(u[0] - q[0], u[1] - q[1]) - Math.hypot(v[0] - q[0], v[1] - q[1]))[0] ?? mid; path = path.concat(trail(m, q, to, R, D, 2)); });
      } else for (const q of inners) path = path.concat(meander(m, q, hub, R, D, 2));
    }
    m.roughen(D, 0.2);
    // 도로 컨셉 (수직 계단 오르막 · 다리와 강 · Y축 고지대 단차 · 빙판/가속/워프 기믹)
    const R2 = rng(rSeed ^ 0x7e11a);
    const rArch = biome === 'snow' && (rSeed % 3 === 0) ? 'gimmick_ice'
      : ['rocky', 'volcano', 'city'].includes(biome) && (rSeed % 3 === 1) ? 'gimmick_arrow'
      : ['desert', 'swamp'].includes(biome) && (rSeed % 3 === 2) ? 'gimmick_warp'
      : !horiz || ['rocky', 'snow'].includes(biome) ? 'switchback'
      : R2() < 0.5 ? 'rivers' : 'split_cliff';
    {
      const avoid = exits.filter((e) => (horiz ? e.side === 'N' || e.side === 'S' : e.side === 'E' || e.side === 'W')).map((e) => e.p);
      const wet = rArch === 'rivers' && !['beach', 'desert', 'volcano', 'swamp', 'city'].includes(biome) && !n.links.some((l) => l.type === 'mouth' || l.type === 'dock');
      if (wet && river(m, R2, horiz, avoid)) { water = true; pond = null; }
      else if (biome !== 'beach' && biome !== 'city' && !n.need) {
        if (rArch === 'switchback' && !horiz && H >= 58) {
          tiers(m, n, R2, false);
          // Y축 다단 오르막: 여백이 충분하면 2단 계단 절벽을 한 줄 더 배치
          const yAlt = Math.floor(H * 0.28);
          let hasRoad = false;
          for (let x = 3; x < W - 3; x++) if (m.terrain[yAlt][x] === D) hasRoad = true;
          if (hasRoad) {
            let clash = false;
            for (let dy = -3; dy <= 4; dy++) for (let x = 0; x < W; x++) if (m.cliff[(yAlt + dy) * W + x]) clash = true;
            if (!clash) m.terrace(yAlt);
          }
        } else {
          tiers(m, n, R2, horiz);
        }
      }
    }
    for (const b of bogs) { const at = pondSpot(m, b, 2); if (at) { m.ellipse(at[0], at[1], b[2], b[3], Wt, 0.1); m.reserve(Math.floor(at[0] - b[2]), Math.floor(at[1] - b[3]), Math.ceil(at[0] + b[2]), Math.ceil(at[1] + b[3])); } }
    if (pond) { const at = pondSpot(m, pond); if (at) { m.ellipse(at[0], at[1], pond[2], pond[3], Wt, 0.08); water = true; } }
    for (const l of n.links.filter((x) => x.type === 'mouth')) caveMouth(m, l, hub, R);
    for (const l of n.links.filter((x) => x.type === 'dock')) dock(m, l, Math.floor(W / 2), H - 7);
    // 2.5D: 길에서 떨어진 바위 언덕 (올라가지 못하는 둔덕, 윗면엔 나무)
    if (biome !== 'city') for (let k = 0; k < 2; k++) { const st = R() < 0.45; const h = m.hill(4 + Math.floor(R() * 4), 2 + Math.floor(R() * 2), undefined, { stairs: st }); if (h) { decorateHill(m, h, R, false, biome); if (st && h[2] - h[0] >= 3) { const sx = h[0] + Math.floor((h[2] - h[0] + 1) / 2), cxk = sx + 1 <= h[2] - 1 ? sx + 1 : sx - 1; const gone = m.objects.filter((o) => o.properties.find((p) => p.name === 'cellY')?.value === h[3] && [sx, cxk].includes(o.properties.find((p) => p.name === 'cellX')?.value)); for (const o of gone) m.blocked[h[3]][o.properties.find((p) => p.name === 'cellX').value] = false; m.objects = m.objects.filter((o) => !gone.includes(o)); stash(m, n, R2, 'chest', cxk, h[3]); } } }

    // 도로 특유 기믹 (빙판 미끄럼 지대 · 가속 화살표 길 · 쌍방향 지름길 워프패드)
    const freeGimmick = (x, y) => m.inb(x, y) && x >= 4 && y >= 5 && x < W - 4 && y < H - 5
      && !m.blocked[y][x] && !m.cliff[y * W + x] && m.terrain[y][x] !== Wt && !m.bridge[y * W + x]
      && !m.warps.some((w) => Math.hypot(x - w.x / 16, y - w.y / 16) < 6);
    if (rArch === 'gimmick_ice') {
      const at = pondSpot(m, [hub[0] + (R2() < 0.5 ? -8 : 8), hub[1] + (R2() < 0.5 ? -5 : 5), 3, 2.5], 2);
      if (at) {
        const ix = Math.round(at[0]) - 2, iy = Math.round(at[1]) + 2;
        if (ix >= 4 && ix + 5 < W - 4 && iy - 3 >= 4 && iy < H - 4) {
          for (let yy = iy - 4; yy <= iy + 1; yy++) for (let xx = ix - 1; xx <= ix + 5; xx++) {
            m.setT(xx, yy, G); m.reserved[yy][xx] = true; m.blocked[yy][xx] = false;
          }
          m.place('ice_tile', ix, iy, { w: 5, h: 4, block: false, force: true });
          stash(m, n, R2, 'chest', ix + 2, iy - 4);
        }
      }
    } else if (rArch === 'gimmick_arrow' && !n.need) {
      const dx = horiz ? 1 : 0, dy = horiz ? 0 : -1;
      for (let tries = 0; tries < 80; tries++) {
        const x = 6 + Math.floor(R2() * (W - 14)), y = 6 + Math.floor(R2() * (H - 12));
        if (m.terrain[y][x] !== D) continue;
        let ok = true;
        for (let s = 0; s <= 4 && ok; s++) if (!freeGimmick(x + dx * s, y + dy * s) || m.reserved[y + dy * s][x + dx * s] && m.objects.some((o) => o.properties.find((p) => p.name === 'cellX')?.value === x + dx * s && o.properties.find((p) => p.name === 'cellY')?.value === y + dy * s)) ok = false;
        if (ok) {
          m.place('arrow_pad', x, y, { block: false, force: true, props: { dir: horiz ? 'right' : 'up', steps: 3 } });
          for (let s = 0; s <= 3; s++) m.reserve(x + dx * s, y + dy * s, x + dx * s, y + dy * s);
          break;
        }
      }
    } else if (rArch === 'gimmick_warp' && !n.need) {
      const spot = farSpots(m, R2, 2, 4);
      if (spot.length === 2) {
        const [p1, p2] = spot;
        if (freeGimmick(p1[0], p1[1]) && freeGimmick(p2[0], p2[1])) {
          m.place('warp_pad', p1[0], p1[1], { block: false, force: true, props: { toX: p2[0], toY: p2[1], color: '#5ce8ff' } });
          m.place('warp_pad', p2[0], p2[1], { block: false, force: true, props: { toX: p1[0], toY: p1[1], color: '#5ce8ff' } });
          m.reserve(p1[0] - 1, p1[1] - 1, p1[0] + 1, p1[1] + 1);
          m.reserve(p2[0] - 1, p2[1] - 1, p2[0] + 1, p2[1] + 1);
        }
      }
    }

    // 풀숲 · 트레이너 · 채광 광맥 · 모험가 쉼터 & 랜드마크 소품
    grassPatches(m, R, biome === 'city' ? 2 : 8, path);
    trainers(m, n, R, path, 2 + (n.tier >= 4 ? 1 : 0) + (R() < 0.4 ? 1 : 0), CLASSES[biome] ?? CLASSES.meadow);
    if (biome === 'rocky' || biome === 'volcano') ores(m, R, 7, n.tier);
    else if (['snow', 'desert', 'forest', 'beach'].includes(biome)) ores(m, R, 3, n.tier);
    // 도로 출구 방향 표지판 + 입구 가로등
    for (const ex of exits) {
      const [x, y] = inward(W, H, ex.side, ex.p, 4);
      const sx = x + (ex.side === 'N' || ex.side === 'S' ? 2 : 0), sy = y + (ex.side === 'E' || ex.side === 'W' ? 2 : 0);
      const lx = x + (ex.side === 'N' || ex.side === 'S' ? -2 : 0), ly = y + (ex.side === 'E' || ex.side === 'W' ? -2 : 0);
      const dest = nodes[ex.link.to];
      signAt(m, sx, sy, `${n.name}\n→ ${dest.name}${dest.gym ? ' (도장 있음)' : ''}`);
      if (canSafeBlock(m, lx, ly)) m.place('lamp', lx, ly, { force: true });
    }
    // 길 중간 모험가 쉼터 (가로등 + 모닥불/벤치) & 고대 유적 기둥 랜드마크
    if (biome !== 'city') {
      const campSpot = [[hub[0] - 3, hub[1] - 3], [hub[0] + 3, hub[1] - 3], [hub[0] - 3, hub[1] + 3], [hub[0] + 3, hub[1] + 3]]
        .find(([cx, cy]) => canSafeBlock(m, cx, cy) && canSafeBlock(m, cx + 1, cy) && m.terrain[cy]?.[cx] === G);
      if (campSpot) {
        m.place('lamp', campSpot[0], campSpot[1], { force: true });
        if (canSafeBlock(m, campSpot[0] + 1, campSpot[1])) m.place(R2() < 0.55 ? 'campfire' : 'bench', campSpot[0] + 1, campSpot[1], { force: true, props: { interact: R2() < 0.55 ? 'campfire' : 'bench' } });
        m.reserve(campSpot[0] - 1, campSpot[1] - 1, campSpot[0] + 2, campSpot[1] + 1);
      }
      if (['rocky', 'desert', 'snow', 'volcano'].includes(biome)) {
        for (const [rx, ry] of farSpots(m, R2, 2, 4)) {
          if (canSafeBlock(m, rx, ry)) m.place(R2() < 0.5 ? 'ruin_pillar' : 'ruin_broken', rx, ry, { force: true });
        }
      }
    }
    farSpots(m, R2, 3).forEach(([x, y], i) => stash(m, n, R2, i === 0 ? 'chest' : 'glint', x, y));
    nature(m, biome, R, exits);
    // 2.5D 턱: 아래로만 뛰어내릴 수 있는 짧은 턱 (길 · 풀숲 · 물 · 기믹 피함)
    if (biome !== 'city') {
      const grass = new Set(m.objects.filter((o) => o.type === 'tallgrass').map((o) => `${o.properties.find((pp) => pp.name === 'cellX').value},${o.properties.find((pp) => pp.name === 'cellY').value}`));
      let placed = 0;
      for (let k = 0; k < 60 && placed < 3; k++) {
        const len = 5 + Math.floor(R() * 5), y = 5 + Math.floor(R() * (H - 11)), x0 = 3 + Math.floor(R() * (W - len - 6));
        let clear = true; for (let x = x0; x <= x0 + len - 1; x++) if (grass.has(`${x},${y}`) || grass.has(`${x},${y + 1}`)) clear = false;
        if (clear && m.ledge(x0, x0 + len - 1, y)) placed++;
      }
    }
    forageSpots(m, R, 10);
    finish(m, n, R);
    addEncounters(n.id, POOLS[biome] ?? POOLS.meadow, n.tier, biome, water);
    data.forage[n.id] = biome === 'beach' ? ['berry', 'herb'] : biome === 'desert' ? ['herb'] : ['berry', 'wild_mushroom', 'dandelion', 'herb'];
    return m;
  }

  // ── 해신의 바다 (파도타기 전용 해류·소용돌이·조류 비석 퍼즐 → 물 전설 '해랑') ──
  function genOceanShrine(n) {
    const aSeed = hashStr(n.id);
    const R = rng(aSeed);
    const W = 48, H = 54, cx = 24;
    const m = new MapBuilder(n.id, W, H, aSeed);
    m.noCleanPaths = true;
    m.noTidy = true;
    // 1) 맵 전체를 탁 트인 바다로 채우고 외곽 암초 경계 차단
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) m.setT(x, y, Wt);
    const fillIsland = (x0, y0, x1, y1, inner = D, border = G) => {
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const edge = x === x0 || x === x1 || y === y0 || y === y1;
        m.setT(x, y, edge ? border : inner);
        m.reserved[y][x] = true;
      }
    };
    const putReef = (x, y) => {
      if (m.inb(x, y) && !m.blocked[y][x]) m.place('rock_big', x, y, { force: true });
    };
    const putCurrent = (x0, y0, x1, y1, dir) => {
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (!m.inb(x, y)) continue;
        m.place('sea_current', x, y, { block: false, force: true, props: { dir } });
        m.reserved[y][x] = true;
      }
    };

    // 2) 남쪽 진입 모래톱 (물결항 연결 선착장 + 파도타기 출발지)
    fillIsland(21, 46, 26, 49, D, G);
    for (let y = 49; y <= 52; y++) {
      m.setBridge(23, y, ROW.WOOD, WOOD.DOCK_H);
      m.setBridge(24, y, ROW.WOOD, WOOD.DOCK_H);
      m.reserved[y][23] = m.reserved[y][24] = true;
    }
    m.warp(22, 52, 4, 1, 'harbor', `from_${m.name}`, { ferry: 1 });
    m.spawn('from_harbor', 24, 48);
    m.spawn('player', 24, 48);
    m.place('palm', 21, 46, { force: true });
    m.place('palm', 26, 46, { force: true });
    signAt(m, 25, 47, '🌊 해신의 바다 · 조류의 성소\n물가 앞에서 [E] 파도타기로 바다에 나갈 수 있다.\n서·동·중앙의 세 조류 비석을 모두 깨우면\n북쪽 심해 소용돌이가 걷히고 물의 전설이 깨어난다!');

    // 3) 중앙 쉼터 모래톱 (3갈래 해류 퍼즐의 허브)
    fillIsland(21, 36, 26, 39, D, G);
    m.place('palm', 21, 36, { force: true });
    signAt(m, 25, 37, '⚓ 해류 안내 비문\n「서쪽은 윗물결이, 동쪽은 아랫물결이 길을 연다.\n세 비석이 모두 울리면 북쪽 심해의 문이 열리리라.」');

    // 4) 북쪽 심해 소용돌이 장벽 (y=15): 양옆은 암초로 완전 봉쇄, 중앙 6칸만 소용돌이 6개로 봉인
    for (let x = 2; x <= 45; x++) {
      if (x >= 21 && x <= 26) {
        m.place('whirlpool', x, 15, { force: true, props: { gateId: 'sea_main', interact: 'whirlpool' } });
      } else {
        putReef(x, 15);
        if (x % 3 === 0) putReef(x, 14);
      }
    }

    // 5) 서쪽 시련: 해류 급류 채널 → 서쪽 산호섬 (제1 조류 비석)
    fillIsland(5, 23, 9, 26, D, G);
    fillIsland(8, 28, 10, 30, D, D);
    for (let x = 11; x <= 19; x++) { putReef(x, 31); putReef(x, 27); }
    for (let y = 27; y <= 34; y++) putReef(11, y);
    putReef(11, 29); // 급류 진입구 외 암초 정비
    m.blocked[29][11] = false;
    m.objects = m.objects.filter((o) => !(o.type === 'rock_big' && o.properties.find((p) => p.name === 'cellX')?.value === 11 && o.properties.find((p) => p.name === 'cellY')?.value === 29));
    // 함정 남쪽 해류 (되돌려 보냄)
    putCurrent(12, 33, 19, 33, 'right');
    // 정답 서쪽 급류 (서쪽 쉼터로 쾌속 이동)
    putCurrent(12, 29, 19, 29, 'left');
    // 복귀 동쪽 급류
    putCurrent(11, 24, 18, 24, 'right');
    m.place('tide_seal', 7, 24, { force: true, props: { interact: 'tide_seal', sealIdx: 0, gateId: 'sea_main', color: '#38bdf8' } });
    m.place('palm', 5, 23, { force: true });
    // 서쪽 보너스 보물섬
    fillIsland(4, 33, 6, 35, D, G);
    stash(m, n, R, 'chest', 5, 34);

    // 6) 동쪽 시련: 해류 급류 + 역류 회피 슬라럼 → 동쪽 산호섬 (제2 조류 비석)
    fillIsland(38, 23, 42, 26, D, G);
    fillIsland(38, 33, 40, 35, D, D);
    for (let x = 28; x <= 35; x++) { putReef(x, 32); putReef(x, 28); }
    // 함정 위쪽 해류 (중앙으로 되돌림)
    putCurrent(28, 30, 35, 30, 'left');
    // 정답 아래쪽 급류 (동쪽 모래톱으로 쾌속 이동)
    putCurrent(28, 34, 36, 34, 'right');
    // 동쪽 수로 역류 장애물 (x=38은 아래로 밀어냄 → x=40~41 외곽 수로로 우회!)
    putCurrent(37, 29, 38, 31, 'down');
    putReef(36, 29); putReef(36, 30); putReef(36, 31);
    // 복귀 서쪽 급류
    putCurrent(29, 24, 36, 24, 'left');
    m.place('tide_seal', 40, 24, { force: true, props: { interact: 'tide_seal', sealIdx: 1, gateId: 'sea_main', color: '#2dd4bf' } });
    m.place('palm', 42, 23, { force: true });

    // 7) 중앙 시련: 소용돌이 회랑 → 중앙 진주섬 (제3 조류 비석)
    fillIsland(22, 19, 25, 21, S, G);
    putReef(20, 22); putReef(21, 22); putReef(25, 22); putReef(26, 22); putReef(27, 22);
    m.place('whirlpool', 20, 20, { force: true, props: { gateId: 'never', interact: 'whirlpool' } });
    m.place('whirlpool', 27, 20, { force: true, props: { gateId: 'never', interact: 'whirlpool' } });
    putCurrent(20, 25, 22, 25, 'right');
    m.place('tide_seal', 23, 20, { force: true, props: { interact: 'tide_seal', sealIdx: 2, gateId: 'sea_main', color: '#818cf8' } });

    // 8) 북쪽 해신의 성소 (소용돌이 장벽 너머 — 물 전설 루미 '해랑' 강림 제단)
    fillIsland(20, 5, 27, 11, S, G);
    m.setT(21, 10, G);
    m.setT(26, 10, G);
    for (const [rx, ry] of [[20, 6], [27, 6], [20, 10], [27, 10]]) m.place('ruin_pillar', rx, ry, { force: true });
    m.place('sea_altar', 22, 8, { w: 3, h: 2, force: true, props: { interact: 'sea_altar', text: '해신의 제단.\n맑은 바닷빛 진주가 고요히 맥동하고 있다…' } });
    m.place('planter', 21, 10, { force: true });
    m.place('planter', 26, 10, { force: true });

    // 9) 외곽 암초 테두리 봉쇄 (남쪽 워프 통로 제외)
    for (let x = 0; x < W; x++) {
      m.blocked[0][x] = m.blocked[1][x] = true;
      if (x < 22 || x > 25) m.blocked[H - 1][x] = m.blocked[H - 2][x] = true;
    }
    for (let y = 0; y < H; y++) {
      m.blocked[y][0] = m.blocked[y][1] = true;
      m.blocked[y][W - 1] = m.blocked[y][W - 2] = true;
    }
    // 바다 위 분위기용 산호 암초 몇 개
    for (const [rx, ry] of [[4, 42], [6, 44], [42, 42], [40, 45], [14, 10], [34, 10], [10, 18], [38, 18]]) putReef(rx, ry);

    finish(m, n, R);
    m.setProp('battleBg', 'water');
    m.setProp('surfOnly', 'true');
    // 바다 파도타기 조우 테이블 (해양 루미 전용)
    data.grass[n.id] = {
      day: [['w1b', 36, 44, 24], ['w2b', 36, 44, 22], ['w4b', 38, 46, 20], ['w5b', 38, 46, 18], ['chalang', 38, 45, 16]],
      night: [['w4b', 38, 46, 28], ['w4c', 42, 48, 12], ['w2b', 36, 44, 24], ['w1c', 42, 48, 10], ['mallang', 36, 44, 26]],
    };
    data.fish[n.id] = {
      items: FISH_ITEMS(7),
      lumi: [['w1b', 36, 44, 12], ['w4b', 38, 46, 10], ['w2b', 36, 44, 8], ['chalang', 38, 45, 5]],
    };
    return m;
  }

  // ── 랜드마크 지역 ────────────────────────────────────
  function genArea(n) {
    if (n.tpl === 'ocean_shrine') return genOceanShrine(n);
    const aSeed = hashStr(n.id);
    const R = rng(aSeed);
    const big = n.tpl === 'marsh' || n.tpl === 'forest_maze';
    const [W, H] = n.tpl === 'altar' ? [36, 52]
      : n.tpl === 'distortion' ? [44, 44]
      : n.tpl === 'garden' ? [48, 42]
      : n.tpl === 'battle' ? [50, 40]
      : big ? [60, 46]
      : n.tpl === 'lake' ? [48 + (aSeed % 3) * 3, 38 + (aSeed % 2) * 6]
      : n.tpl === 'island' ? [40 + (aSeed % 3) * 4, 36 + ((aSeed >> 2) % 3) * 4]
      : aSeed % 2 ? [44, 38] : [38, 44];
    const m = new MapBuilder(n.id, W, H, aSeed);
    const cx = Math.floor(W / 2), cy = Math.floor(H / 2);
    const isle = n.tpl === 'island' || n.tpl === 'garden' || n.tpl === 'distortion';
    if (isle) {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) m.setT(x, y, Wt);
      if (n.tpl === 'distortion') {
        m.ellipse(cx, cy, 11, 8.5, S, 0.14);
        m.ellipse(8, 12, 4.6, 3.8, S, 0.12);
        m.ellipse(W - 9, H - 13, 4.6, 3.8, S, 0.12);
      } else {
        m.ellipse(cx, cy, W * 0.38, H * 0.36, G, 0.12);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const dx = (x + 0.5 - cx) / (W * 0.38), dy = (y + 0.5 - cy) / (H * 0.36); const r = dx * dx + dy * dy; if (r > 0.72 && r < 1.1 && m.terrain[y][x] === G) m.setT(x, y, D); }
      }
    }
    const exits = sidePositions(n, W, H);
    const hub = [cx, cy + 3];
    for (const ex of exits) { const inner = edgeExit(m, ex, D); meander(m, inner, hub, R, n.tpl === 'altar' ? S : D, 2); }
    let water = isle;
    if (n.tpl === 'lake') { m.ellipse(cx, cy - 2, 11, 6.5, Wt, 0.1); m.ellipse(cx, cy - 2, 2.2, 1.6, G, 0); water = true; for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) { const dx = (x + 0.5 - cx) / 14.2, dy = (y + 0.5 - (cy - 2)) / 9.4, ix = (x + 0.5 - cx) / 12.2, iy = (y + 0.5 - (cy - 2)) / 7.6; if (dx * dx + dy * dy <= 1 && ix * ix + iy * iy > 1 && m.terrain[y][x] !== Wt) { m.setT(x, y, D); m.reserved[y][x] = true; } } m.place('sign', cx + 3, cy + 9, { force: true, props: { interact: 'sign', text: `${n.name}\n${n.desc}` } }); m.place('ruin_pillar', cx, cy - 2, { force: true, props: { interact: 'sign', text: '호수 한가운데 작은 섬에 오래된 돌기둥이 서 있다.\n물결이 기둥을 감싸며 빛난다…' } }); }
    if (n.tpl === 'altar') {
      for (let y = 4; y < H - 3; y++) for (let x = 4; x < W - 4; x++) m.setT(x, y, S);
      for (let a = 0; a < 10; a++) { const x = Math.round(cx + Math.cos((a / 10) * Math.PI * 2) * 11), y = Math.round(cy + Math.sin((a / 10) * Math.PI * 2) * 8); m.place(a % 3 === 1 ? 'ruin_broken' : 'ruin_pillar', x, y, { force: true }); }
      m.place('altar_stone', cx - 1, cy, { w: 3, force: true, props: { interact: 'altar', text: '별의 제단.\n아주 먼 옛날, 하늘에서 떨어진 첫 별빛의 씨앗이 이곳에 빛을 남겼다고 전해진다.' } });
    }
    if (n.tpl === 'marsh') { for (let k = 0; k < 18; k++) m.ellipse(4 + R() * (W - 8), 5 + R() * (H - 10), 1.5 + R() * 2.5, 1 + R() * 1.6, Wt, 0.15); water = true; }
    if (n.tpl === 'distortion') {
      const R2 = rng(aSeed ^ 0x7e11a);
      m.place('warp_pad', cx - 7, cy - 2, { block: false, force: true, props: { toX: 8, toY: 13, color: '#b478ff' } });
      m.place('warp_pad', 8, 13, { block: false, force: true, props: { toX: cx - 7, toY: cy - 2, color: '#b478ff' } });
      m.place('warp_pad', cx + 7, cy + 2, { block: false, force: true, props: { toX: W - 9, toY: H - 12, color: '#48c8ff' } });
      m.place('warp_pad', W - 9, H - 12, { block: false, force: true, props: { toX: cx + 7, toY: cy + 2, color: '#48c8ff' } });
      stash(m, n, R2, 'chest', 8, 10);
      stash(m, n, R2, 'chest', W - 9, H - 15);
      m.reserve(6, 10, 10, 14);
      m.reserve(W - 11, H - 15, W - 7, H - 11);
    }
    if (n.tpl === 'park') { m.ellipse(cx - 8, cy - 4, 4, 2.5, Wt, 0.05); water = true; for (let x = cx - 12; x <= cx + 12; x += 2) for (const y of [cy - 9, cy + 9]) if (m.terrain[y][x] === G) m.place('fence', x, y, { force: true }); for (const [x, y] of [[cx + 4, cy - 3], [cx + 8, cy + 2], [cx - 4, cy + 4]]) m.place('bench', x, y, { w: 2, force: true, props: { interact: 'bench' } }); for (const [x, y] of [[cx - 10, cy], [cx + 11, cy - 4], [cx + 1, cy - 6]]) m.place('planter', x, y, { force: true }); m.place('sign', cx + 2, cy + 6, { force: true, props: { interact: 'sign', text: `${n.name}\n${n.desc}` } }); }
    if (n.tpl === 'garden') { m.flowers(120, () => true); m.place('sign', cx + 2, cy + 4, { force: true, props: { interact: 'sign', text: `${n.name}\n${n.desc}` } }); }
    if (n.tpl === 'battle') { m.ellipse(cx, cy, 9, 4.5, S, 0.02); }
    // 동굴 입구 · 부두 · 건물 · 계단 · 차원문
    for (const l of n.links) {
      if (l.type === 'mouth' || l.type === 'mouthBack') caveMouth(m, { ...l, side: l.side ?? 'N' }, hub, R);
      else if (l.type === 'dock') { const x = cx - 1; for (let y = H - 9; y < H - 1; y++) { m.setBridge(x, y, ROW.WOOD, WOOD.DOCK_H); m.setBridge(x + 1, y, ROW.WOOD, WOOD.DOCK_H); m.reserved[y][x] = m.reserved[y][x + 1] = true; } m.warp(x, H - 2, 2, 1, l.to, `from_${m.name}`, { ferry: 1 }); m.spawn(`from_${l.to}`, x, H - 10); meander(m, hub, [x, H - 10], R, D); m.place('sign', x + 2, H - 10, { force: true, props: { interact: 'sign', text: `⛵ 선착장 → ${nodes[l.to].name}` } }); }
      else if (l.type === 'door') {
        const key = l.to === 'tower' ? 'hall' : 'house_c', c = cells(key), x0 = cx - Math.floor(c.w / 2), row = cy - 3;
        m.place(key, x0, row, { w: c.w, h: c.h, force: true, props: { interact: 'enter', doorCellX: x0 + c.door, interior: l.to } });
        m.reserve(x0 - 1, row - c.h - 1, x0 + c.w, row); m.path(x0 + c.door, row + 1, x0 + c.door, hub[1], 1, n.tpl === 'battle' ? S : D);
      } else if (l.type === 'stairsUp') { const sy = n.tpl === 'altar' ? cy - 5 : 4; m.place('ruin_pillar', cx - 2, sy + 1, { force: true }); m.place('ruin_pillar', cx + 3, sy + 1, { force: true }); m.path(cx, sy + 1, cx, cy - 1, 2, S); m.warp(cx, sy, 2, 1, l.to, `from_${m.name}`); m.spawn(`from_${l.to}`, cx, sy + 2); m.place('stairs_up', cx, sy, { w: 2, block: false, force: true }); m.reserve(cx - 2, sy - 1, cx + 3, sy + 2); }
      else if (l.type === 'portal') { const x = W - 12, y = cy; m.place('portal', x, y, { w: 2, block: false, force: true }); m.warp(x, y, 2, 1, l.to, `from_${m.name}`); m.spawn(`from_${l.to}`, x, y + 2); m.path(hub[0], hub[1], x, hub[1], 2, S); m.path(x, Math.min(y, hub[1]), x, Math.max(y + 2, hub[1]), 2, S); }
    }
    if (n.tpl === 'altar') {
      m.path(cx, 6, cx, cy + 4, 3, S);
      m.terrace(11, 0, W - 1, { maxStairRun: 4, stairCenter: cx });
      m.place('ruin_pillar', cx - 3, 14, { force: true });
      m.place('ruin_pillar', cx + 3, 14, { force: true });
    }
    if (n.tpl === 'battle') { const c = cells('center'); m.place('center', cx - 14, cy - 2, { w: c.w, h: c.h, force: true, props: { interact: 'center', doorCellX: cx - 14 + c.door } }); m.path(cx - 14 + c.door, cy - 1, cx - 14 + c.door, cy, 1, S); }
    if (n.tpl === 'forest_maze') { for (let k = 0; k < 10; k++) meander(m, [4 + Math.floor(R() * (W - 8)), 4 + Math.floor(R() * (H - 8))], hub, R, D, 1); }
    // 풀숲·트레이너
    const enc = !['park', 'altar', 'battle'].includes(n.tpl);
    if (enc) grassPatches(m, R, n.tpl === 'marsh' ? 22 : 9, null);
    if (n.tpl !== 'altar' && n.tpl !== 'distortion') { const R2 = rng(aSeed ^ 0x7e11a); farSpots(m, R2, big ? 5 : 3, 5).forEach(([x, y], i) => stash(m, n, R2, i < 2 ? 'chest' : 'glint', x, y)); }
    if (n.tpl !== 'park' && n.tpl !== 'altar') trainers(m, n, R, [hub, [cx - 8, cy], [cx + 8, cy], [cx, cy - 6]], n.tpl === 'battle' ? 4 : 2, n.tpl === 'battle' ? [['에이스 트레이너', 'ace_m'], ['에이스 트레이너', 'ace_f']] : CLASSES[n.biome] ?? CLASSES.meadow);
    const density = n.tpl === 'forest_maze' ? 4 : n.tpl === 'garden' ? 0.6 : 1;
    if (n.tpl === 'forest_maze') for (let i = 0; i < 140; i++) m.scatter(R() < 0.6 ? 'pine' : 'oak', 1);
    if (!isle) nature(m, n.biome, R, exits, Math.min(density, 1.5)); else { m.scatter((TREES[n.biome] ?? TREES.meadow)[0], 10); m.scatter('tuft', 30, { block: false }); m.flowers(20, () => true); m.sprinkle(30); }
    if (n.biome === 'rocky') ores(m, R, 6, n.tier);
    forageSpots(m, R, 8);
    finish(m, n, R);
    if (enc) addEncounters(n.id, POOLS[n.biome] ?? POOLS.meadow, n.tier, n.biome, water);
    if (n.tpl === 'distortion') data.grass[n.id] = { day: [['astra', 50, 55, 10], ['banjjak', 45, 50, 30]], night: [['astra', 50, 55, 12], ['banjjak', 45, 50, 30]] };
    return m;
  }

  // ── 동굴 층 ──────────────────────────────────────────
  function genCave(n) {
    const R = rng(hashStr(n.id) ^ 99);
    const lay = caveLayout(n.id, caveExits(n));
    const m = new MapBuilder(n.id, lay.W, lay.H, hashStr(n.id));
    m.noGround = true;
    for (let y = 0; y < lay.H; y++) for (let x = 0; x < lay.W; x++) if (lay.wall[y][x]) m.blocked[y][x] = true;
    for (const p of lay.points) {
      if (p.edge) {
        m.warp(p.x, p.y, 1, 1, p.to, `from_${m.name}`);
        m.spawn(`from_${p.to}`, p.x, p.y === 0 ? 2 : lay.H - 3);
      } else {
        m.warp(p.x, p.y, 1, 1, p.to, `from_${m.name}`);
        const free = (x, y) => y >= 3 && y < lay.H - 2 && x >= 2 && x < lay.W - 2 && !lay.wall[y][x];
        const [sx, sy] = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1]].map(([dx, dy]) => [p.x + dx, p.y + dy]).find(([x, y]) => free(x, y)) ?? [p.x, p.y];
        m.spawn(`from_${p.to}`, sx, sy);
      }
      m.reserve(p.x - 2, p.y - 2, p.x + 2, p.y + 2);
    }
    // 동굴 기믹 배치 + 주변 예약 (광석/트레이너가 덮지 않게)
    const R2 = rng(hashStr(n.id) ^ 0x7e11a);
    for (const gm of lay.gimmicks ?? []) {
      const { type, x, y, w = 1, h = 1, ...rest } = gm;
      m.place(type, x, y, { w, h, block: type === 'gate_bar', force: true, props: rest });
      m.reserve(x - 1, y - h, x + w, y + 1);
    }
    if (lay.vaultChest) {
      const [vx, vy] = lay.vaultChest;
      for (let yy = vy - 1; yy <= vy + 2; yy++) for (let xx = vx - 1; xx <= vx + 1; xx++) m.reserve(xx, yy, xx, yy);
      stash(m, n, R2, 'chest', vx, vy);
    }
    // 바위 · 광석 · 트레이너
    const floor = []; for (let y = 3; y < lay.H - 2; y++) for (let x = 2; x < lay.W - 2; x++) if (!lay.wall[y][x] && !m.reserved[y][x]) floor.push([x, y]);
    for (let k = 0; k < (n.safe || n.noOre ? 0 : 8) && floor.length;) {
      const [x, y] = floor.splice(Math.floor(R() * floor.length), 1)[0];
      if (!canSafeBlock(m, x, y)) continue;
      const kinds = n.tier >= 7 ? ['ore_iron', 'ore_star', 'ore_copper'] : ['ore_stone', 'ore_copper', 'ore_iron'];
      const t = kinds[Math.floor(R() * kinds.length)];
      m.place(t, x, y, { force: true, props: { mine: t.slice(4) } }); m.reserve(x, y, x, y); k++;
    }
    if (!n.safe) {
      // 동굴 분위기 장식 (수정/고대 기둥 — 통로를 절대 막지 않는 곳에만)
      const decoKind = ['crystal', 'ice', 'sea'].includes(n.theme) ? 'crystal' : 'ruin_pillar';
      for (let d = 0; d < 4 && floor.length;) {
        const [dx, dy] = floor.splice(Math.floor(R2() * floor.length), 1)[0];
        if (!canSafeBlock(m, dx, dy)) continue;
        m.place(decoKind, dx, dy, { force: true }); m.reserve(dx, dy, dx, dy); d++;
      }
      // 보물 상자: 출입구에서 가장 먼 막다른 곳 (챌린지 던전은 하이퍼볼·대량 골드 6개 + 끝방 준전설·탈출 포탈)
      if (n.challenge && lay.farSpot) {
        const [fx, fy] = lay.farSpot;
        m.spawn('sub_legend', fx, fy);
        m.reserve(fx - 2, fy - 2, fx + 2, fy + 2);
        // 끝방 보상 상자 2개 (하이퍼볼 ×5 + 골드 10,000G) + 탈출 포탈
        m.place('chest', fx - 2, fy - 1, { force: true, props: { interact: 'loot', loot: 'hyper_ball', qty: 5 } });
        m.place('chest', fx + 2, fy - 1, { force: true, props: { interact: 'loot', loot: 'gold', qty: 10000 } });
        m.place('portal', fx + 1, fy + 2, { block: false, force: true });
        m.warp(fx + 1, fy + 2, 1, 1, n.parent, `from_${m.name}`);
        // 입구 안내 표지판
        const ep = lay.points[0];
        if (ep && !lay.wall[ep.y - 1]?.[ep.x + 1]) {
          m.place('sign', ep.x + 1, ep.y - 1, { force: true, props: { interact: 'sign', text: n.id === 'fog_labyrinth'
            ? '🌫️ 안개 숲의 미로\n짙은 안개를 뚫고 가장 깊은 방에 도달하면\n하이퍼볼·골드 보물과 준전설 「미림」이 기다린다!\n✨ 이 던전은 이로치 출현율이 2배입니다!'
            : '🕳️ 어둠의 동굴 탈출 미로\n코앞밖에 보이지 않는 칠흑의 미로.\n하이퍼볼·골드 보물과 끝방 탈출 포탈,\n그리고 준전설 「닉시온」이 기다린다!\n✨ 이 던전은 이로치 출현율이 2배입니다!' } });
        }
        // 미로 중간중간 숨겨진 보물 상자 4개 (하이퍼볼 ×3~4, 골드 4,000~6,000G)
        const rewards = [
          ['hyper_ball', 3],
          ['gold', 4000],
          ['hyper_ball', 4],
          ['gold', 6000],
        ];
        const far = (q) => Math.min(...lay.points.map((p) => Math.hypot(p.x - q[0], p.y - q[1])));
        const sorted = [...floor].filter(([x, y]) => canSafeBlock(m, x, y) && Math.hypot(x - fx, y - fy) >= 6).sort((a, b) => far(b) - far(a)), got = [];
        for (const q of sorted) { if (got.length >= rewards.length) break; if (got.some((g) => Math.hypot(g[0] - q[0], g[1] - q[1]) < 8)) continue; got.push(q); }
        got.forEach(([x, y], idx) => {
          const [lootItem, lootQty] = rewards[idx];
          m.place('chest', x, y, { force: true, props: { interact: 'loot', loot: lootItem, qty: lootQty } });
          m.reserve(x, y, x, y);
          const i = floor.findIndex((f) => f[0] === x && f[1] === y);
          if (i >= 0) floor.splice(i, 1);
        });
      } else {
        const far = (q) => Math.min(...lay.points.map((p) => Math.hypot(p.x - q[0], p.y - q[1])));
        const sorted = [...floor].filter(([x, y]) => canSafeBlock(m, x, y)).sort((a, b) => far(b) - far(a)), got = [];
        for (const q of sorted) { if (got.length >= 2) break; if (got.some((g) => Math.hypot(g[0] - q[0], g[1] - q[1]) < 9)) continue; got.push(q); }
        for (const [x, y] of got) { stash(m, n, R2, 'chest', x, y); const i = floor.findIndex((f) => f[0] === x && f[1] === y); if (i >= 0) floor.splice(i, 1); }
      }
    }
    if (!n.safe) trainers(m, { ...n, biome: n.theme }, R, floor.length ? [floor[0], floor[Math.floor(floor.length / 2)], floor[floor.length - 1]] : [], n.spire ? 3 : n.tier >= 5 ? 2 : 1, n.spire ? [['성간단 단원', 'grunt_m'], ['성간단 단원', 'grunt_f'], ['성간단 특공대', 'grunt_elite_m']] : CLASSES.cave);
    m.props.push({ name: 'cave', type: 'string', value: 'true' }, { name: 'bg', type: 'string', value: `cave_${n.id}` }, { name: 'theme', type: 'string', value: n.theme }, { name: 'battleBg', type: 'string', value: 'cave' }, { name: 'title', type: 'string', value: n.name }, { name: 'biome', type: 'string', value: 'cave' });
    { const f = m.spawns.find((sp) => sp.name === `from_${lay.points[0].to}`); m.spawn('player', Math.floor(f.x / 16), Math.floor(f.y / 16)); }
    if (!n.safe) addEncounters(n.id, POOLS[n.theme] ?? POOLS.rock, n.tier, n.theme, n.theme === 'sea');
    return m;
  }

  // ── 관장 · 사천왕 · 챔피언 ───────────────────────────
  function genLeaders() {
    const order = ['harbor', 'maple', 'forge', 'ember', 'lumina', 'frost', 'summit'];
    order.forEach((town, i) => {
      const g = GYMS[town], lv = [14, 20, 26, 31, 36, 41, 45][i] ?? 14 + i * 6;   // 관장 레벨: 그 근처 야생보다 5레벨쯤 위 (자동 플레이 검사로 맞춤)
      data.trainers[`leader_${town}`] = {
        id: `leader_${town}`, name: g.name, title: `${nodes[town].name} 관장`, sprite: `leader_${town}`, map: `gym_${town}`, sight: 0,
        team: g.species.map((s, k) => [s, lv + k]), reward: 300 + i * 150, badge: g.badge,
        intro: [`${nodes[town].name} 도장에 잘 왔어. 나는 관장 ${g.name}.`, g.type === '혼합' ? '별자리처럼 여러 속성을 엮은 내 팀, 하나의 상성으로는 못 이길걸!' : `${g.type} 타입의 진짜 힘, 보여 줄게!`],
        defeat: [`…훌륭해. 이 「${g.badgeName}」를 받아.`], after: ['다음 도시의 관장은 더 강할 거야. 계속 나아가!'],
      };
      // 도장 관원 4명 (최종 별마루 도장은 9개 방 워프 미궁에 맞춰 6명)
      const gymCast = town === 'summit'
        ? [['도장 관원', 'ace_m'], ['도장 관원', 'ace_f'], ['별빛 연구원', 'researcher'], ['도장 관원', 'lass'], ['별빛 탐험가', 'explorer'], ['수석 관원', 'ace_f']]
        : town === 'harbor'
          ? [['수영 관원', 'swimmer'], ['도장 관원', 'ace_f'], ['수영 관원', 'swimmer'], ['수석 관원', 'ace_m']]
          : town === 'forge'
            ? [['대장간 관원', 'hiker'], ['도장 관원', 'ace_m'], ['광산 관원', 'hiker'], ['수석 관원', 'ace_f']]
            : [['도장 관원', 'ace_m'], ['도장 관원', 'ace_f'], ['도장 관원', 'lass'], ['수석 관원', 'explorer']];
      gymCast.forEach(([title, sprite], k) => {
        const id = `gym_${town}_t${k + 1}`;
        data.trainers[id] = { id, name: nextName(), title, sprite, map: `gym_${town}`, sight: 3, team: [[g.species[k % g.species.length], Math.max(5, lv - 4 + (k % 3))], [g.species[(k + 1) % g.species.length], Math.max(6, lv - 3 + (k % 3))]], reward: 40 * lv,
          intro: [`관장님께 가려면 이 퍼즐과 나를 넘어야 해! ${typeTalk(g.type)} 힘을 보여 주지!`], defeat: ['관장님은 나보다 훨씬 강해!'], after: [g.type === '혼합' ? '관장님은 여러 속성을 섞어 써. 파티를 고르게 꾸려 와!' : `관장님은 ${g.type} 타입이야. 상성을 잘 생각해 봐.`] };
      });
    });
    const elites = [
      ['elite1', '현우', '바람의 사천왕', ['poreureu', 'busit', 'jagal'], 50],
      ['elite2', '미란', '물의 사천왕', ['mallang', 'pongpong', 'chalang'], 51],
      ['elite3', '강혁', '불꽃의 사천왕', ['busit', 'morak', 'jagal'], 52],
      ['elite4', '세라', '숲의 사천왕', ['posil', 'saerok', 'ikkigom'], 53],
      ['champion', '하람', '챔피언', ['astra', 'ikkigom', 'mallang', 'busit', 'banjjak'], 56],
    ];
    elites.forEach(([id, name, title, team, lv], i) => {
      data.trainers[id] = { id, name, title, sprite: id, map: 'league', sight: 0, team: team.map((s, k) => [s, lv + k]), reward: 2000 + i * 500,
        requires: i === 0 ? [] : [elites[i - 1][0]],
        intro: id === 'champion' ? ['여기까지 온 걸 환영해. 나는 루미 리그 챔피언 하람.', '모든 걸 걸고, 최고의 승부를 하자!'] : [`나는 ${title} ${name}. 여기서 너의 여행은 끝이야!`],
        defeat: id === 'champion' ? ['…졌다. 오늘부터 네가 이 지방의 챔피언이야!'] : ['대단하군. 다음 방으로 가라.'], after: ['다음 방에서 더 강한 상대가 기다리고 있어.'] };
    });
    // 도전의 탑 · 폐저택
    [['tower_1', '에이스 트레이너', 'ace_m', ['ikkigom', 'busit', 'mallang'], 48], ['tower_2', '에이스 트레이너', 'ace_f', ['saerok', 'chalang', 'jagal'], 50], ['tower_3', '탑의 주인', 'gentleman', ['astra', 'morak', 'chalang', 'saerok'], 55]].forEach(([id, title, sprite, team, lv], i) => {
      data.trainers[id] = { id, name: nextName(), title, sprite, map: 'tower', sight: id === 'tower_3' ? 0 : 3, team: team.map((s, k) => [s, lv + k]), reward: 1500 + i * 500, requires: i === 0 ? [] : [`tower_${i}`],
        intro: [id === 'tower_3' ? '이 탑 꼭대기까지 올라온 건 오랜만이군. 전력으로 상대해 주지.' : '도전의 탑에 온 걸 환영해. 진짜 실력만이 통하는 곳이야!'], defeat: ['훌륭한 승부였어.'], after: ['또 도전하러 와!'] };
    });
    data.trainers.chateau_ghost = { id: 'chateau_ghost', name: '???', title: '창백한 소녀', sprite: 'lady', map: 'chateau', sight: 3, team: [['banjjak', 30], ['banjjak', 31], ['astra', 32]], reward: 900,
      intro: ['…여기서 나가고 싶어? 그럼 나랑 놀아 줘.'], defeat: ['…재밌었어. 또 와.'], after: ['(소녀는 어느새 사라지고 없다…)'] };
  }
}
