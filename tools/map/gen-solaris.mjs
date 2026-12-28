// 솔라리스 신대륙 (Lv.60 ~ Lv.150) 맵 · 트레이너 · NPC · 야생출현 생성기
// 기존 루미나 본토(gen-world.mjs) 생성이 끝난 뒤 호출되어 기존 맵의 시드·좌표를 전혀 흔들지 않습니다.
import { MapBuilder, G, D, Wt, S, gid } from './lib.mjs';
import { ROW, WOOD, DECOR } from '../art/tiles.mjs';
import { BUILDINGS } from '../art/town.mjs';
import { ADV_BUILDINGS } from '../art/adventure.mjs';
import { rng } from '../art/lib/img.mjs';
import { caveLayout, caveExits } from './cavegen.mjs';
import { SOLARIS_TOWNS, SOLARIS_ROUTES, SOLARIS_DUNGEONS, SOLARIS_TRIALS } from './solaris-spec.mjs';
import { SOLARIS_BIOME_EXTRAS } from '../data/solaris-lumis-spec.mjs';

const ALL_B = { ...BUILDINGS, ...ADV_BUILDINGS };
const cells = (key) => {
  const b = ALL_B[key];
  return { w: Math.round(b.w / 16), h: Math.ceil((b.wallH + 7) / 16), door: Math.floor((b.doorX + 7) / 16) };
};
const hashStr = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

export const SOLARIS_TREES = {
  coral: ['palm', 'palm', 'oak'],
  sakura: ['oak_autumn', 'oak_apple', 'oak'],
  amethyst: ['pine', 'dead_tree', 'oak'],
  golden: ['cactus', 'palm', 'dead_tree'],
  aurora: ['pine_snow', 'pine_snow', 'pine'],
};
const SOLARIS_SCATTER = {
  coral: [['rock', 6, 1], ['bush', 3, 2]],
  sakura: [['bush_berry', 6, 2], ['bush', 5, 2], ['stump', 3, 1]],
  amethyst: [['rock_big', 5, 2], ['rock', 7, 1]],
  golden: [['rock', 6, 1], ['rock_big', 4, 2]],
  aurora: [['rock', 5, 1], ['rock_big', 3, 2]],
};
const SOLARIS_BATTLE_BG = {
  coral: 'water', sakura: 'grass', amethyst: 'cave', golden: 'sand', aurora: 'snow',
};
const SOLARIS_POOLS = {
  coral:    ['coralin', 'coralking', 'prismcrab', 'abyssray', ...SOLARIS_BIOME_EXTRAS.coral],
  sakura:   ['sakurabi', 'sakurfox', 'blossomoth', ...SOLARIS_BIOME_EXTRAS.sakura],
  amethyst: ['amethy', 'amethgolem', 'prismcrab', 'starowl', ...SOLARIS_BIOME_EXTRAS.amethyst],
  golden:   ['solcub', 'solsphinx', 'sunfalcon', ...SOLARIS_BIOME_EXTRAS.golden],
  aurora:   ['aurabear', 'auratitan', 'aurorawolf', 'skydrake', 'celestdrake', ...SOLARIS_BIOME_EXTRAS.sky.filter((id) => id.endsWith('a')), ...SOLARIS_BIOME_EXTRAS.aurora, ...SOLARIS_BIOME_EXTRAS.sky],
  sea:      ['coralin', 'coralking', 'abyssray', 'prismcrab', ...SOLARIS_BIOME_EXTRAS.coral.slice(0, 12)],
  fog:      ['sakurabi', 'sakurfox', 'blossomoth', ...SOLARIS_BIOME_EXTRAS.sakura.slice(0, 12)],
  crystal:  ['amethy', 'amethgolem', 'prismcrab', 'starowl', ...SOLARIS_BIOME_EXTRAS.amethyst.slice(0, 12)],
  dark:     ['sol_d1a', 'sol_d2a', 'sol_d3a', 'sol_l2a', 'sol_l3a', 'sol_n2a', 'abyssray', 'celestdrake', 'starowl', ...SOLARIS_BIOME_EXTRAS.sky],
  ruin:     ['solcub', 'solsphinx', 'sunfalcon', ...SOLARIS_BIOME_EXTRAS.golden.slice(0, 12)],
  ice:      ['sol_i1a', 'sol_i2a', 'sol_i3a', 'sol_t2a', 'sol_t3a', 'sol_k3a', 'sol_i1b', 'sol_i2b', 'aurabear', 'auratitan', 'aurorawolf', ...SOLARIS_BIOME_EXTRAS.aurora],
};
const SOLARIS_FORAGE = {
  coral:    [['coral_pearl', 45], ['star_shard', 25], ['berry', 30]],
  sakura:   [['sakura_petal', 50], ['lumi_herb', 25], ['berry', 25]],
  amethyst: [['amethyst_ore', 45], ['star_shard', 30], ['orichalcum_ore', 25]],
  golden:   [['orichalcum_ore', 45], ['fire_pepper', 25], ['star_shard', 30]],
  aurora:   [['aurora_shard', 50], ['starcore_ore', 25], ['star_shard', 25]],
};
const SOLARIS_FISH = (tier) => ({
  items: [
    ['fish_coral_bream', 34],
    ['fish_aurora_koi', 28],
    ['fish_abyss_dragon', Math.min(28, 10 + (tier - 10) * 2)],
    ['fish_rainbow', 16],
  ],
  lumi: [
    ['coralin', tierLevel(tier) - 2, tierLevel(tier) + 2, 14],
    ['coralking', tierLevel(tier) + 1, tierLevel(tier) + 5, 8],
    ['sol_i1a', tierLevel(tier) - 1, tierLevel(tier) + 3, 6],
    ['sol_i2a', tierLevel(tier) - 1, tierLevel(tier) + 3, 6],
    ['chalang3', tierLevel(tier) + 2, tierLevel(tier) + 6, 4],
  ],
});

/** 티어 10~18 → 솔라리스 레벨 (Lv.60 ~ Lv.144) */
export function tierLevel(tier) {
  return Math.min(144, 60 + Math.max(0, tier - 10) * 10);
}

function makeEncounters(poolKey, tier, seed = 0) {
  const pool = SOLARIS_POOLS[poolKey] ?? SOLARIS_POOLS.coral;
  const lv = tierLevel(tier);
  // 144종 솔라리스 생태계가 모든 도로·던전에 고루 출현하도록 8종씩 순환 배치 (낮/밤 서로 다른 조합!)
  const rotDay = (seed * 7) % pool.length;
  const rotNight = (seed * 7 + 4) % pool.length;
  const sliceWrap = (arr, start, count) => Array.from({ length: Math.min(count, arr.length) }, (_, i) => arr[(start + i) % arr.length]);
  const dayPick = sliceWrap(pool, rotDay, 8);
  const nightPick = sliceWrap(pool, rotNight, 8);
  const day = dayPick.map((sp, i) => [sp, Math.max(60, lv - 2), Math.min(148, lv + 4), Math.max(5, 22 - i * 2)]);
  const night = nightPick.map((sp, i) => [sp, Math.max(60, lv - 1), Math.min(148, lv + 5), Math.max(5, 20 - i * 2)]);
  return { day, night };
}

const OPP = { N: 'S', S: 'N', E: 'W', W: 'E' };
function sideOf(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  return Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : (dy > 0 ? 'S' : 'N');
}

/** 솔라리스 그래프 빌드 (art/region.mjs 의 동굴 배경 · worldmap_solaris.png 도 공용 사용) */
export function buildSolarisGraph() {
  const nodes = {};
  const add = (n) => { nodes[n.id] = { links: [], region: 'solaris', ...n }; return nodes[n.id]; };
  for (const t of SOLARIS_TOWNS) add({ ...t, kind: 'town' });

  for (const [num, aId, bId, label, biome, tLo, tHi] of SOLARIS_ROUTES) {
    const a = nodes[aId], b = nodes[bId];
    const id1 = `sol_r${num}`, id2 = `sol_r${num}b`;
    add({
      id: id1, kind: 'route', num: 100 + num, seg: 0, segs: 2,
      name: `솔라리스 ${num}번 길 · ${label} (1/2)`, biome, tier: tLo,
      x: Math.round(a.x + (b.x - a.x) * 0.34), y: Math.round(a.y + (b.y - a.y) * 0.34),
    });
    add({
      id: id2, kind: 'route', num: 100 + num, seg: 1, segs: 2,
      name: `솔라리스 ${num}번 길 · ${label} (2/2)`, biome, tier: tHi,
      x: Math.round(a.x + (b.x - a.x) * 0.68), y: Math.round(a.y + (b.y - a.y) * 0.68),
    });
    const linkEdge = (u, v) => {
      const s = sideOf(u, v);
      u.links.push({ to: v.id, type: 'edge', side: s });
      v.links.push({ to: u.id, type: 'edge', side: OPP[s] });
    };
    linkEdge(a, nodes[id1]);
    linkEdge(nodes[id1], nodes[id2]);
    linkEdge(nodes[id2], b);
  }

  for (const d of SOLARIS_DUNGEONS) {
    const dn = add({ ...d, kind: 'cave', biome: 'cave' });
    const p = nodes[d.parent];
    if (p.kind === 'cave') {
      p.links.push({ to: dn.id, type: 'stairsUp' });
      dn.links.push({ to: p.id, type: 'stairsDown' });
    } else {
      p.links.push({ to: dn.id, type: 'mouth', side: sideOf(p, dn) });
      dn.links.push({ to: p.id, type: 'mouthBack' });
    }
  }
  return nodes;
}

/**
 * 1) 물결항 동쪽 도로(`route5`) 남쪽 바다에 Lv.60+ 솔라리스 보트 선착장 추가
 * 2) 솔라리스 신대륙 전체 38개 야외/던전 맵 + 트레이너 + NPC + 출현 데이터 생성
 */
export function buildSolarisRegion(mainBuilders, data) {
  const nodes = buildSolarisGraph();
  const builders = [];

  // ── 1. 물결항 동쪽 5번 도로(route5) 남쪽 해안에 Lv.60+ 보트 선착장 증설 ──
  const r5 = mainBuilders.find((b) => b.name === 'route5');
  if (r5) {
    const dockX = 11, seaTop = 28;
    // 도로(y=17)에서 남쪽 선착장 입구(y=27)까지 깨끗한 돌길 연결
    r5.path(dockX, 17, dockX, seaTop - 1, 2, S);
    for (let y = 17; y <= seaTop - 1; y++) {
      for (let x = dockX; x <= dockX + 1; x++) {
        r5.blocked[y][x] = false;
        r5.reserved[y][x] = true;
      }
    }
    // 기존 나무·풀·바위 중 선착장 통로를 막는 오브젝트 제거
    r5.objects = r5.objects.filter((o) => {
      const cx = o.properties?.find((p) => p.name === 'cellX')?.value;
      const cy = o.properties?.find((p) => p.name === 'cellY')?.value;
      if (cx == null || cy == null) return true;
      return !(cx >= dockX - 2 && cx <= dockX + 3 && cy >= 17 && cy <= seaTop + 4);
    });
    // 목조 잔교 (바다 위로 5칸 뻗음)
    for (let y = seaTop - 1; y <= seaTop + 3; y++) {
      r5.setBridge(dockX, y, ROW.WOOD, WOOD.DOCK_H);
      r5.setBridge(dockX + 1, y, ROW.WOOD, WOOD.DOCK_H);
      r5.blocked[y][dockX] = r5.blocked[y][dockX + 1] = false;
      r5.reserved[y][dockX] = r5.reserved[y][dockX + 1] = true;
    }
    r5.warp(dockX, seaTop + 3, 2, 1, 'sol_port', 'from_route5', { ferry: 1, minLevel: 60 });
    r5.spawn('from_sol_port', dockX, seaTop - 2);
    r5.place('lamp', dockX - 1, seaTop - 2, { force: true });
    r5.place('lamp', dockX + 2, seaTop - 2, { force: true });
    r5.place('sign', dockX + 2, seaTop - 1, {
      force: true,
      props: {
        interact: 'sign',
        text: '⛵ 솔라리스 군도행 외해 범선 선착장\n파티에 Lv.60 이상 루미가 있으면 부두 끝에서 신대륙 「산호항」으로 출항할 수 있어요! (Lv.60 ~ Lv.150)',
      },
    });
    // 선장 해오름 NPC 스폰 포인트 (wp_sol_captain_r5 + 정식 NpcDef 스케줄/대사)
    r5.spawn('wp_sol_captain_r5', dockX - 1, seaTop - 1, { face: 'right' });
    const capLines = [
      '허허! 자네, 남쪽 수평선 너머 미지의 신대륙 「솔라리스 군도」 소문을 듣고 왔군!',
      '그곳은 Lv.60부터 Lv.150까지의 강자들이 모이는 고대 별빛 문명의 땅이지. 에메랄드 산호해부터 벚꽃숲, 자수정 협곡, 천공 성채까지 펼쳐져 있다네!',
      '파티에 Lv.60 이상 루미가 1마리라도 있으면 바로 옆 부두 끝으로 걸어가 배를 타게나! 언제든 본토로 돌아올 수도 있으니 안심하게!',
    ];
    data.npcs.sol_captain_r5 = {
      id: 'sol_captain_r5', name: '선장 해오름', title: '솔라리스 외해 범선 선장',
      sprite: 'sol_captain', speed: 34, color: '#3b82f6',
      schedule: [{ time: 600, map: 'route5', to: 'wp_sol_captain_r5', idle: 'stand', face: 'right' }],
      dialogue: { first: capLines, morning: capLines, afternoon: capLines, evening: capLines, rain: capLines, random: capLines },
    };
  }

  // 물결항 동쪽 출구 안내 표지판에도 신대륙 선착장 힌트 추가
  const hb = mainBuilders.find((b) => b.name === 'harbor');
  if (hb) {
    const eastSign = hb.objects.find((o) => o.type === 'sign' && (o.properties?.find((p) => p.name === 'text')?.value ?? '').includes('5번 도로'));
    if (eastSign) {
      const tp = eastSign.properties.find((p) => p.name === 'text');
      if (tp) tp.value += '\n⛵ 남쪽 해안에 신대륙 「솔라리스 군도(Lv.60+)」 보트 선착장 개항!';
    }
  }

  // ── 2. 솔라리스 마을 8곳 생성 ──
  const SOL_NAMES = ['유나', '카인', '리안', '소라야', '마루', '세아린', '도겸', '이솔', '하린', '제이', '루아', '타오', '미르', '노아', '실비아', '레온', '아델', '연우', '시온', '벨라', '로한', '클라라', '지안', '에덴'];
  let nameIdx = 0;
  const nextSolName = () => SOL_NAMES[nameIdx++ % SOL_NAMES.length];

  function canClear(m, x, y) {
    return m.inb(x, y) && !m.blocked[y][x] && !m.reserved[y][x] && m.terrain[y][x] !== Wt;
  }
  function fillRect(m, x0, y0, x1, y1, v) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) m.setT(x, y, v);
  }
  function paintEdges(m, n, W, H, cx, cy, roadT) {
    const bySide = { N: [], S: [], E: [], W: [] };
    for (const l of n.links) if (l.type === 'edge') bySide[l.side].push(l);
    for (const [side, list] of Object.entries(bySide)) {
      list.forEach((l, i) => {
        const horiz = side === 'N' || side === 'S';
        const span = horiz ? W : H;
        const p = Math.round((span * (i + 1)) / (list.length + 1));
        if (side === 'N') {
          m.path(p, 0, p, cy, 2, roadT);
          m.path(Math.min(p, cx), cy, Math.max(p, cx), cy, 2, roadT);
          m.warp(p - 1, 0, 3, 1, l.to, `from_${n.id}`);
          m.spawn(`from_${l.to}`, p, 2);
          m.reserve(p - 2, 0, p + 2, 3);
        } else if (side === 'S') {
          m.path(p, cy, p, H - 1, 2, roadT);
          for (let y = cy; y < H; y++) for (let x = Math.max(1, p - 1); x <= Math.min(W - 2, p + 1); x++) {
            if (m.terrain[y][x] === Wt) { m.setBridge(x, y, ROW.WOOD, WOOD.DOCK_H); m.blocked[y][x] = false; }
          }
          m.path(Math.min(p, cx), cy, Math.max(p, cx), cy, 2, roadT);
          m.warp(p - 1, H - 1, 3, 1, l.to, `from_${n.id}`);
          m.spawn(`from_${l.to}`, p, H - 3);
          m.reserve(p - 2, H - 4, p + 2, H - 1);
        } else if (side === 'W') {
          m.path(0, p, cx, p, 2, roadT);
          m.path(cx, Math.min(p, cy), cx, Math.max(p, cy), 2, roadT);
          m.warp(0, p - 1, 1, 3, l.to, `from_${n.id}`);
          m.spawn(`from_${l.to}`, 2, p);
          m.reserve(0, p - 2, 3, p + 2);
        } else {
          m.path(cx, p, W - 1, p, 2, roadT);
          m.path(cx, Math.min(p, cy), cx, Math.max(p, cy), 2, roadT);
          m.warp(W - 1, p - 1, 1, 3, l.to, `from_${n.id}`);
          m.spawn(`from_${l.to}`, W - 3, p);
          m.reserve(W - 4, p - 2, W - 1, p + 2);
        }
      });
    }
  }

  function buildSolTown(n) {
    const R = rng(hashStr(`sol_town_${n.id}`));
    const W = n.city ? 54 : 46, H = n.coastal ? 44 : 38;
    const m = new MapBuilder(n.id, W, H, 1);
    const cx = Math.floor(W / 2), cy = Math.floor(H * (n.coastal ? 0.48 : 0.54));
    const seaTop = H - 7;
    if (n.coastal) fillRect(m, 0, seaTop, W - 1, H - 1, Wt);
    // 광장
    fillRect(m, cx - 8, cy - 4, cx + 8, cy + 4, S);
    m.reserve(cx - 8, cy - 4, cx + 8, cy + 4);
    paintEdges(m, n, W, H, cx, cy, S);

    // 핵심 건물 배치 (북쪽 줄: 루미 센터 · 상점/특수건물 · 시련장/대전당)
    const rowN = Math.max(10, cy - 6);
    const bList = [
      { key: 'center', interact: 'center', interior: 'in_center' },
      {
        key: n.special === 'in_sol_forge' ? 'smithy' : n.special === 'in_sol_teahouse' ? 'cafe' : n.special === 'in_boutique' ? 'boutique' : 'hall',
        interact: n.special === 'in_sol_hq' ? 'shop:sol_port_shop' : n.special === 'in_sol_forge' ? 'shop:sol_crystal_shop' : n.special === 'in_sol_citadel' ? 'league' : 'hall',
        interior: n.special ?? 'in_shop_w',
      },
    ];
    if (n.trial) {
      bList.push({ key: 'gym', interact: 'gym', interior: `trial_${n.id}` });
    } else if (n.city && !n.citadel) {
      bList.push({ key: 'dept', interact: 'dept', interior: 'in_dept_1f' });
    } else {
      bList.push({ key: 'shop_w', interact: 'shop:sol_port_shop', interior: 'in_shop_w' });
    }
    const totalW = bList.reduce((a, b) => a + cells(b.key).w, 0) + (bList.length - 1) * 3;
    let curX = Math.max(4, Math.floor(cx - totalW / 2));
    for (const b of bList) {
      const c = cells(b.key);
      const doorX = curX + c.door;
      m.place(b.key, curX, rowN, { w: c.w, h: c.h, force: true, props: { interact: b.interact, doorCellX: doorX, interior: b.interior } });
      m.reserve(curX - 1, rowN - c.h - 2, curX + c.w, rowN + 1);
      m.path(doorX, rowN + 1, doorX, cy, 1, S);
      m.path(Math.min(doorX, cx), cy, Math.max(doorX, cx), cy, 1, S);
      curX += c.w + 3;
    }

    // 남쪽 줄 보조 주택 2채
    const rowS = n.coastal ? Math.min(seaTop - 4, cy + 8) : Math.min(H - 6, cy + 9);
    for (const [hk, hx] of [['house_a', cx - 13], ['house_b', cx + 8]]) {
      const c = cells(hk);
      if (hx >= 4 && hx + c.w < W - 4 && rowS - c.h > cy + 2) {
        const doorX = hx + c.door;
        m.place(hk, hx, rowS, { w: c.w, h: c.h, force: true, props: { interact: `home:${n.id}`, doorCellX: doorX, interior: `in_${hk}` } });
        m.reserve(hx - 1, rowS - c.h - 1, hx + c.w, rowS + 1);
        m.path(doorX, cy, doorX, rowS + 1, 1, S);
      }
    }

    // 산호항: 본토(5번 도로)행 귀환 부두!
    if (n.id === 'sol_port') {
      const dx = cx - 1;
      m.path(cx, cy, cx, seaTop - 1, 2, S);
      for (let y = seaTop - 1; y <= seaTop + 3; y++) {
        m.setBridge(dx, y, ROW.WOOD, WOOD.DOCK_H);
        m.setBridge(dx + 1, y, ROW.WOOD, WOOD.DOCK_H);
        m.blocked[y][dx] = m.blocked[y][dx + 1] = false;
        m.reserved[y][dx] = m.reserved[y][dx + 1] = true;
      }
      m.warp(dx, seaTop + 3, 2, 1, 'route5', 'from_sol_port', { ferry: 1 });
      m.spawn('from_route5', dx, seaTop - 2);
      m.spawn('player', dx, seaTop - 2);
      m.place('sign', dx - 1, seaTop - 2, {
        force: true,
        props: { interact: 'sign', text: '⛵ 루미나 본토행 정기 범선\n부두 끝까지 걸어가면 본토 5번 도로(물결항 앞)로 돌아갈 수 있어요.' },
      });
    }

    // 동굴/던전 입구 연결
    const mouthLinks = n.links.filter((l) => l.type === 'mouth');
    mouthLinks.forEach((l, i) => {
      const mx = Math.min(W - 6, Math.max(5, cx + (i === 0 ? 14 : -14)));
      const my = 7;
      m.place('cave_mouth', mx, my, { w: 3, h: 2, force: true, props: { text: nodes[l.to].name } });
      m.warp(mx + 1, my, 1, 1, l.to, `from_${n.id}`);
      m.spawn(`from_${l.to}`, mx + 1, my + 1);
      m.reserve(mx - 1, my - 2, mx + 3, my + 2);
      m.path(mx + 1, my + 1, mx + 1, cy, 2, S);
      m.path(Math.min(mx + 1, cx), cy, Math.max(mx + 1, cx), cy, 2, S);
      m.place('sign', mx + 3, my + 1, { force: true, props: { interact: 'sign', text: `⛰️ ${nodes[l.to].name}\n${nodes[l.to].desc ?? ''}` } });
    });

    // 가로등 · 표지판 · 벤치 · 화분
    for (const [dx, dy] of [[-7, -3], [7, -3], [-7, 3], [7, 3]]) if (m.inb(cx + dx, cy + dy)) m.place('lamp', cx + dx, cy + dy, { force: true });
    m.place('bench', cx - 4, cy + 2, { w: 2, force: true, props: { interact: 'bench' } });
    m.place('sign', cx + 4, cy + 2, {
      force: true,
      props: {
        interact: 'sign',
        text: `✨ ${n.name} (권장 Lv.${tierLevel(n.tier)}~${tierLevel(n.tier) + 8})\n${n.desc}${n.trial ? `\n🏛️ 성좌 시련장: ${n.trial}` : ''}`,
      },
    });
    m.spawn('wp_plaza', cx, cy);
    if (!m.spawns.some((s) => s.name === 'player')) m.spawn('player', cx, cy + 1);

    // 마을별 주요 스토리/서브퀘스트 NPC 배치 (각 마을 3명씩 = 총 24명, 정식 NpcDef 스케줄/대사)
    const townNpcSpecs = SOLARIS_TOWN_NPCS[n.id] ?? [];
    const npcOffsets = [[-3, 0], [3, -1], [0, 3]];
    townNpcSpecs.forEach((spec, i) => {
      const [ox, oy] = npcOffsets[i % npcOffsets.length];
      const wpName = `wp_${spec.id}`;
      m.spawn(wpName, cx + ox, cy + oy, { face: 'down' });
      const ls = spec.lines ?? [`${n.name}에 오신 걸 환영해요!`];
      data.npcs[spec.id] = {
        id: spec.id,
        name: spec.name,
        title: spec.title,
        sprite: spec.sprite,
        speed: 34,
        color: '#6b8eb8',
        schedule: [{ time: 600, map: n.id, to: wpName, idle: 'stand', face: 'down' }],
        dialogue: { first: ls, morning: ls, afternoon: ls, evening: ls, rain: ls, random: ls },
      };
    });

    // 자연 채우기 (나무 · 꽃)
    const trees = SOLARIS_TREES[n.biome] ?? ['oak'];
    for (let y = 3; y < (n.coastal ? seaTop - 1 : H - 3); y++) {
      for (let x = 3; x < W - 3; x++) {
        if (!canClear(m, x, y) || m.terrain[y][x] !== G) continue;
        if (R() < 0.06) m.place(trees[Math.floor(R() * trees.length)], x, y, { force: false, props: { frameOffset: Math.floor(R() * 4) } });
        else if (R() < 0.14) m.decor[y * W + x] = gid(ROW.DECOR, DECOR.FLOWER0 + Math.floor(R() * DECOR.FLOWER_COUNT));
      }
    }

    m.props.push(
      { name: 'biome', type: 'string', value: n.biome },
      { name: 'battleBg', type: 'string', value: SOLARIS_BATTLE_BG[n.biome] ?? 'grass' },
      { name: 'title', type: 'string', value: n.name },
      { name: 'region', type: 'string', value: 'solaris' },
    );
    data.maps[n.id] = { name: n.name, kind: 'town', biome: n.biome, x: n.x, y: n.y, tier: n.tier, region: 'solaris' };
    if (n.coastal) data.fish[n.id] = SOLARIS_FISH(n.tier);
    data.forage[n.id] = SOLARIS_FORAGE[n.biome] ?? SOLARIS_FORAGE.coral;
    return m;
  }

  // ── 3. 솔라리스 도로 20개 생성 ──
  function buildSolRoute(n) {
    const R = rng(hashStr(`sol_route_${n.id}`));
    const W = 48, H = 34;
    const m = new MapBuilder(n.id, W, H, 1);
    const cx = Math.floor(W / 2), cy = Math.floor(H / 2);
    paintEdges(m, n, W, H, cx, cy, D);

    // 산호해 / 오로라 도로는 남쪽 또는 북쪽 가장자리에 낚시 연못 배치
    if (n.biome === 'coral' || n.biome === 'aurora') {
      fillRect(m, W - 12, H - 9, W - 5, H - 4, Wt);
      m.reserve(W - 13, H - 10, W - 4, H - 3);
    }

    // 동굴 입구 연결 (sol_r1 → sol_coral_cave)
    for (const l of n.links.filter((x) => x.type === 'mouth')) {
      const mx = cx - 8, my = 6;
      m.place('cave_mouth', mx, my, { w: 3, h: 2, force: true, props: { text: nodes[l.to].name } });
      m.warp(mx + 1, my, 1, 1, l.to, `from_${n.id}`);
      m.spawn(`from_${l.to}`, mx + 1, my + 1);
      m.reserve(mx - 1, my - 2, mx + 3, my + 2);
      m.path(mx + 1, my + 1, mx + 1, cy, 2, D);
      m.place('sign', mx + 3, my + 1, { force: true, props: { interact: 'sign', text: `⛰️ ${nodes[l.to].name}\n${nodes[l.to].desc ?? ''}` } });
    }

    // 풀숲 패치 4구역 (야생 루미 Lv.60~146)
    const grassZones = [[6, 5, 14, 11], [32, 5, 42, 11], [6, 22, 16, 28], [26, 22, 34, 28]];
    for (const [x0, y0, x1, y1] of grassZones) {
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (canClear(m, x, y) && m.terrain[y][x] === G) m.place('tallgrass', x, y, { block: false, force: true });
      }
    }

    // 트레이너 2명 (솔라리스 강자 & 이클립스 단원)
    const lv = tierLevel(n.tier);
    const pool = SOLARIS_POOLS[n.biome] ?? SOLARIS_POOLS.coral;
    const trSpots = [[cx - 6, cy - 2, 'down'], [cx + 6, cy + 2, 'up']];
    trSpots.forEach(([tx, ty, face], i) => {
      const isEclipse = (hashStr(n.id) + i) % 3 === 0;
      const tid = `tr_${n.id}_${i + 1}`;
      const tName = nextSolName();
      const sp1 = pool[(hashStr(n.id) + i * 2) % pool.length];
      const sp2 = pool[(hashStr(n.id) + i * 2 + 1) % pool.length];
      m.spawn(`trainer:${tid}`, tx, ty, { face });
      m.reserve(tx - 1, ty - 1, tx + 1, ty + 1);
      data.trainers[tid] = {
        id: tid,
        name: tName,
        title: isEclipse ? '이클립스 단원' : '솔라리스 엘리트',
        sprite: isEclipse ? 'sol_grunt' : (i % 2 === 0 ? 'ace_m' : 'ace_f'),
        map: n.id,
        sight: 3,
        team: [[sp1, lv + 1], [sp2, Math.min(148, lv + 4)]],
        reward: 800 + (n.tier - 9) * 350,
        intro: isEclipse
          ? ['성좌의 결계는 우리 이클립스 단이 접수한다! 방해하지 마라!']
          : [`솔라리스 ${n.tier - 9}구역에 잘 왔어! Lv.${lv} 실력을 시험해 볼까?`],
        defeat: isEclipse ? ['크윽… 본토에서 온 트레이너가 이렇게 강하다니!'] : ['대단해! 솔라리스에서도 충분히 통할 실력이야!'],
        after: isEclipse ? ['녹티스 수장님께서는 이미 성채로 향하셨다…'] : ['앞쪽 마을의 성좌 시련에 꼭 도전해 봐!'],
      };
    });

    // 보물상자 1개 + 광석 3개 + 채집 반짝이 3개
    const chestLoot = [
      ['astral_ball', 3], ['ether_potion', 3], ['master_elixir', 2], ['astral_candy', 1], ['gold', 5000 + (n.tier - 10) * 1000],
    ][hashStr(n.id) % 5];
    for (let tryN = 0; tryN < 20; tryN++) {
      const lx = 6 + Math.floor(R() * (W - 12)), ly = 5 + Math.floor(R() * (H - 10));
      if (canClear(m, lx, ly) && m.terrain[ly][lx] === G) {
        m.place('chest', lx, ly, { force: true, props: { interact: 'loot', loot: chestLoot[0], qty: chestLoot[1] } });
        m.reserve(lx, ly, lx, ly);
        break;
      }
    }
    const oreType = n.tier >= 15 ? 'ore_star' : 'ore_iron';
    for (let k = 0; k < 3; k++) {
      const ox = 5 + Math.floor(R() * (W - 10)), oy = 5 + Math.floor(R() * (H - 10));
      if (canClear(m, ox, oy) && m.terrain[oy][ox] === G) m.place(oreType, ox, oy, { force: true, props: { mine: n.tier >= 15 ? 'star' : 'iron' } });
    }
    for (let k = 0; k < 3; k++) {
      const fx = 5 + Math.floor(R() * (W - 10)), fy = 5 + Math.floor(R() * (H - 10));
      if (canClear(m, fx, fy) && m.terrain[fy][fx] === G) m.place('glint', fx, fy, { block: false, force: true, props: { interact: 'forage' } });
    }

    // 테두리 나무 + 자연 소품
    const trees = SOLARIS_TREES[n.biome] ?? ['oak'];
    const sc = SOLARIS_SCATTER[n.biome] ?? [['rock', 4, 1]];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const edge = x < 2 || x >= W - 2 || y < 2 || y >= H - 2;
      if (edge && !m.reserved[y][x] && m.terrain[y][x] === G && !m.blocked[y][x]) {
        m.place(trees[Math.floor(R() * trees.length)], x, y, { force: true, props: { frameOffset: Math.floor(R() * 4) } });
      }
    }
    for (const [k, cnt] of sc) for (let i = 0; i < cnt; i++) {
      const sx = 4 + Math.floor(R() * (W - 8)), sy = 4 + Math.floor(R() * (H - 8));
      if (canClear(m, sx, sy) && m.terrain[sy][sx] === G) m.place(k, sx, sy, { force: false });
    }

    const firstSp = m.spawns.find((s) => s.name.startsWith('from_'));
    if (firstSp) m.spawn('player', Math.floor(firstSp.x / 16), Math.floor(firstSp.y / 16));
    else m.spawn('player', cx, cy);

    m.props.push(
      { name: 'biome', type: 'string', value: n.biome },
      { name: 'battleBg', type: 'string', value: SOLARIS_BATTLE_BG[n.biome] ?? 'grass' },
      { name: 'title', type: 'string', value: n.name },
      { name: 'region', type: 'string', value: 'solaris' },
    );
    data.maps[n.id] = { name: n.name, kind: 'route', biome: n.biome, x: n.x, y: n.y, tier: n.tier, region: 'solaris' };
    data.grass[n.id] = makeEncounters(n.biome, n.tier, hashStr(n.id));
    data.forage[n.id] = SOLARIS_FORAGE[n.biome] ?? SOLARIS_FORAGE.coral;
    if (n.biome === 'coral' || n.biome === 'aurora') data.fish[n.id] = SOLARIS_FISH(n.tier);
    return m;
  }

  // ── 4. 솔라리스 던전 10곳 생성 (caveLayout 공용 → cave_sol_*.png 자동 호환!) ──
  function buildSolDungeon(n) {
    const R = rng(hashStr(`sol_cave_${n.id}`));
    const exits = caveExits(n);
    const lay = caveLayout(n.id, exits);
    const W = lay.W, H = lay.H;
    const isOpen = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !lay.wall[y][x];
    const m = new MapBuilder(n.id, W, H, 1);
    m.noGround = true;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (lay.wall[y][x]) m.blocked[y][x] = true;

    const floor = [];
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) if (!lay.wall[y][x]) floor.push([x, y]);

    for (const p of lay.points) {
      if (p.type === 'mouthBack' || p.type === 'stairsDown') {
        m.place('stairs_up', p.x, p.y, { block: false, force: true });
        m.warp(p.x, p.y, 1, 1, p.to, `from_${n.id}`);
        const sx = isOpen(p.x, p.y + 1) ? p.x : isOpen(p.x, p.y - 1) ? p.x : p.x + (isOpen(p.x + 1, p.y) ? 1 : -1);
        const sy = isOpen(p.x, p.y + 1) ? p.y + 1 : isOpen(p.x, p.y - 1) ? p.y - 1 : p.y;
        m.spawn(`from_${p.to}`, sx, sy);
      } else if (p.type === 'stairsUp') {
        m.place('cave_hole', p.x, p.y, { block: false, force: true });
        m.warp(p.x, p.y, 1, 1, p.to, `from_${n.id}`);
        const sx = isOpen(p.x, p.y + 1) ? p.x : isOpen(p.x, p.y - 1) ? p.x : p.x + (isOpen(p.x + 1, p.y) ? 1 : -1);
        const sy = isOpen(p.x, p.y + 1) ? p.y + 1 : isOpen(p.x, p.y - 1) ? p.y - 1 : p.y;
        m.spawn(`from_${p.to}`, sx, sy);
      }
      m.reserve(p.x - 1, p.y - 1, p.x + 1, p.y + 1);
    }

    // 전설/준전설 스폰 위치 (출구에서 가장 먼 방 중심)
    const entryPt = lay.points[0] ?? { x: Math.floor(W / 2), y: H - 4 };
    const sortedFar = [...floor]
      .filter(([x, y]) => !m.reserved[y][x] && Math.hypot(x - entryPt.x, y - entryPt.y) >= 6)
      .sort((a, b) => Math.hypot(b[0] - entryPt.x, b[1] - entryPt.y) - Math.hypot(a[0] - entryPt.x, a[1] - entryPt.y));

    if (n.legend && sortedFar.length) {
      const [lx, ly] = n.chamber ? [Math.floor(W / 2), Math.floor(H / 2) - 2] : sortedFar[0];
      m.spawn('sol_legend', lx, ly);
      m.reserve(lx - 2, ly - 2, lx + 2, ly + 2);
      m.place('sign', lx, ly + 2, {
        force: true,
        props: { interact: 'sign', text: `✨ 고대의 성좌 기운이 서린 성소.\n강력한 전설 루미(Lv.${n.legendLv})의 숨결이 느껴진다…` },
      });
    }

    // 보물상자 3개 (성좌볼 · 마스터 엘릭서 · 성좌 사탕 · 대량 골드)
    const lootList = [['astral_ball', 4], ['master_elixir', 2], ['gold', 8000 + (n.tier - 10) * 1500]];
    const pickedChests = [];
    for (const [x, y] of sortedFar) {
      if (pickedChests.length >= lootList.length) break;
      if (m.reserved[y][x]) continue;
      if (pickedChests.some(([cx, cy]) => Math.hypot(cx - x, cy - y) < 7)) continue;
      pickedChests.push([x, y]);
      const [item, qty] = lootList[pickedChests.length - 1];
      m.place('chest', x, y, { force: true, props: { interact: 'loot', loot: item, qty } });
      m.reserve(x, y, x, y);
    }

    // 던전 내 광맥 4개
    for (let k = 0; k < 4 && floor.length; k++) {
      const [ox, oy] = floor[Math.floor(R() * floor.length)];
      if (!m.reserved[oy][ox] && !m.blocked[oy][ox]) m.place('ore_star', ox, oy, { force: true, props: { mine: 'star' } });
    }

    // 던전 내 트레이너 (이클립스 간부 또는 정예 단원)
    const dungeonBoss = SOLARIS_DUNGEON_BOSSES[n.id];
    if (dungeonBoss && sortedFar.length > 5) {
      const [bx, by] = sortedFar[Math.min(Math.floor(sortedFar.length * 0.35), sortedFar.length - 1)];
      if (!m.reserved[by][bx]) {
        m.spawn(`trainer:${dungeonBoss.id}`, bx, by, { face: 'down' });
        data.trainers[dungeonBoss.id] = { ...dungeonBoss, map: n.id };
      }
    }

    const firstSp = m.spawns.find((sp) => sp.name.startsWith('from_'));
    m.spawn('player', firstSp ? Math.floor(firstSp.x / 16) : Math.floor(W / 2), firstSp ? Math.floor(firstSp.y / 16) : H - 4);

    m.props.push(
      { name: 'cave', type: 'string', value: 'true' },
      { name: 'bg', type: 'string', value: `cave_${n.id}` },
      { name: 'theme', type: 'string', value: n.theme },
      { name: 'battleBg', type: 'string', value: 'cave' },
      { name: 'title', type: 'string', value: n.name },
      { name: 'biome', type: 'string', value: 'cave' },
      { name: 'region', type: 'string', value: 'solaris' },
    );
    data.maps[n.id] = { name: n.name, kind: 'cave', biome: n.theme, x: n.x, y: n.y, tier: n.tier, region: 'solaris' };
    if (!n.safe) data.grass[n.id] = makeEncounters(n.theme, n.tier, hashStr(n.id));
    return m;
  }

  // ── 5. 솔라리스 6대 성좌 시련 수호자 + 대전당 보스 트레이너 등록 ──
  for (const [townId, t] of Object.entries(SOLARIS_TRIALS)) {
    const trialMap = `trial_${townId}`;
    const shortKey = townId.replace('sol_', '');
    data.trainers[t.id] = {
      id: t.id, name: t.name, title: t.title, sprite: t.id, map: trialMap, sight: 0,
      team: t.team.map((sp, k) => [sp, Math.min(148, t.lv + k * 2)]),
      reward: 3500 + (t.lv - 60) * 60,
      badge: t.seal,
      intro: [
        `${nodes[townId].name} 성좌 시련장에 온 도전자여. 나는 ${t.title} ${t.name}!`,
        `${t.type}의 극의가 담긴 내 솔라리스 팀을 넘어 「${t.sealName}」을 증명해 보여라!`,
      ],
      defeat: [`훌륭하다! 진정한 강자의 빛이 보이는군. 「${t.sealName}」을 수여하노라!`],
      after: ['여섯 성좌의 인장을 모두 모아 아스트랄 성채의 결계를 지켜 주게!'],
    };
    for (let k = 1; k <= 2; k++) {
      const subId = `sol_t_${shortKey}${k}`;
      data.trainers[subId] = {
        id: subId, name: nextSolName(), title: '시련 수호 제자', sprite: k === 1 ? 'ace_m' : 'ace_f', map: trialMap, sight: 3,
        team: [[t.team[0], t.lv - 5], [t.team[1], t.lv - 3]],
        reward: 1800 + (t.lv - 60) * 25,
        intro: [`수호자 ${t.name}님께 도전하기 전에 내 시험부터 통과해!`],
        defeat: ['강하구나… 수호자님은 저 안쪽에 계셔!'],
        after: [`${t.name}님은 ${t.type} 속성 최정예 팀을 쓰셔. 단단히 준비해!`],
      };
    }
  }

  // 아스트랄 성채 대전당 최종 3연전 (베스퍼 → 녹티스 Lv.140 → 그랜드 마스터 솔라리스 Lv.150!)
  data.trainers.sol_vesper = {
    id: 'sol_vesper', name: '베스퍼', title: '이클립스 제1간부', sprite: 'sol_vesper', map: 'in_sol_citadel', sight: 0,
    team: [['sakurfox', 132], ['amethgolem', 134], ['celestdrake', 136], ['a5c', 138]],
    reward: 9000,
    intro: ['성채 대전당까지 뚫고 오다니! 수장님께 가기 전에 내가 상대해 주지!'],
    defeat: ['말도 안 돼… 본토 트레이너의 유대가 이 정도라니…'],
    after: ['녹티스 수장님은 안쪽 제단에 계신다… 각오해라.'],
  };
  data.trainers.sol_noctis = {
    id: 'sol_noctis', name: '녹티스', title: '이클립스 단 수장', sprite: 'sol_noctis', map: 'in_sol_citadel', sight: 0,
    requires: ['sol_vesper'],
    team: [['coralking', 138], ['solsphinx', 140], ['auratitan', 141], ['celestdrake', 143], ['eclipsa', 145]],
    reward: 18000,
    intro: [
      '드디어 왔군, 루미나 본토의 영웅. 나는 이클립스 단의 수장 녹티스.',
      '낡은 성좌의 결계를 부수고 내가 새로운 밤의 질서를 세우겠다! 전력으로 덤벼라!',
    ],
    defeat: ['…완벽한 패배군. 여섯 성좌의 빛이 어째서 너를 택했는지 이제야 알겠다.'],
    after: ['안쪽에 계신 그랜드 마스터 솔라리스님과 성좌의 성소가 너를 기다리고 있다.'],
  };
  data.trainers.sol_master = {
    id: 'sol_master', name: '솔라리스', title: '신대륙 그랜드 마스터', sprite: 'sol_master', map: 'in_sol_citadel', sight: 0,
    requires: ['sol_noctis'],
    team: [['coralking', 146], ['sakurfox', 147], ['amethgolem', 148], ['solsphinx', 148], ['auratitan', 149], ['celestdrake', 150]],
    reward: 35000,
    intro: [
      '환영하네, 두 대륙의 빛을 이은 트레이너여. 나는 솔라리스 군도의 그랜드 마스터, 솔라리스.',
      '이클립스 단의 야망을 막고 여기까지 도달한 자네에게 Lv.150 최정점의 승부를 바치겠네!',
    ],
    defeat: ['경이롭군…! 오늘부로 자네는 루미나와 솔라리스 두 대륙을 아우르는 진정한 성좌 마스터일세!'],
    after: ['성채 북쪽 「성좌의 성소」에서 태양의 신화 루미 솔라리온(Lv.148)도 자네를 기다리고 있다네!'],
  };

  // 모든 솔라리스 맵 빌드
  for (const t of SOLARIS_TOWNS) builders.push(buildSolTown(nodes[t.id]));
  for (const [num] of SOLARIS_ROUTES) {
    builders.push(buildSolRoute(nodes[`sol_r${num}`]));
    builders.push(buildSolRoute(nodes[`sol_r${num}b`]));
  }
  for (const d of SOLARIS_DUNGEONS) builders.push(buildSolDungeon(nodes[d.id]));

  return builders;
}

/** 던전 내 이클립스 간부 보스 3명 */
const SOLARIS_DUNGEON_BOSSES = {
  sol_sunken_ship: {
    id: 'sol_sirius', name: '시리우스', title: '이클립스 제2간부', sprite: 'sol_sirius', sight: 3,
    team: [['coralking', 94], ['amethgolem', 96], ['w4c', 98]],
    reward: 6500,
    intro: ['침몰선의 고대 성좌 석판은 우리가 먼저 찾았다! 물러서라!'],
    defeat: ['쳇… 석판 해독 데이터는 이미 보냈다! 태양 피라미드에서 보자!'],
    after: ['이클립스 단의 계획은 아직 끝나지 않았다…'],
  },
  sol_sun_pyramid: {
    id: 'sol_draco', name: '드라코', title: '이클립스 수석 연구원', sprite: 'sol_draco', sight: 3,
    team: [['solsphinx', 106], ['amethgolem', 108], ['celestdrake', 110]],
    reward: 7800,
    intro: ['피라미드의 태양 에테르 증폭 실험을 방해할 셈인가? 표본으로 삼아 주지!'],
    defeat: ['오차가 발생했군… 오로라 빙하 신전으로 철수하겠다!'],
    after: ['에테르 수치가 폭주하고 있다… 어서 오로라 마을로 가 보게.'],
  },
  sol_sky_tower_1f: {
    id: 'sol_frost', name: '프로스트', title: '이클립스 제3간부', sprite: 'sol_frost', sight: 3,
    team: [['auratitan', 124], ['l2c', 126], ['celestdrake', 128]],
    reward: 9500,
    intro: ['천공의 탑 최상층에는 이클립사가 잠들어 있다. 네놈은 여기서 얼어붙어라!'],
    defeat: ['얼음이… 깨졌어?! 이런 열기를 지닌 트레이너라니…'],
    after: ['최상층의 이클립사는 Lv.140이다. 성좌볼을 단단히 챙겨 올라가라.'],
  },
};

/** 8개 솔라리스 마을별 주요 스토리 NPC + 주민 대사 (총 24명) */
const SOLARIS_TOWN_NPCS = {
  sol_port: [
    {
      id: 'sol_serin_port', name: '탐험대장 세린', title: '솔라리스 탐험대장', sprite: 'sol_serin',
      lines: [
        '반가워요, 본토에서 건너온 Lv.60+ 트레이너님! 저는 솔라리스 탐험대장 세린이에요.',
        '지금 이 대륙을 지키던 여섯 성좌의 결계가 정체불명 조직 「이클립스 단」 때문에 흔들리고 있어요.',
        '산호항·하나비·자수정·태양신전·오로라·하늘나루의 6대 성좌 시련을 돌파해 인장을 모아 주시겠어요? 탐험대 본부에서 에테르 포션과 성좌볼도 보급해 드려요!',
      ],
    },
    {
      id: 'sol_port_res1', name: '산호 잠수부 민해', title: '산호항 주민', sprite: 'swimmer',
      lines: [
        '산호항 바다에선 「산호돔」이랑 신종 루미 「산호림」이 나와요!',
        '동쪽 산호 해안길에 있는 「산호 해저동굴」 깊숙한 곳엔 준전설 코랄리아(Lv.115)가 잠들어 있다는 전설이 있죠.',
      ],
    },
    {
      id: 'sol_port_res2', name: '외해 항해사 강산', title: '산호항 주민', sprite: 'fisher',
      lines: [
        '북쪽 심해 절벽길을 따라가면 해저 항구 「아비스항」이 나오고, 동쪽 산호 해안길을 따라가면 벚꽃의 「하나비 마을」이 나와요!',
        '신대륙은 Lv.60부터 시작해서 아스트랄 성채에선 Lv.150까지 올라가니까 레벨업을 꾸준히 해 두세요!',
      ],
    },
  ],
  sol_sakura: [
    {
      id: 'sol_sakura_res1', name: '온천 주인 유화', title: '하나비 마을', sprite: 'luna',
      lines: [
        '하나비 마을에 어서 오세요! 벚꽃 온천 찻집 안의 회복 패드에서 파티를 무료로 회복할 수 있어요.',
        '마을 북쪽 「벚꽃 환상미궁」 안에는 분홍 안개 속에 준전설 「사쿠라야(Lv.120)」가 살고 있답니다.',
      ],
    },
    {
      id: 'sol_sakura_res2', name: '꽃잎 연구원 연서', title: '하나비 마을', sprite: 'researcher',
      lines: [
        '이 근처에 떨어지는 「영혼 벚꽃잎」과 루미풀을 조합하면 체력을 350이나 채워 주는 에테르 포션을 만들 수 있어요!',
        '이 마을 수호자 카에데님은 풀·바람 속성(Lv.82)의 달인이에요. 벚꽃구미호를 조심하세요!',
      ],
    },
    {
      id: 'sol_sakura_res3', name: '여행 시인 해솔', title: '하나비 마을', sprite: 'teo',
      lines: ['흩날리는 영혼 벚꽃 아래서 싸우면 루미들도 기운이 넘치지! 동쪽 벚꽃 안개길 너머엔 자수정 시티가 있다네.'],
    },
  ],
  sol_crystal: [
    {
      id: 'sol_volcan_city', name: '대장장이 볼칸', title: '에테르 명장', sprite: 'sol_volcan',
      lines: [
        '으하하! 본토의 민수 영감 제자인가? 나는 솔라리스 최고의 에테르 대장장이 볼칸일세!',
        '내 대장간에서 오리할콘과 자수정을 다루는 **4티어 에테르 도구(7×7 물뿌리개 포함!)** 와 특훈 왕관을 구할 수 있다네!',
        '북쪽 「자수정 심층광산」 최심부에는 강철 준전설 아메티온(Lv.125)이 버티고 있으니 단단히 준비하게!',
      ],
    },
    {
      id: 'sol_crystal_res1', name: '광석 감정사 수정', title: '자수정 시티', sprite: 'lady',
      lines: ['자수정 원석과 별핵광을 모으면 Lv.60 이상 루미를 잘 잡는 「성좌볼」을 직접 제작할 수 있어요!'],
    },
    {
      id: 'sol_crystal_res2', name: '광산 기사 돌쇠', title: '자수정 시티', sprite: 'miner',
      lines: ['제3시련 수호자 크롬님은 땅·강철(Lv.94) 전문가야. 자수정거신의 방어력이 어마어마하니 특수 기술이 유리해!'],
    },
  ],
  sol_abyss: [
    {
      id: 'sol_abyss_res1', name: '보물 사냥꾼 마린', title: '아비스항', sprite: 'explorer',
      lines: [
        '아비스항 앞바다 「침몰한 고대 범선」에 이클립스 단 간부 시리우스가 숨어들었어!',
        '게다가 이 앞바다에선 희귀 어종 「심해용어」가 낚인다구! 에테르 낚싯대가 있으면 금방 걸릴 거야!',
      ],
    },
    {
      id: 'sol_abyss_res2', name: '심해 학자 나루', title: '아비스항', sprite: 'researcher',
      lines: ['북쪽 유빙 해협길을 건너면 오로라가 춤추는 「오로라 마을」로 바로 올라갈 수 있어요.'],
    },
    {
      id: 'sol_abyss_res3', name: '항구 상인 도원', title: '아비스항', sprite: 'gentleman',
      lines: ['바다 밑에서 건져 올린 별핵광은 성좌 사탕(Lv.+3!)을 만드는 데도 쓰인다네.'],
    },
  ],
  sol_oasis: [
    {
      id: 'sol_arka_oasis', name: '고고학자 아르카', title: '성좌 문명 연구가', sprite: 'sol_arka',
      lines: [
        '아! 세린 대장님이 말한 본토 트레이너분이시군요! 저는 고대 성좌 문명을 연구하는 아르카입니다.',
        '박물관 석판에 따르면, 여섯 성좌의 인장이 모이고 아스트랄 성채의 빛이 회복되면 태초의 신화 루미 「솔라리온(Lv.148)」이 깨어난다고 해요!',
        '동쪽 「태양 피라미드 유적」에 이클립스 연구원 드라코가 침입했으니 꼭 막아 주세요!',
      ],
    },
    {
      id: 'sol_oasis_res1', name: '사막 안내인 카심', title: '태양신전 마을', sprite: 'hiker',
      lines: ['태양신전의 제4시련 수호자 라미아님은 불·격투(Lv.108) 강자야. 태양스핑크스의 성좌파쇄권을 조심해!'],
    },
    {
      id: 'sol_oasis_res2', name: '오아시스 정원사 리라', title: '태양신전 마을', sprite: 'lass',
      lines: ['사막에서 캔 오리할콘 광석은 에테르 장비의 핵심이에요. 북쪽 태양의 순례길로 가면 하늘나루로 올라갈 수 있어요!'],
    },
  ],
  sol_aurora: [
    {
      id: 'sol_aurora_res1', name: '극광 관측원 설하', title: '오로라 마을', sprite: 'skier',
      lines: [
        '밤하늘 오로라가 요즘 유난히 강하게 일렁여요… 북쪽 「오로라 빙하 신전」에서 초전설 「오로리온(Lv.142)」이 깨어나고 있나 봐요!',
        '이곳 설원에서 채집하는 「오로라 결정」으로 체력 900 회복 비약인 마스터 엘릭서를 만들 수 있어요!',
      ],
    },
    {
      id: 'sol_aurora_res2', name: '설원 베테랑 한울', title: '오로라 마을', sprite: 'ace_m',
      lines: ['제5시련 수호자 노르드님은 얼음·전기(Lv.122) 조합을 써. 오로라백곰의 극광창과 뇌신창이 아주 매섭지!'],
    },
    {
      id: 'sol_aurora_res3', name: '빙하 어부 백호', title: '오로라 마을', sprite: 'fisher',
      lines: ['이 동네 연못에선 무지개빛 「오로라잉어」가 낚인다네. 먹으면 파티 루미 체력도 120이나 회복되지!'],
    },
  ],
  sol_sky: [
    {
      id: 'sol_sky_res1', name: '구름 수호자 아린', title: '하늘나루', sprite: 'ace_f',
      lines: [
        '구름 위 「하늘나루」에 오신 걸 환영해요! 여기서 드디어 여섯 번째이자 마지막 시련, 아스트라야님(Lv.136)께 도전할 수 있어요.',
        '북쪽 「천공의 탑」 최상층에는 이클립스 단이 깨우려 한 초전설 「이클립사(Lv.140)」가 기다리고 있으니 꼭 저지해 주세요!',
      ],
    },
    {
      id: 'sol_sky_res2', name: '성좌 특훈관 제노', title: '하늘나루', sprite: 'gentleman',
      lines: ['여기서 동북쪽 「성좌의 회랑」을 넘으면 최종 결전지 「아스트랄 성채」입니다. 파티를 Lv.135~150까지 단련하고 도전하세요!'],
    },
    {
      id: 'sol_sky_res3', name: '별빛 서기관 루미에', title: '하늘나루', sprite: 'researcher',
      lines: ['하늘나루 상점에서는 금왕관·은왕관·성좌 사탕까지 모두 구할 수 있어요. 최종전 준비에 활용해 보세요!'],
    },
  ],
  sol_citadel: [
    {
      id: 'sol_serin_citadel', name: '탐험대장 세린', title: '솔라리스 탐험대장', sprite: 'sol_serin',
      lines: [
        '드디어 아스트랄 성채까지 오셨군요! 여섯 성좌의 인장이 눈부시게 빛나고 있어요!',
        '중앙 「성좌의 대전당」 안에서는 이클립스 수장 녹티스(Lv.145)와 그랜드 마스터 솔라리스(Lv.150)가 기다리고 있어요.',
        '그리고 성채 북쪽 「성좌의 성소」에는 태양의 신화 루미 솔라리온(Lv.148)이 강림해 있으니 꼭 만나 보세요!',
      ],
    },
    {
      id: 'sol_citadel_res1', name: '성채 근위대장 발키르', title: '아스트랄 성채', sprite: 'ace_m',
      lines: ['두 대륙을 제패할 영웅이 눈앞에 서 있군! 대전당 안에는 무료 회복 패드와 마스터 보급관도 준비되어 있다!'],
    },
    {
      id: 'sol_citadel_res2', name: '성좌 현자 오리온', title: '아스트랄 성채', sprite: 'professor',
      lines: ['루미나 본토의 별빛의 씨앗과 솔라리스의 태양 성좌는 본래 하나였지… 자네가 그 두 빛을 마침내 이어 주었네!'],
    },
  ],
};
