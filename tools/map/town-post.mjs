// 마을 맵 후처리 (맵 생성기가 다 그린 MapBuilder 에 덧붙임)
//   expandTown: 건물 · 절벽 · 다리를 자르지 않는 "빈 줄(열 · 행)"을 골고루 골라 한 줄씩 복제해 맵을 넓힘
//               → 길은 길게 · 광장과 마당은 넓게, 건물 모양은 그대로. 새로 생긴 땅에는 나무 · 덤불 · 꽃을 심음
//   sealTown:   맵 가장자리 숲을 빽빽하게 채우고, 테두리 칸은 전부 투명 벽(충돌)으로 막아 출구(워프) 말고는 못 나가게 함
import { ROW, CLIFF, DECOR } from '../art/tiles.mjs';
import { G, D, S, Wt, T, gid } from './lib.mjs';
import { districtOf } from './style-kit.mjs';

const P = (o, k) => o.properties?.find((p) => p.name === k)?.value;
const setP = (o, k, v) => { const p = o.properties?.find((q) => q.name === k); if (p) p.value = v; };
/** 잘리면 치우고 새로 심어도 되는 자연 장식 (덤불 · 바위 · 그루터기 등) */
const SOFT = /^(bush|bush_berry|rock|rock_big|stump|log|tuft|flower)/;
const soft = (o) => SOFT.test(o.type ?? '') && !P(o, 'interact');
/** 오브젝트가 차지하는 칸 [x0, y0, x1, y1] (cellX/cellY 가 없으면 null) */
function foot(o) {
  const cx = P(o, 'cellX'), cy = P(o, 'cellY');
  if (cx == null || cy == null) return null;
  const w = P(o, 'cellW') ?? 1, h = P(o, 'cellH') ?? 1;
  return [cx, cy - h + 1, cx + w - 1, cy];
}
// 같은 모양으로 이어지는 절벽 조각(무늬만 다른 FACE2 · BASE2 는 같은 조각으로 봄)
const CLIFF_SAME = new Map([[gid(ROW.CLIFF, CLIFF.FACE2), gid(ROW.CLIFF, CLIFF.FACE)], [gid(ROW.CLIFF, CLIFF.BASE2), gid(ROW.CLIFF, CLIFF.BASE)]]);
const cliffKind = (g) => CLIFF_SAME.get(g) ?? g;

/** 맵 속성 surface (도시 포장 그림 'abc|def') 를 행 배열로 */
function surfRows(m) {
  if (m._surf) return { rows: m._surf, put: () => {} };
  const sp = m.props.find((p) => p.name === 'surface');
  if (!sp) return null;
  const rows = String(sp.value).split('|').map((r) => [...r]);
  return { rows, put: () => { sp.value = rows.map((r) => r.join('')).join('|'); } };
}

/** 줄을 가로지르는 자연 장식은 치움 (막힌 칸도 풀어 줌) */
function clearSoft(m, hit) {
  m.objects = m.objects.filter((o) => {
    const f = foot(o);
    if (!f || !soft(o) || !hit(f)) return true;
    for (let y = f[1]; y <= f[3]; y++) for (let x = f[0]; x <= f[2]; x++) if (m.inb(x, y)) m.blocked[y][x] = false;
    return false;
  });
}
/** 열 x 를 복제해 x+1 에 끼워 넣음 (x 보다 오른쪽은 한 칸씩 밀림) */
function dupCol(m, x) {
  clearSoft(m, (f) => f[0] <= x && x < f[2]);
  const { W, H } = m;
  const objMask = new Set();
  for (const o of m.objects) { const f = foot(o); if (f && f[0] <= x && x <= f[2]) for (let y = f[1]; y <= f[3]; y++) objMask.add(y); }
  for (let y = 0; y < H; y++) {
    m.terrain[y].splice(x + 1, 0, m.terrain[y][x]);
    m.reserved[y].splice(x + 1, 0, m.reserved[y][x]);
    m.blocked[y].splice(x + 1, 0, m.blocked[y][x] && !objMask.has(y));
  }
  const grow = (arr, copy) => { const out = new Array((W + 1) * H); for (let y = 0; y < H; y++) for (let nx = 0; nx <= W; nx++) out[y * (W + 1) + nx] = nx === x + 1 ? (copy ? arr[y * W + x] : 0) : arr[y * W + (nx > x ? nx - 1 : nx)]; return out; };
  m.decor = grow(m.decor, false); m.bridge = grow(m.bridge, true); m.cliff = grow(m.cliff, true);
  const sf = surfRows(m); if (sf) { for (const r of sf.rows) r.splice(x + 1, 0, r[x] ?? 'g'); sf.put(); }
  for (const o of m.objects) {
    const cx = P(o, 'cellX');
    if (cx != null ? cx > x : Math.floor(o.x / T) > x) { o.x += T; if (cx != null) setP(o, 'cellX', cx + 1); }
    const dx = P(o, 'doorCellX'); if (dx != null && dx > x) setP(o, 'doorCellX', dx + 1);
  }
  for (const s of m.spawns) if (Math.floor(s.x / T) > x) s.x += T;
  for (const r of [...m.warps, ...m.plots]) { const a = r.x / T, b = (r.x + r.width) / T; if (a > x) r.x += T; else if (b - 1 > x) r.width += T; }
  for (const z of [...(m._elevs ?? []), ...(m._ramps ?? [])]) { if (z.x0 > x) z.x0++; if (z.x1 > x) z.x1++; }
  for (const z of m._cycleZones ?? []) { if (z.x > x) z.x++; else if (z.x + z.w - 1 > x) z.w++; }
  m.W = W + 1;
}
/** 행 y 를 복제해 y+1 에 끼워 넣음 (y 보다 아래는 한 칸씩 밀림) */
function dupRow(m, y) {
  clearSoft(m, (f) => f[1] <= y && y < f[3]);
  const { W, H } = m;
  const objMask = new Set();
  for (const o of m.objects) { const f = foot(o); if (f && f[1] <= y && y <= f[3]) for (let x = f[0]; x <= f[2]; x++) objMask.add(x); }
  m.terrain.splice(y + 1, 0, [...m.terrain[y]]);
  m.reserved.splice(y + 1, 0, [...m.reserved[y]]);
  m.blocked.splice(y + 1, 0, m.blocked[y].map((b, x) => b && !objMask.has(x)));
  const grow = (arr, copy) => [...arr.slice(0, (y + 1) * W), ...(copy ? arr.slice(y * W, (y + 1) * W) : new Array(W).fill(0)), ...arr.slice((y + 1) * W)];
  m.decor = grow(m.decor, false); m.bridge = grow(m.bridge, true); m.cliff = grow(m.cliff, true);
  const sf = surfRows(m); if (sf) { sf.rows.splice(y + 1, 0, [...(sf.rows[y] ?? [])]); sf.put(); }
  for (const o of m.objects) {
    const cy = P(o, 'cellY');
    if (cy != null ? cy > y : Math.floor((o.y - 1) / T) > y) { o.y += T; if (cy != null) setP(o, 'cellY', cy + 1); }
  }
  for (const s of m.spawns) if (Math.floor(s.y / T) > y) s.y += T;
  for (const r of [...m.warps, ...m.plots]) { const a = r.y / T, b = (r.y + r.height) / T; if (a > y) r.y += T; else if (b - 1 > y) r.height += T; }
  for (const z of [...(m._elevs ?? []), ...(m._ramps ?? [])]) { if (z.y0 > y) z.y0++; if (z.y1 > y) z.y1++; }
  for (const z of m._cycleZones ?? []) { if (z.y > y) z.y++; else if (z.y + z.h - 1 > y) z.h++; }
  m.H = H + 1;
}

/** 열 x 를 복제해도 되나 + 비용 (길 · 물 · 다리를 많이 지나는 열일수록 비쌈 — 길이 지나치게 넓어지지 않게) */
function colCost(m, x) {
  const { W, H } = m;
  if (x < 3 || x > W - 5) return Infinity;
  for (const o of m.objects) { const f = foot(o); if (f && f[0] <= x && x < f[2] && !soft(o)) return Infinity; }
  for (const w of m.warps) { const a = w.x / T, b = (w.x + w.width) / T - 1; if (a <= x && x < b) return Infinity; }
  let c = 0;
  for (let y = 0; y < H; y++) {
    const i = y * W + x;
    if (cliffKind(m.cliff[i]) !== cliffKind(m.cliff[i + 1])) return Infinity;
    if (m.bridge[i] !== m.bridge[i + 1]) return Infinity;
    const t = m.terrain[y][x];
    if (t === D || t === S) c += m.terrain[y][x + 1] === t ? 10 : 14;   // 세로 길 · 길 가장자리
    else if (t === Wt) c += 1;
    if (m.cliff[i]) c += 0.5;
  }
  return c >= 10 * H * 0.35 ? c + 1000 : c;   // 길을 따라 길게 지나는 줄(큰길)은 정말 다른 데가 없을 때만
}
function rowCost(m, y) {
  const { W, H } = m;
  if (y < 3 || y > H - 5) return Infinity;
  for (const o of m.objects) { const f = foot(o); if (f && f[1] <= y && y < f[3] && !soft(o)) return Infinity; }
  for (const w of m.warps) { const a = w.y / T, b = (w.y + w.height) / T - 1; if (a <= y && y < b) return Infinity; }
  let c = 0;
  for (let x = 0; x < W; x++) {
    const i = y * W + x, j = (y + 1) * W + x;
    if (cliffKind(m.cliff[i]) !== cliffKind(m.cliff[j])) return Infinity;
    if (m.bridge[i] !== m.bridge[j]) return Infinity;
    const t = m.terrain[y][x];
    if (t === D || t === S) c += m.terrain[y + 1][x] === t ? 10 : 14;
    else if (t === Wt) c += 1;
  }
  return c >= 10 * W * 0.35 ? c + 1000 : c;
}

/** 고른 자리에 골고루 끼워 넣기: 목표 지점 근처(±창)에서 가장 싼 줄. 이미 고른 줄 바로 옆은 피함 */
function pickSeams(n, len, costOf, span) {
  const picks = [];
  for (let k = 0; k < n; k++) {
    const target = Math.round(((k + 0.5) * len) / n);
    let best = -1, bc = Infinity;
    // 창 안에 자를 줄이 없거나 큰길뿐이면(건물이 빽빽한 곳) 맵 전체에서 찾음
    const any = [...Array(2 * span + 1)].some((_, i) => costOf(target - span + i) < 1000);   // 큰길 말고 자를 줄이 있나
    const sp = any ? span : len;
    for (let d = -sp; d <= sp; d++) {
      const x = target + d, c0 = costOf(x);
      if (!Number.isFinite(c0)) continue;
      const near = picks.filter((p) => Math.abs(p - x) <= 1).length;
      const c = c0 + near * 30 + Math.abs(d) * 0.5;
      if (c < bc) { bc = c; best = x; }
    }
    if (best >= 0) picks.push(best);
  }
  return picks;
}

/**
 * 마을을 넓힘: 가로 fx배 · 세로 fy배 (대략). 자연물 채우기에 쓸 나무 종류(trees)를 주면 새 땅에 심음
 * 돌려주는 값: 새로 생긴 칸 표시 (Uint8Array, W*H)
 */
export function expandTown(m, { fx = Math.SQRT2, fy = Math.SQRT2, trees = ['oak', 'pine'], urban = false, nature = true } = {}) {
  const W0 = m.W, H0 = m.H;
  const addX = Math.round(W0 * (fx - 1)), addY = Math.round(H0 * (fy - 1));
  const span = Math.max(3, Math.ceil(W0 / Math.max(1, addX)) + 2), spanY = Math.max(3, Math.ceil(H0 / Math.max(1, addY)) + 2);
  // 원래 좌표 기준으로 고른 뒤, 오른쪽(아래)부터 끼워 넣어 앞쪽 좌표가 흔들리지 않게
  const cols = pickSeams(addX, W0, (x) => colCost(m, x), span).sort((a, b) => b - a);
  const isNewCol = new Array(W0).fill(0);
  for (const x of cols) { dupCol(m, x); isNewCol.splice(x + 1, 0, 1); }
  const rows = pickSeams(addY, H0, (y) => rowCost(m, y), spanY).sort((a, b) => b - a);
  const isNewRow = new Array(H0).fill(0);
  for (const y of rows) { dupRow(m, y); isNewRow.splice(y + 1, 0, 1); }
  const fresh = new Uint8Array(m.W * m.H);
  for (let y = 0; y < m.H; y++) for (let x = 0; x < m.W; x++) if (isNewCol[x] || isNewRow[y]) fresh[y * m.W + x] = 1;
  if (!urban && nature) fillNature(m, fresh, trees);
  return fresh;
}

/** 새로 생긴 빈 땅을 꾸밈: 나무 숲 무리 · 덤불 · 꽃 · 풀포기 (길 · 예약 칸 · 출구 근처는 비움) */
export function fillNature(m, fresh, trees) {
  const deny = districtOf(m.name).deny;
  trees = trees.filter((t) => !deny.includes(t));
  const { W, H } = m, R = m.R;
  const nearWarp = (x, y) => m.warps.some((w) => x >= w.x / T - 4 && x <= (w.x + w.width) / T + 3 && y >= w.y / T - 4 && y <= (w.y + w.height) / T + 3);
  const nearSpawn = (x, y) => m.spawns.some((s) => Math.abs(Math.floor(s.x / T) - x) <= 1 && Math.abs(Math.floor(s.y / T) - y) <= 1);
  const open = (x, y) => m.inb(x, y) && m.terrain[y][x] === G && !m.blocked[y][x] && !m.reserved[y][x] && !m.cliff[y * W + x] && !m.bridge[y * W + x]
    && !(y + 1 < H && m.cliff[(y + 1) * W + x]) && !(y > 0 && m.cliff[(y - 1) * W + x]);
  const roomy = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!open(x + dx, y + dy)) return false; return true; };
  let k = 0;
  for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) {
    const i = y * W + x;
    if (!fresh[i] || !open(x, y) || nearWarp(x, y) || nearSpawn(x, y)) continue;
    const r = R();
    if (r < 0.12 && roomy(x, y) && (x + y) % 2 === 0) m.place(trees[Math.floor(R() * trees.length)], x, y, { props: { frameOffset: (k++) % 4 } });
    else if (r < 0.16 && roomy(x, y) && open(x + 1, y)) { const b = R() < 0.75 ? 'bush' : 'bush_berry'; if (!deny.includes(b)) m.place(b, x, y, { w: 2 }); }
    else if (r < 0.30 && !deny.includes('tuft')) m.place('tuft', x, y, { block: false, props: { frameOffset: (k++) % 4 } });
  }
  m.flowers(Math.round((W * H) / 160), (x, y) => !!fresh[y * W + x] && !m.blocked[y][x]);
  m.sprinkle(Math.round((W * H) / 40));
}

/**
 * 테두리 봉인: 가장자리 depth 칸은 출구(워프) 통로만 빼고 전부 막고(투명 벽), 바깥 두 줄은 나무로 빽빽하게.
 * 물(바다) 칸은 그대로 두고, 이미 막힌 건물 · 울타리 · 절벽도 그대로.
 */
export function sealTown(m, { depth = 2, trees = ['pine', 'oak'], urban = false } = {}) {
  const { W, H } = m;
  trees = trees.filter((t) => !districtOf(m.name).deny.includes(t));
  if (!trees.length) trees = ['pine'];
  // 출구 통로: 워프 사각형을 맵 안쪽으로 (depth + 2)칸 늘린 곳 + 양옆 한 칸
  const gap = new Uint8Array(W * H), inWarp = new Uint8Array(W * H);
  for (const w of m.warps) {
    const x0 = Math.floor(w.x / T), y0 = Math.floor(w.y / T), x1 = Math.ceil((w.x + w.width) / T) - 1, y1 = Math.ceil((w.y + w.height) / T) - 1;
    for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) inWarp[y * W + x] = 1;
    const atW = x0 <= 0, atE = x1 >= W - 1, atN = y0 <= 0, atS = y1 >= H - 1;
    if (!(atW || atE || atN || atS)) continue;
    const reach = depth + 3;
    const ax0 = atW ? 0 : atE ? W - reach : x0 - 1, ax1 = atW ? reach - 1 : atE ? W - 1 : x1 + 1;
    const ay0 = atN ? 0 : atS ? H - reach : y0 - 1, ay1 = atN ? reach - 1 : atS ? H - 1 : y1 + 1;
    for (let y = Math.max(0, ay0); y <= Math.min(H - 1, ay1); y++) for (let x = Math.max(0, ax0); x <= Math.min(W - 1, ax1); x++) gap[y * W + x] = 1;
  }
  const edge = (x, y) => Math.min(x, y, W - 1 - x, H - 1 - y);
  const occupied = new Set();
  for (const o of m.objects) { const f = foot(o); if (f) for (let y = f[1]; y <= f[3]; y++) for (let x = f[0]; x <= f[2]; x++) occupied.add(y * W + x); }
  let k = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const e = edge(x, y), i = y * W + x;
    // 맵 맨 끝 줄은 출구 칸만 열어 둠 (출구 양옆 여유 칸으로 맵 밖에 서지 못하게)
    if (e >= depth || (gap[i] && (e > 0 || inWarp[i]))) continue;
    if (m.terrain[y][x] === Wt && !m.bridge[i]) continue;   // 바다 · 호수는 물 자체가 막음 (파도타기로도 맵 끝은 못 넘음)
    // 투명 벽: 그림 없이 충돌만
    m.blocked[y][x] = true;
    m.reserved[y][x] = true;
    if (urban || occupied.has(i) || m.cliff[i] || m.bridge[i]) continue;
    // 빽빽한 숲: 체크무늬로 나무를 세워 잎이 겹치게 (나무는 그 칸만 차지)
    if ((x + y) % 2 === 0 || e === 0) {
      if (m.terrain[y][x] === D || m.terrain[y][x] === S) m.terrain[y][x] = G;
      m.place(trees[(x * 7 + y * 3) % trees.length], x, y, { force: true, props: { frameOffset: (k++) % 4 } });
      occupied.add(i);
    }
  }
  // 바로 안쪽 한 줄도 나무를 듬성듬성 더해 숲이 두꺼워 보이게 (막지는 않음 — 통로를 좁히지 않게 칸이 비어 있을 때만)
  if (!urban) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (edge(x, y) !== depth || gap[i] || occupied.has(i)) continue;
    if (m.terrain[y][x] !== G || m.blocked[y][x] || m.reserved[y][x] || m.cliff[i] || (y + 1 < H && m.cliff[(y + 1) * W + x])) continue;
    if ((x * 5 + y * 3) % 3 !== 0) continue;
    m.place(trees[(x + y) % trees.length], x, y, { props: { frameOffset: (k++) % 4 } });
  }
}

// ── 마을 채우기: 넓어진 빈 땅에 이웃집(마당 · 우편함 · 화단) · 동네 컨셉 소품 · 가로등 · 주민 ──
/** 동네(바이옴)마다 어울리는 소품 묶음 — style-kit 의 deny 로 한 번 더 거름 */
const KIT = {
  meadow: { yard: ['barrel', 'crate', 'planter', 'hay'], market: ['stall', 'stall_b', 'crate', 'barrel', 'sacks'], lot: ['log', 'stump', 'hay'] },
  forest: { yard: ['barrel', 'log', 'planter', 'crate'], market: ['stall', 'stall_b', 'crate', 'log'], lot: ['log', 'stump', 'campfire'] },
  beach: { yard: ['crate', 'barrel', 'sacks', 'planter'], market: ['stall', 'stall_b', 'crate', 'barrel', 'sacks'], lot: ['crate', 'barrel', 'sacks'] },
  snow: { yard: ['barrel', 'crate', 'planter'], market: ['stall', 'stall_b', 'crate', 'barrel'], lot: ['campfire', 'crate', 'barrel'] },
  desert: { yard: ['sacks', 'crate', 'barrel', 'planter'], market: ['stall', 'stall_b', 'sacks', 'crate', 'barrel'], lot: ['sacks', 'well', 'crate'] },
  rocky: { yard: ['barrel', 'crate', 'planter'], market: ['stall', 'stall_b', 'crate', 'barrel'], lot: ['rock', 'rock_big', 'crate'] },
  volcano: { yard: ['barrel', 'crate', 'anvil'], market: ['stall', 'stall_b', 'crate', 'barrel', 'anvil'], lot: ['rock', 'campfire', 'anvil'] },
  swamp: { yard: ['barrel', 'crate', 'planter'], market: ['stall', 'stall_b', 'crate', 'barrel'], lot: ['log', 'stump', 'reeds'] },
};
/** 마을 특색 장면 묶음: items = [dx, dy, 물건 종류] (dy 는 맨 윗줄 0부터), size = [가로, 세로], npc = 주민이 서는 칸
 *  'flowers' 는 물건이 아니라 꽃 바닥 장식 3×2 */
const SCENES = {
  campfireCircle: { size: [5, 3], items: [[0, 1, 'log'], [1, 1, 'campfire'], [3, 1, 'log'], [4, 0, 'lantern'], [1, 2, 'firewood']], npc: [3, 2] },
  snowmen: { size: [5, 2], items: [[0, 1, 'snowman'], [2, 0, 'snowman'], [3, 1, 'sled'], [4, 0, 'lantern']] },
  woodpile: { size: [4, 1], items: [[0, 0, 'firewood'], [1, 0, 'firewood'], [2, 0, 'crate'], [3, 0, 'barrel']] },
  lanternPair: { size: [4, 1], items: [[0, 0, 'lantern'], [1, 0, 'bench'], [3, 0, 'lantern']] },
  lanternRow: { size: [7, 2], items: [[0, 0, 'lantern'], [3, 0, 'lantern'], [6, 0, 'lantern'], [2, 1, 'flowers']] },
  stargaze: { size: [5, 2], items: [[0, 0, 'telescope'], [1, 0, 'bench'], [4, 0, 'lantern'], [1, 1, 'flowers']], npc: [0, 1] },
  crystals: { size: [3, 2], items: [[0, 0, 'crystal'], [1, 1, 'rock'], [2, 0, 'crystal']] },
  crystalsRed: { size: [3, 2], items: [[0, 0, 'crystal_red'], [1, 1, 'rock'], [2, 0, 'crystal_red']] },
  picnic: { size: [4, 2], items: [[0, 0, 'stool'], [1, 0, 'table_small'], [2, 0, 'stool'], [3, 0, 'parasol'], [0, 1, 'flowers']], npc: [1, 1] },
  flowerbed: { size: [4, 2], items: [[0, 0, 'planter'], [1, 0, 'planter'], [2, 0, 'planter'], [0, 1, 'flowers'], [3, 0, 'flowers']] },
  beehives: { size: [4, 2], items: [[0, 0, 'beehive'], [2, 0, 'beehive'], [0, 1, 'flowers'], [3, 1, 'flowers']] },
  scarecrowPatch: { size: [4, 2], items: [[1, 0, 'scarecrow'], [0, 1, 'pumpkin'], [2, 1, 'pumpkin'], [3, 0, 'hay']] },
  leafRake: { size: [4, 2], items: [[0, 0, 'leafpile'], [2, 1, 'leafpile'], [3, 0, 'pumpkin']], npc: [1, 1] },
  mushroomRing: { size: [4, 2], items: [[0, 0, 'mushroom'], [2, 0, 'mushroom'], [1, 1, 'mushroom'], [3, 1, 'stump']] },
  forgeYard: { size: [4, 2], items: [[0, 0, 'anvil'], [1, 0, 'barrel'], [2, 0, 'firewood'], [3, 1, 'pottery']], npc: [1, 1] },
  potteryMarket: { size: [4, 2], items: [[0, 0, 'pottery'], [2, 0, 'pottery'], [1, 1, 'sacks'], [3, 1, 'pottery']], npc: [3, 0] },
  shade: { size: [4, 2], items: [[0, 0, 'parasol'], [3, 1, 'parasol'], [1, 1, 'sacks']] },
  dockPile: { size: [4, 2], items: [[0, 0, 'crate'], [1, 0, 'barrel'], [0, 1, 'sacks'], [2, 1, 'crate'], [3, 0, 'netrack']], npc: [2, 0] },
  netracks: { size: [4, 1], items: [[0, 0, 'netrack'], [2, 0, 'netrack'], [3, 0, 'barrel']] },
  beachSet: { size: [5, 2], items: [[0, 0, 'parasol'], [3, 1, 'parasol'], [2, 0, 'crate']] },
};
/** 마을 → 앞마당 소품 · 장면 (없으면 바이옴) */
const THEMES = {
  frost: { yard: ['firewood', 'snowman', 'sled', 'firewood'], scenes: ['campfireCircle', 'snowmen', 'woodpile', 'lanternPair'] },
  summit: { yard: ['firewood', 'lantern', 'barrel'], scenes: ['stargaze', 'campfireCircle', 'crystals', 'woodpile'] },
  moon: { yard: ['lantern', 'planter', 'pumpkin'], scenes: ['lanternRow', 'stargaze', 'flowerbed', 'picnic'] },
  maple: { yard: ['leafpile', 'firewood', 'pumpkin'], scenes: ['leafRake', 'scarecrowPatch', 'campfireCircle', 'woodpile'] },
  pinecone: { yard: ['firewood', 'mushroom', 'barrel'], scenes: ['mushroomRing', 'campfireCircle', 'woodpile', 'beehives'] },
  bloom: { yard: ['planter', 'beehive', 'barrel'], scenes: ['flowerbed', 'beehives', 'picnic', 'scarecrowPatch'] },
  windvale: { yard: ['planter', 'hay', 'barrel'], scenes: ['picnic', 'scarecrowPatch', 'flowerbed', 'beehives'] },
  mist: { yard: ['lantern', 'mushroom', 'barrel'], scenes: ['lanternRow', 'mushroomRing', 'campfireCircle'] },
  ember: { yard: ['pottery', 'barrel', 'anvil'], scenes: ['forgeYard', 'potteryMarket', 'campfireCircle', 'crystalsRed'] },
  sand: { yard: ['pottery', 'sacks', 'parasol'], scenes: ['potteryMarket', 'shade', 'lanternPair'] },
  canyon: { yard: ['pottery', 'crate', 'firewood'], scenes: ['campfireCircle', 'potteryMarket', 'crystals', 'woodpile'] },
  harbor: { yard: ['crate', 'barrel', 'netrack'], scenes: ['dockPile', 'netracks', 'beachSet', 'lanternPair'] },
  shell: { yard: ['netrack', 'parasol', 'crate'], scenes: ['beachSet', 'netracks', 'dockPile', 'lanternPair'] },
  cape: { yard: ['netrack', 'barrel', 'lantern'], scenes: ['netracks', 'dockPile', 'lanternPair', 'beachSet'] },
  meadow: { yard: ['planter', 'barrel', 'hay'], scenes: ['picnic', 'flowerbed', 'scarecrowPatch'] },
};
/** 지붕 색 돌리기 (3D 화면에서 hue-rotate) — 같은 집 그림도 집집마다 다른 색 지붕 */
const HUES = [0, 35, 110, 160, 200, 250, 300, 330];

/**
 * 넓어진 마을 채우기. 돌려주는 값: 놓은 집 수
 * fresh: expandTown 이 돌려준 "새로 생긴 칸" 표시
 */
export function furnishTown(m, fresh, { biome = 'meadow', maxHouses = 10 } = {}) {
  const { W, H } = m, R = m.R;
  const deny = districtOf(m.name).deny;
  const kit = KIT[biome] ?? KIT.meadow;
  const ok = (t) => !deny.includes(t);
  const yardKit = (THEMES[m.name]?.yard ?? kit.yard).filter(ok), marketKit = kit.market.filter(ok), lotKit = kit.lot.filter(ok);
  // 치워도 되는 자연물(나무 · 덤불 · 풀포기 · 바위 …): 집터가 되면 치움. 그 밖의 물건은 건드리지 않음
  const NATURE = /^(oak|oak_apple|oak_autumn|pine|pine_snow|palm|dead_tree|cactus|bush|bush_berry|tuft|tallgrass|rock|rock_big|stump|log|reeds|flower)/;
  const BIG = new Set(['center', 'shop_w', 'gym', 'hall', 'casino', 'house', 'house_a', 'house_b', 'house_c', 'store', 'cafe', 'smithy', 'windmill', 'cave_mouth', 'lab']);
  const occ = new Set(), softAt = new Map();
  const markObj = (o) => {
    const f = foot(o); if (!f) return;
    if (NATURE.test(o.type) && !P(o, 'interact')) { for (let y = f[1]; y <= f[3]; y++) for (let x = f[0]; x <= f[2]; x++) softAt.set(y * W + x, o); return; }
    const big = BIG.has(o.type);
    for (let y = f[1] - (big ? 2 : 0); y <= f[3] + (big ? 2 : 0); y++) for (let x = f[0] - (big ? 1 : 0); x <= f[2] + (big ? 1 : 0); x++) occ.add(y * W + x);
  };
  for (const o of m.objects) markObj(o);
  const mine = new Set();   // 이번에 집 · 장터로 쓴 칸
  const clearSoft = (x0, y0, x1, y1) => {
    const gone = new Set();
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const o = softAt.get(y * W + x); if (o) gone.add(o); }
    if (!gone.size) return;
    m.objects = m.objects.filter((o) => !gone.has(o));
    for (const o of gone) { const f = foot(o); for (let y = f[1]; y <= f[3]; y++) for (let x = f[0]; x <= f[2]; x++) { softAt.delete(y * W + x); if (m.inb(x, y)) m.blocked[y][x] = false; } }
  };
  const nearWarp = (x, y, r = 4) => m.warps.some((w) => x >= w.x / T - r && x <= (w.x + w.width) / T + r - 1 && y >= w.y / T - r && y <= (w.y + w.height) / T + r - 1);
  const nearSpawn = (x, y, r = 1) => m.spawns.some((s) => Math.abs(Math.floor(s.x / T) - x) <= r && Math.abs(Math.floor(s.y / T) - y) <= r);
  const edgeD = (x, y) => Math.min(x, y, W - 1 - x, H - 1 - y);
  const open = (x, y) => m.inb(x, y) && edgeD(x, y) >= 3 && m.terrain[y][x] === G && (!m.blocked[y][x] || softAt.has(y * W + x)) && !mine.has(y * W + x) && !occ.has(y * W + x)
    && !m.cliff[y * W + x] && !m.bridge[y * W + x] && !(y + 1 < H && m.cliff[(y + 1) * W + x]);
  const walk = (x, y) => m.inb(x, y) && (!m.blocked[y][x] || softAt.has(y * W + x)) && m.terrain[y][x] !== Wt && !m.cliff[y * W + x] && !occ.has(y * W + x);
  const isRoad = (x, y) => m.inb(x, y) && (m.terrain[y][x] === S || m.terrain[y][x] === D) && !m.blocked[y][x];
  // 길 종류: 마을 길에 더 많이 쓰인 쪽
  let nS = 0, nD = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (m.terrain[y][x] === S) nS++; else if (m.terrain[y][x] === D) nD++; }
  const ROAD = nS >= nD ? S : D;
  /** (sx,sy) 에서 가장 가까운 길까지 걸어갈 수 있는 칸으로 최단 경로 (없으면 null) */
  const routeToRoad = (sx, sy, limit = 16) => {
    const prev = new Map([[sy * W + sx, -1]]); const q = [[sx, sy, 0]];
    for (let qi = 0; qi < q.length; qi++) {
      const [x, y, d] = q[qi];
      if (isRoad(x, y) && !(x === sx && y === sy)) { const out = []; let k = y * W + x; while (k !== -1) { out.push([k % W, Math.floor(k / W)]); k = prev.get(k); } return out; }
      if (d >= limit) continue;
      for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
        const nx = x + dx, ny = y + dy, k = ny * W + nx;
        if (prev.has(k) || !walk(nx, ny) || (!open(nx, ny) && !isRoad(nx, ny))) continue;
        prev.set(k, y * W + x); q.push([nx, ny, d + 1]);
      }
    }
    return null;
  };
  // 1) 이웃집: 집(5×4) + 지붕 위 2줄 + 양옆 1칸 + 앞마당 3줄이 모두 빈 풀밭인 자리
  const HOUSES = ['house_a', 'house_b', 'house_c'].filter(ok);
  let homes = 0, res = 0;
  const cands = [];
  for (let y = 7; y < H - 6; y++) for (let x = 4; x < W - 9; x++) {
    let good = true, freshN = 0;
    for (let yy = y - 5; yy <= y + 3 && good; yy++) for (let xx = x - 1; xx <= x + 5; xx++) {
      if (!open(xx, yy) || nearWarp(xx, yy) || nearSpawn(xx, yy, 0)) { good = false; break; }
      if (fresh[yy * W + xx]) freshN++;
    }
    if (good) cands.push({ x, y, score: freshN + R() * 8 });
  }
  cands.sort((a, b) => b.score - a.score);
  const taken = [];
  for (const c of cands) {
    if (!HOUSES.length || homes >= maxHouses) break;
    if (taken.some((t) => Math.abs(t.x - c.x) < 7 && Math.abs(t.y - c.y) < 9)) continue;
    // 다시 확인 (앞서 놓은 집 · 길이 자리를 차지했을 수 있음)
    let good = true;
    for (let yy = c.y - 5; yy <= c.y + 3 && good; yy++) for (let xx = c.x - 1; xx <= c.x + 5; xx++) if (!open(xx, yy)) { good = false; break; }
    if (!good) continue;
    const door = c.x + 2;
    const route = routeToRoad(door, c.y + 1);
    if (!route) continue;
    clearSoft(c.x - 1, c.y - 5, c.x + 5, c.y + 3);
    const type = HOUSES[Math.floor(R() * HOUSES.length)];
    m.place(type, c.x, c.y, { w: 5, h: 4, force: true, props: { interact: `home:${m.name}`, doorCellX: door, hue: HUES[Math.floor(R() * HUES.length)] } });
    markObj(m.objects[m.objects.length - 1]);
    for (let yy = c.y - 5; yy <= c.y; yy++) for (let xx = c.x - 1; xx <= c.x + 5; xx++) if (m.inb(xx, yy)) { m.reserved[yy][xx] = true; mine.add(yy * W + xx); }
    for (const [px, py] of route) clearSoft(px, py, px, py);
    for (const [px, py] of route) if (m.terrain[py][px] === G) { m.terrain[py][px] = ROAD; m.reserved[py][px] = true; }
    // 앞마당: 우편함 · 화단(꽃) · 마당 소품 · 낮은 울타리 (문 앞 길은 비움)
    m.place('mailbox', door - 1, c.y + 1, { props: { frameOffset: homes % 4 } }) || m.place('mailbox', door + 1, c.y + 1);
    const yardItem = yardKit[Math.floor(R() * yardKit.length)];
    if (yardItem === 'well') m.place(yardItem, c.x + (R() < 0.5 ? 0 : 3), c.y + 2, { w: 2, h: 1 }); else if (yardItem) m.place(yardItem, c.x + (R() < 0.5 ? 0 : 4), c.y + 2);
    for (const xx of [c.x - 1, c.x, c.x + 4, c.x + 5]) if (open(xx, c.y + 3) && R() < 0.8) m.place('fence', xx, c.y + 3);
    const kind = Math.floor(R() * 6);
    for (let k = 0; k < 5; k++) { const fx = c.x - 1 + Math.floor(R() * 7), fy = c.y + 1 + Math.floor(R() * 2); if (open(fx, fy) && Math.abs(fx - door) > 0) m.decor[fy * W + fx] = gid(ROW.DECOR, R() < 0.8 ? DECOR.FLOWER0 + kind : DECOR.DAISY); }
    for (let yy = c.y + 1; yy <= c.y + 3; yy++) for (let xx = c.x - 1; xx <= c.x + 5; xx++) if (m.inb(xx, yy)) { m.reserved[yy][xx] = true; mine.add(yy * W + xx); }
    m.spawn(`wp_res_${res++}`, door, c.y + 2);   // 문 앞 길 (마당 소품 · 울타리와 겹치지 않는 칸)
    taken.push(c); homes++;
  }
  // 2) 길가 가로등 · 벤치: 길 옆 빈칸에 일정 간격으로
  const placedLamps = m.objects.filter((o) => o.type === 'lamp' || o.type === 'bench').map((o) => [P(o, 'cellX'), P(o, 'cellY')]);
  for (let y = 4; y < H - 4; y++) for (let x = 4; x < W - 4; x++) {
    if (!open(x, y) || nearWarp(x, y, 3) || nearSpawn(x, y)) continue;
    const roadSide = [[0, 1], [0, -1], [1, 0], [-1, 0]].filter(([dx, dy]) => isRoad(x + dx, y + dy) && isRoad(x + 2 * dx, y + 2 * dy));
    if (!roadSide.length) continue;
    if (placedLamps.some(([lx, ly]) => Math.abs(lx - x) + Math.abs(ly - y) < 9)) continue;
    if (!fresh[y * W + x] && R() < 0.6) continue;
    if (R() < 0.3 && open(x + 1, y) && roadSide.some(([, dy]) => dy !== 0)) { if (m.place('bench', x, y, { w: 2, props: { interact: 'bench' } })) placedLamps.push([x, y]); }
    else if (m.place('lamp', x, y)) placedLamps.push([x, y]);
  }
  // 3) 동네 장터 · 작업 마당: 길에 붙은 6×4 빈 땅에 노점 · 상자 묶음 + 상인(주민) 자리
  let markets = 0;
  for (const c of cands) {
    if (markets >= Math.max(1, Math.round(homes / 4)) || !marketKit.length) break;
    let good = true;
    for (let yy = c.y - 3; yy <= c.y && good; yy++) for (let xx = c.x; xx < c.x + 6; xx++) if (!open(xx, yy)) { good = false; break; }
    if (!good || !(isRoad(c.x + 2, c.y + 1) || isRoad(c.x + 3, c.y + 1) || isRoad(c.x + 2, c.y + 2))) continue;
    clearSoft(c.x, c.y - 3, c.x + 5, c.y);
    const st = marketKit.filter((t) => t.startsWith('stall'));
    if (st.length) { m.place(st[0], c.x, c.y - 1, { w: 3 }); if (st[1]) m.place(st[1], c.x + 3, c.y - 1, { w: 3 }); }
    for (const t of marketKit.filter((q) => !q.startsWith('stall')).slice(0, 3)) { const xx = c.x + Math.floor(R() * 6), yy = c.y - 3 + Math.floor(R() * 2); m.place(t, xx, yy); }
    for (let yy = c.y - 3; yy <= c.y; yy++) for (let xx = c.x; xx < c.x + 6; xx++) if (m.inb(xx, yy)) { m.reserved[yy][xx] = true; mine.add(yy * W + xx); }
    m.spawn(`wp_res_${res++}`, c.x + 2, c.y);
    markets++;
  }
  // 4) 마을 특색 장면: 마을마다 정해 둔 작은 장면 묶음을 빈 땅에 (모닥불 둘레 · 눈사람 가족 · 별 보는 언덕 …)
  const theme = THEMES[m.name] ?? THEMES[biome] ?? THEMES.meadow;
  const scenes = theme.scenes.map((k) => SCENES[k]).filter(Boolean);
  const placedScenes = [];
  const sceneN = Math.min(16, Math.max(4, Math.round(fresh.reduce((a, v) => a + v, 0) / 115)));
  const spots = [];
  for (let y = 6; y < H - 5; y++) for (let x = 4; x < W - 10; x++) if (open(x, y)) spots.push([x, y, R() - (fresh[y * W + x] ? 0.5 : 0)]);   // 넓어진 땅 먼저, 원래 빈 풀밭도
  spots.sort((a, b) => a[2] - b[2]);
  let si = 0;
  for (const [x, y] of spots) {
    if (placedScenes.length >= sceneN || !scenes.length) break;
    const sc = scenes[si % scenes.length];
    const [sw, sh] = sc.size;
    if (placedScenes.some(([px, py]) => Math.abs(px - x) < 8 && Math.abs(py - y) < 6)) continue;
    let good = true;
    for (let yy = y - 1; yy <= y + sh && good; yy++) for (let xx = x - 1; xx <= x + sw; xx++) if (!open(xx, yy) || nearWarp(xx, yy) || nearSpawn(xx, yy, 1)) { good = false; break; }
    if (!good) continue;
    // 장면 앞 → 길까지 오솔길 (숲에 갇히지 않게)
    const route = routeToRoad(x + Math.floor(sw / 2), y + sh, 14);
    if (!route) continue;
    clearSoft(x - 1, y - 1, x + sw, y + sh);
    for (const [px, py] of route) { clearSoft(px, py, px, py); if (m.terrain[py][px] === G) { m.terrain[py][px] = ROAD; m.reserved[py][px] = true; } mine.add(py * W + px); }
    for (const [dx, dy, t, o = {}] of sc.items) {
      if (!ok(t)) continue;
      if (t === 'campfire') m.place(t, x + dx, y + dy, { w: 2, props: { interact: 'campfire' } });
      else if (t === 'bench') m.place(t, x + dx, y + dy, { w: 2, props: { interact: 'bench' } });
      else if (t === 'flowers') { for (let k = 0; k < 6; k++) { const fx = x + dx + Math.floor(R() * 3), fy = y + dy + Math.floor(R() * 2); if (open(fx, fy)) m.decor[fy * W + fx] = gid(ROW.DECOR, DECOR.FLOWER0 + Math.floor(R() * 6)); } }
      else m.place(t, x + dx, y + dy, o);
    }
    for (let yy = y - 1; yy <= y + sh; yy++) for (let xx = x - 1; xx <= x + sw; xx++) if (m.inb(xx, yy)) { m.reserved[yy][xx] = true; mine.add(yy * W + xx); }
    if (sc.npc) m.spawn(`wp_res_${res++}`, x + sc.npc[0], y + sc.npc[1]);
    placedScenes.push([x, y]); si++;
  }
  return homes;
}

/**
 * 땅속 통로 광부 캠프: 갱도 곳곳에 모닥불 · 랜턴 · 광차 · 갱목 · 상자 · 장작 (바위 마을 스토리의 광부들이 일하는 곳)
 * 길을 막지 않도록 둘레 8칸이 모두 빈 땅인 넓은 자리에만, 출구 · 도착 자리에서 떨어져서 놓음
 */
export function mineCamp(m, { seed = 7 } = {}) {
  const W = m.W, H = m.H;
  let s = seed >>> 0; const R = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const floorT = (() => { const sp = m.spawns.find((p) => p.name === 'player') ?? m.spawns[0]; return m.terrain[Math.floor(sp.y / 16)]?.[Math.floor(sp.x / 16)]; })();
  const free = (x, y) => m.inb(x, y) && !m.blocked[y][x] && !m.reserved[y][x] && m.terrain[y][x] === floorT;
  const warps = m.warps.map((w) => [Math.floor(w.x / 16), Math.floor(w.y / 16)]);
  const spawns = m.spawns.map((p) => [Math.floor(p.x / 16), Math.floor(p.y / 16)]);
  const far = (x, y) => warps.every(([wx, wy]) => Math.abs(wx - x) + Math.abs(wy - y) > 4) && spawns.every(([sx, sy]) => Math.abs(sx - x) + Math.abs(sy - y) > 2);
  const roomy = (x, y, r = 1) => { for (let yy = y - r; yy <= y + r; yy++) for (let xx = x - r; xx <= x + r; xx++) if (!free(xx, yy)) return false; return true; };
  const put = (t, x, y, o = {}) => { if (!roomy(x, y) || !far(x, y)) return false; return m.place(t, x, y, { force: true, ...o }); };
  // 1) 캠프 한가운데: 모닥불 + 통나무 의자 + 랜턴 (넓은 방 하나)
  const cells = [];
  for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) if (roomy(x, y, 2) && far(x, y)) cells.push([x, y]);
  const camps = [];
  for (const [x, y] of cells.sort(() => R() - 0.5)) {
    if (camps.length >= 2) break;
    if (camps.some(([cx, cy]) => Math.abs(cx - x) + Math.abs(cy - y) < 16)) continue;
    if (!roomy(x, y, 2)) continue;
    m.place('campfire', x, y, { w: 2, force: true, props: { interact: 'campfire' } });
    m.reserve(x - 1, y - 1, x + 2, y + 1);
    camps.push([x, y]);
  }
  // 2) 갱도 곳곳: 광차 · 갱목 · 상자 · 통 · 장작 · 랜턴
  const kit = ['minecart', 'mine_post', 'lantern', 'crate', 'mine_post', 'barrel', 'firewood', 'lantern', 'sacks', 'minecart'];
  const spots = [];
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) if (roomy(x, y) && far(x, y)) spots.push([x, y]);
  const used = [];
  let k = 0;
  for (const [x, y] of spots.sort(() => R() - 0.5)) {
    if (k >= 22) break;
    if (used.some(([ux, uy]) => Math.abs(ux - x) + Math.abs(uy - y) < 5)) continue;
    if (put(kit[k % kit.length], x, y)) { used.push([x, y]); k++; }
  }
  return { camps: camps.length, props: k };
}
