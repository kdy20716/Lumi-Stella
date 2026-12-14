// 바람골 마을 (50x58): 루미 센터(회복), 루미 마트, 카페, 풍차, 작은 분수 연못 · 도장(관장 세나)은 남쪽 절벽 양쪽 계단으로 내려가는 전용 광장
import { MapBuilder, G, S, Wt } from './lib.mjs';
import { ADV_BUILDINGS } from '../art/adventure.mjs';
import { BUILDINGS } from '../art/town.mjs';

const ALL = { ...BUILDINGS, ...ADV_BUILDINGS };
const cells = (key) => { const b = ALL[key]; return { w: Math.round(b.w / 16), h: Math.ceil((b.wallH + 7) / 16), door: Math.floor((b.doorX + 7) / 16) }; };

export function buildWindvale() {
  const m = new MapBuilder('windvale', 50, 58, 9090);
  const { W, H } = m;

  m.ellipse(25, 24, 3.6, 2.4, Wt, 0.02);
  m.reserve(20, 20, 30, 28);
  m.path(0, 19, 49, 19, 2, S);                 // 서쪽 입구 → 동쪽 출구 (2번 도로)
  m.path(44, 15, 47, 15, 2, S); m.path(46, 0, 46, 15, 2, S); // 북쪽 출구 (3번 도로)
  m.path(8, 15, 44, 15, 2, S);                 // 건물 앞 거리
  m.path(8, 15, 8, 33, 2, S);
  m.path(8, 33, 42, 33, 2, S);
  m.path(42, 15, 42, 34, 2, S);
  for (let y = 20; y <= 28; y++) for (let x = 19; x <= 31; x++) { const dx = (x + 0.5 - 25) / 6.5, dy = (y + 0.5 - 24) / 4.6; if (dx * dx + dy * dy <= 1 && m.terrain[y][x] !== Wt) { const ix = (x + 0.5 - 25) / 4.4, iy = (y + 0.5 - 24) / 3.2; if (ix * ix + iy * iy > 1) m.setT(x, y, S); } }

  const build = (key, cx, cy, interact) => { const c = cells(key); m.place(key, cx, cy, { w: c.w, h: c.h, force: true, props: { interact, doorCellX: cx + c.door } }); m.reserve(cx - 1, cy - c.h - 3, cx + c.w, cy); return cx + c.door; };
  const centerDoor = build('center', 10, 14, 'center');
  const shopDoor = build('shop_w', 18, 14, 'shop:windvale');
  const cafeDoor = build('cafe', 26, 14, 'shop:cafe');   // 카지노는 도시에만 → 바람골은 카페
  // 도장: 마을 남쪽 절벽 아래 전용 광장 — 양쪽 계단(x=14..15, x=35..36)을 따라 정문(25, 49) 앞 넓은 석조 마당으로 진입
  m.path(14, 33, 14, 51, 2, S);
  m.path(35, 33, 35, 51, 2, S);
  m.path(14, 49, 36, 49, 3, S);
  m.path(22, 52, 28, 52, 1, S);
  const gymDoor = build('gym', 20, 48, 'gym');
  m.reserve(12, 39, 38, 53);
  build('windmill', 36, 14, 'windmill');
  const homeA = build('house_b', 12, 32, 'home:villager');
  build('house_c', 30, 32, 'home:leader');

  for (const [x, y] of [[21, 22], [28, 26], [5, 22]]) m.place('bench', x, y, { w: 2, force: true, props: { interact: 'bench' } });
  for (const [x, y] of [[4, 18], [13, 21], [23, 29], [34, 21], [11, 21], [39, 21], [13, 35], [16, 35], [34, 35], [37, 35], [13, 42], [37, 42], [13, 48], [37, 48], [21, 52], [29, 52]]) m.place('lamp', x, y, { force: true });
  for (const [x, y] of [[centerDoor - 3, 16], [centerDoor + 2, 16], [shopDoor + 2, 16], [cafeDoor + 2, 16], [19, 48], [31, 48], [18, 52], [32, 52]]) m.place('planter', x, y, { force: true });
  m.place('sign', 25, 35, { force: true, props: { interact: 'sign', text: '↙ ↘ 바람골 도장 광장\n관장 세나 · 바람 타입\n양쪽 계단으로 내려가 정문으로 들어가세요.' } });
  m.place('sign', 17, 48, { force: true, props: { interact: 'sign', text: '바람골 도장\n관장 세나 · 바람 타입 도전 접수' } });
  m.place('sign', 2, 21, { force: true, props: { interact: 'sign', text: '바람골 마을\n바람과 풍차의 마을 · 루미 센터 있음' } });
  m.place('sign', 46, 21, { force: true, props: { interact: 'sign', text: '→ 2번 도로 · 갯바람길\n바닷가 물결항으로 이어져요.' } });
  m.place('sign', 44, 4, { force: true, props: { interact: 'sign', text: '↑ 3번 도로 · 단풍오솔길\n단풍골 · 새벽호수 방면' } });
  m.place('hay', 40, 12, { force: true }); m.place('barrel', 41, 12, { force: true });
  // 2.5D 3단: 큰길(아래) → 건물 앞 거리 언덕(가운데) → 뒷산(위)
  m.terrace(16);
  m.terrace(3);
  m.terrace(35);   // 도장 광장으로 내려가는 남쪽 절벽 · 좌우 대칭 계단
  for (const area of [[13, 23, 21, 31], [31, 23, 41, 31]]) { const h = m.hill(4, 2, area); if (h) m.place('planter', h[0] + 1, h[3], { force: true }); }

  m.forest((x, y) => (x < 5 && y >= 17 && y <= 22) || (x > 44 && y >= 17 && y <= 22) || (y < 6 && x >= 44 && x <= 49), 0.1);
  m.scatter('oak', 10); m.scatter('pine', 6); m.scatter('bush', 8, { w: 2 }); m.scatter('bush_berry', 4, { w: 2 });
  m.scatter('tuft', 40, { block: false });
  m.flowers(30, (x, y) => m.terrain[y][x] === G && !m.blocked[y][x]);
  m.sprinkle(40);

  m.spawn('player', 2, 19); m.spawn('from_route1b', 2, 19); m.spawn('wp_gate', 0, 19);
  m.spawn('wp_center', centerDoor + 1, 16); m.spawn('wp_shop', shopDoor + 1, 16); m.spawn('wp_gym', gymDoor, 49); m.spawn('wp_cafe', cafeDoor, 16);
  m.spawn('wp_plaza', 25, 21); m.spawn('wp_home_v', homeA, 33); m.spawn('wp_mill', 38, 16);
  m.spawn('windmill_hub', 38, 7);
  m.warp(0, 18, 1, 4, 'route1b', 'from_windvale');
  m.warp(49, 18, 1, 4, 'route2', 'from_windvale'); m.spawn('from_route2', 47, 19);
  m.warp(45, 0, 4, 1, 'route3', 'from_windvale'); m.spawn('from_route3', 46, 2);
  // 마을 텃밭은 두지 않음: 농사는 집(별빛 농장)에서만
  void S;
  return m;
}
