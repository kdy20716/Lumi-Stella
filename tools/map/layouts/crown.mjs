// 왕관 시티 (112 × 92칸, 코드로 그리는 글자 판) — 바다 위 리그 섬의 마천루 항구 도시
//   남쪽 바다로 뻗은 부두(배 타는 곳) → 해변 산책로 → 바둑판 보행 대로 사이 마천루 숲 → 북쪽 루미 리그
//   섬이라 걸어서 나가는 출구는 없고, 두 부두 끝에서 배를 타요 (WARPS 의 ferry)
//   기호 설명은 layouts/lumina.mjs 맨 위와 같아요. 이 파일을 고치고 `npm run gen:map` 을 실행하세요
import { CityGrid, rng, PALETTE } from '../citykit.mjs';

export const ID = 'crown';
export const PROPS = { biome: 'city', battleBg: 'town', title: '왕관 시티', urban: 'true' };
export const PREBUILT = true;
export const TALL_SCREEN = [12, 8];   // 마천루는 빽빽하게 모여 있어도 됨

const W = 112, H = 92, Y0 = 27;       // Y0: 남쪽 본 도시가 시작하는 줄
const SEA = H - 12;                   // 바다가 시작하는 줄
const R = rng(0xc20a7);
const g = new CityGrid(W, H, '#');

// ── 북쪽 리그 지구 ──
g.rect(50, 4, 61, Y0, ':');                    // 리그로 오르는 광장 길
g.rect(30, 14, 81, 19, ':');                   // 리그 앞 광장
g.rect(4, 22, W - 5, 24, '-');                 // 동서 대로
for (const x of [14, 96]) g.rect(x, 4, x + 2, Y0, '-');

// ── 남쪽 마천루 항구 ──
g.rect(50, Y0, 61, SEA - 4, ':');              // 가운데 보행 광장 대로 (리그 ↔ 부두)
for (const x of [14, 33, 77, 96]) g.rect(x, Y0, x + 2, SEA - 4, '-');   // 남북 대로
for (const y of [Y0 + 13, Y0 + 27, Y0 + 41]) g.rect(4, y, W - 5, y + 2, '-');   // 동서 대로
g.rect(2, SEA - 4, W - 3, SEA - 1, '=');       // 해변 산책로
g.rect(0, SEA, W - 1, H - 1, '~');             // 바다
// 부두: 서쪽(도전의 섬 배) · 가운데(전망 광장) · 동쪽(등대곶 배)
for (const [x0, x1, y1] of [[16, 21, H - 3], [48, 63, H - 6], [90, 95, H - 3]]) g.rect(x0, SEA, x1, y1, '=');
g.rect(52, SEA + 1, 59, H - 7, ':');
for (let x = 3; x < W - 2; x += 7) if (g.get(x, SEA - 1) === '=') g.set(x, SEA - 1, 'l');   // 난간 가로등
g.sidewalks(1, '-', '=', ['#']);
g.sidewalks(1, ':', '=', ['#']);
// 가운데 대로 분수 · 가로수
for (const y of [Y0 + 7, Y0 + 21, Y0 + 35]) { g.rect(54, y, 57, y + 1, '~'); for (const x of [51, 60]) g.set(x, y, 't'); }
for (let y = Y0 + 2; y < SEA - 5; y += 4) for (const x of [50, 61]) if (g.get(x, y) === ':') g.set(x, y, 't');
for (const y of [Y0 + 10, Y0 + 24, Y0 + 38]) { g.set(52, y, 'b'); g.set(53, y, '_'); g.set(58, y, 'b'); g.set(59, y, '_'); }

// 외벽 (바다 쪽은 물이 막음) — 빌딩을 세우기 전에
for (let y = 0; y < SEA; y++) for (let x = 0; x < W; x++) if (x < 2 || y < 2 || x >= W - 2) g.set(x, y, '%');
for (let y = SEA; y < H; y++) for (const x of [0, 1, W - 2, W - 1]) g.set(x, y, '~');

// 이름 있는 건물
const NAMED = {};
NAMED.L = g.named('L', 20, 8, [56, 13], ['#'], [':', '=', '-']);
NAMED.C = g.named('C', 7, 5, [44, SEA - 5]);
NAMED.S = g.named('S', 8, 5, [70, SEA - 5]);
NAMED.F = g.named('F', 6, 4, [24, SEA - 5]);
NAMED.I = g.named('I', 10, 8, [86, Y0 + 12]);

// 마천루: 가운데로 갈수록 높게, 바닷가는 낮은 상가
g.pack(R, (x, y, w, h, r) => {
  const toC = Math.abs(x + w / 2 - 56) / 56, toSea = (SEA - (y + h)) / (SEA - Y0);
  const floors = y < Y0 ? 6 + Math.floor(r() * 6) : Math.round(10 + (1 - toC) * 14 * Math.min(1, toSea + 0.2) + r() * 6);
  const glass = floors >= 12 || r() < 0.4, pal = glass ? PALETTE.glass : PALETTE.stone;
  return { type: floors >= 7 ? 'tower' : 'apart', floors, color: pal[Math.floor(r() * pal.length)], style: glass ? 'glass' : 'stone' };
}, { minW: 4, minH: 4, maxW: 9, maxH: 8 });
g.streetTrees(R, { every: 6 });

export const GRID = g.text();
export const PLACED = g.placed;
export const EXITS = {};

/** 이름 있는 건물: 도시형 동네라 센터 · 마트 · 카지노도 빌딩 모양 (style-kit.mjs) */
export const BUILDINGS = {
  L: { type: 'tower', label: '루미 리그', floors: 16, keepTall: 1, color: '#efe6d0', accent: '#c99a2a', antenna: 1, interact: 'league', interior: 'league', spawn: 'wp_league' },
  C: { type: 'center', interact: 'center', spawn: 'wp_center' },
  S: { type: 'shop_w', interact: 'shop:windvale', spawn: 'wp_shop' },
  F: { type: 'cafe', interact: 'shop:cafe', label: '왕관 카페', spawn: 'wp_cafe' },
  I: { type: 'casino', label: '왕관 카지노', floors: 14, keepTall: 1, color: '#3a2448', accent: '#e8b830', interact: 'casino', spawn: 'wp_casino' },
};

export const OBJECTS = [
  { type: 'sign', x: 22, y: SEA - 2, interact: 'sign', text: '⛵ 정기선 선착장\n부두 끝까지 걸어가면 배를 타고 「도전의 섬」(으)로 가요.' },
  { type: 'sign', x: 89, y: SEA - 2, interact: 'sign', text: '⛵ 정기선 선착장\n부두 끝까지 걸어가면 배를 타고 「등대곶」(으)로 가요.' },
  { type: 'sign', x: 49, y: Y0 + 2, interact: 'sign', text: '왕관 시티\n바다 위 리그 섬. 루미 리그가 열리는 꿈의 도시.' },
];

/** 부두 끝 = 배 타는 곳 */
export const WARPS = [
  { x: 17, y: H - 3, w: 4, h: 1, to: 'battle', spawn: [18, SEA - 2], ferry: 1 },
  { x: 91, y: H - 3, w: 4, h: 1, to: 'cape', spawn: [92, SEA - 2], ferry: 1 },
];

export const SPAWNS = { wp_npc1: [53, Y0 + 16], wp_npc2: [58, SEA - 3], wp_plaza: [55, SEA + 4] };
export const PLAYER = 'from_battle';

/** 남쪽(본 도시 · 센터 · 마트 · 카페 · 카지노 · 부두) ↔ 북쪽 「왕관 시티-2」(루미 리그 전당)
 *  가운데 광장 길(x 50~61)로 이어짐. y0 ≤ 줄 < y1 */
export const PARTS = [
  { id: 'crown', y0: Y0, y1: H, links: [{ edge: 'top', x0: 50, x1: 61, to: 'crown_2' }] },
  { id: 'crown_2', y0: 0, y1: Y0 + 1, title: '왕관 시티-2', player: 'from_crown', plot: false, mapDy: -6, links: [{ edge: 'bottom', x0: 50, x1: 61, to: 'crown' }] },
];
