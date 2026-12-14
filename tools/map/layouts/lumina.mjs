// 빛누리 시티 (120 × 128칸, 코드로 그리는 글자 판) — 방사형 꽃의 도시
//   한가운데 「빛누리 타워」 광장 → 안쪽 고리 대로 → 여덟 갈래 방사 대로 → 바깥 고리 대로
//   차도 · 횡단보도 대신 돌을 깐 보행 대로, 가로수 · 분수 · 카페 테라스가 있는 유럽풍 도시
//   북쪽 「빛누리 시티-2」 는 방송국 · 백화점 · 성간단 빌딩이 있는 문화 지구 (가운데 대로로 이어짐)
//   이 파일을 고치고 `npm run gen:map` 을 실행하면 맵 파일이 다시 만들어져요
//
//   바닥  -  돌 포장 대로   =  인도   :  광장   .  풀밭(공원)   ~  분수 · 물   %  외벽   #  (그리는 중) 빌딩 블록
//   소품  t 가로수   l 가로등   p 화분   b_ 벤치(2칸)
//   1~5   다른 맵으로 나가는 출구 (EXITS)   대문자  이름 있는 건물 (BUILDINGS)   @  일반 빌딩 (PLACED)
import { CityGrid, rng, PALETTE } from '../citykit.mjs';

export const ID = 'lumina';
export const PROPS = { biome: 'city', battleBg: 'town', title: '빛누리 시티', urban: 'true' };
/** 이미 큰 맵으로 그렸으니 맵 생성기가 다시 넓히지 않음 · 고층 빌딩은 가까이 모여 있어도 됨 */
export const PREBUILT = true;
export const TALL_SCREEN = [16, 10];

const W = 120, H = 128, Y0 = 44;          // Y0: 남쪽 본 도시가 시작하는 줄
const CX = 60, CY = Y0 + 42, SY = 0.68;   // 방사형 중심 · 세로 눌림 (맵이 가로로 긴 화면에 맞게)
const R = rng(0x51ee7);
const g = new CityGrid(W, H, '#');

// ── 북쪽 문화 지구 (0 ~ Y0) ──
g.rect(57, 0, 62, Y0, '-');                 // 남북 중앙 대로 (타워 광장까지 곧게)
g.rect(0, 17, W - 1, 21, '-');              // 동서 대로 (서 · 동 출구)
for (const x of [20, 39, 80, 99]) g.rect(x, 4, x + 1, Y0 - 2, '-');   // 골목 대로
g.rect(4, 32, W - 5, 33, '-');
// 북서 작은 공원
g.rect(4, 4, 16, 14, '.');
for (let y = 5; y < 14; y += 3) for (let x = 5; x < 16; x += 3) g.set(x, y, 't');
g.rect(8, 8, 11, 10, ':'); g.set(9, 9, '~'); g.set(10, 9, '~');

// ── 남쪽 방사형 본 도시 ──
g.ring(CX, CY, 0, 13, ':', null, SY);       // 타워 광장
g.ring(CX, CY, 13, 17, '-', null, SY);      // 안쪽 고리 대로
g.ring(CX, CY, 43, 47, '-', ['#'], SY);     // 바깥 고리 대로
for (let k = 0; k < 8; k++) {               // 여덟 갈래 방사 대로
  const a = (k * Math.PI) / 4, ex = CX + Math.cos(a) * 140, ey = CY + Math.sin(a) * 140 * SY;
  g.line(CX + Math.cos(a) * 15, CY + Math.sin(a) * 15 * SY, ex, ey, 4.2, '-', ['#', '.']);
}
g.rect(57, Y0, 62, CY - 10, '-', ['#', '=']);   // 북쪽 대로는 문화 지구와 같은 폭으로 이어짐
// 공원 두 곳 (남서 · 남동 바깥 블록)
for (const [px, py] of [[CX - 40, CY + 25], [CX + 40, CY + 25]]) {
  g.ring(px, py, 0, 8, '.', ['#'], 0.8);
  for (let i = 0; i < 16; i++) { const a = R() * Math.PI * 2, d = 2 + R() * 5; g.set(Math.round(px + Math.cos(a) * d), Math.round(py + Math.sin(a) * d * 0.8), 't'); }
  g.rect(px - 1, py - 1, px, py, '~');
}
g.sidewalks(2);

// 타워 광장: 가운데 빛누리 타워 · 분수 네 개 · 화분 고리 · 벤치
g.rect(CX - 4, CY - 4, CX + 3, CY + 3, 'Q');
for (const [dx, dy] of [[-8, -5], [7, -5], [-8, 5], [7, 5]]) g.rect(CX + dx, CY + dy, CX + dx + 1, CY + dy, '~');
for (let k = 0; k < 16; k++) {
  const a = (k * Math.PI) / 8 + Math.PI / 16, x = Math.round(CX + Math.cos(a) * 11.2), y = Math.round(CY + Math.sin(a) * 11.2 * SY);
  if (g.get(x, y) === ':') g.set(x, y, k % 2 ? 't' : 'p');
}
for (const [x, y] of [[CX - 6, CY + 7], [CX + 5, CY + 7], [CX - 6, CY - 8], [CX + 5, CY - 8]]) if (g.all(x, y, x + 1, y, [':'])) { g.set(x, y, 'b'); g.set(x + 1, y, '_'); }

g.border('%', 2);   // 외벽 먼저 (빌딩이 벽 위에 서지 않게)

// 이름 있는 건물 (자리 찾기: 목표 지점 가까이, 문 앞이 인도 · 대로)
const NAMED = {};
NAMED.C = g.named('C', 7, 5, [CX - 22, CY + 14]);
NAMED.S = g.named('S', 8, 5, [CX + 22, CY + 14]);
NAMED.I = g.named('I', 9, 6, [CX + 30, CY - 12]);
NAMED.G = g.named('G', 11, 6, [CX - 30, CY - 12]);
NAMED.F = g.named('F', 6, 4, [CX + 10, 26]);
NAMED.B = g.named('B', 12, 8, [30, 16]);
NAMED.D = g.named('D', 14, 8, [CX + 22, 16]);
NAMED.H = g.named('H', 12, 8, [CX + 26, 42]);

// 남은 블록은 빌딩으로 빼곡하게: 타워에 가까울수록 높은 유리 빌딩, 바깥은 돌 · 벽돌 아파트
g.pack(R, (x, y, w, h, r) => {
  const d = Math.hypot(x + w / 2 - CX, (y + h / 2 - CY) / SY), north = y < Y0;
  const inner = !north && d < 34;
  const floors = north ? 4 + Math.floor(r() * 6) : inner ? 8 + Math.floor(r() * 9) : 4 + Math.floor(r() * 4);
  const kind = inner || (north && floors >= 8) ? 'glass' : r() < 0.3 ? 'brick' : 'stone';
  const pal = PALETTE[kind];
  return { type: floors >= 7 ? 'tower' : 'apart', floors, color: pal[Math.floor(r() * pal.length)], style: kind };
}, { minW: 4, minH: 3, maxW: 9, maxH: 6 });
g.streetTrees(R, { every: 5 });

// 출구
g.exit(1, 'N', 57, 62);
g.exit(2, 'W', 17, 21); g.exit(4, 'E', 17, 21);
g.exit(3, 'W', CY - 2, CY + 1); g.exit(5, 'E', CY - 2, CY + 1);

export const GRID = g.text();
export const PLACED = g.placed;

/** 출구: 숫자 → 이어지는 맵 */
export const EXITS = { 1: 'route20', 2: 'route11c', 3: 'route14c', 4: 'route9c', 5: 'amity' };

/** 이름 있는 건물. 도시형 동네라 센터 · 마트 · 카지노 · 체육관도 빌딩 모양 (style-kit.mjs)
 *  floors: 층수 · color: 벽 색 · label: 이름판 · enter: 'later' = 실내는 나중에 */
export const BUILDINGS = {
  C: { type: 'center', interact: 'center', spawn: 'wp_center' },
  S: { type: 'shop_w', interact: 'shop:windvale', spawn: 'wp_shop' },
  I: { type: 'casino', interact: 'casino', spawn: 'wp_casino' },
  F: { type: 'cafe', interact: 'shop:cafe', label: '별빛 카페', spawn: 'wp_cafe' },
  G: { type: 'gym', interact: 'gym', interior: 'gym_lumina', spawn: 'wp_gym' },
  D: { type: 'dept', interact: 'dept', label: '빛누리 백화점', floors: 6, color: '#e6d3ae', enter: 'later' },
  B: { type: 'tower', interact: 'tower', label: '빛누리 방송국', floors: 12, keepTall: 1, color: '#c9d0dc', antenna: 1, enter: 'later' },
  H: { type: 'tower', interact: 'tower', label: '성간단 빌딩', floors: 20, keepTall: 1, color: '#3d3852', enter: 'later' },
  Q: { type: 'tower', interact: 'tower', label: '빛누리 타워', floors: 30, keepTall: 1, color: '#9fb0c2', landmark: 'spire' },
};

/** 따로 정한 지점 (NPC 가 서 있는 곳 등) [칸x, 칸y] */
export const SPAWNS = { wp_npc1: [CX - 7, CY + 9], wp_npc2: [CX + 7, CY + 9], wp_plaza: [CX, CY + 7] };
/** 처음 들어왔을 때 서는 곳 = 북쪽 출구 바로 안 */
export const PLAYER = 'from_route20';

/** 남쪽(본 도시 · 타워 광장 · 센터 · 마트 · 카지노 · 도장) ↔ 북쪽 「빛누리 시티-2」(방송국 · 백화점 · 카페 · 성간단)
 *  가운데 대로(x 55~64)로 이어짐. y0 ≤ 줄 < y1 */
export const PARTS = [
  { id: 'lumina', y0: Y0, y1: H, player: 'wp_center', links: [{ edge: 'top', x0: 55, x1: 64, to: 'lumina_2' }] },
  { id: 'lumina_2', y0: 0, y1: Y0 + 1, title: '빛누리 시티-2', player: 'from_route20', plot: false, mapDy: -7, links: [{ edge: 'bottom', x0: 55, x1: 64, to: 'lumina' }] },
];
