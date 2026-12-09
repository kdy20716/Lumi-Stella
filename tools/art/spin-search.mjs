#!/usr/bin/env node
// 회전 화살표 구역 자동 설계기: 무작위 배치를 많이 만들어 보고, 게임과 같은 규칙으로 풀어 본 뒤 좋은 것만 고름
//   조건: ① 스위치(W)와 위쪽 출구 주머니에 닿을 수 있음 ② 어디에 서 있든 아래 통로로 돌아갈 수 있음(갇힘 0)
//         ③ 끝없이 도는 고리 없음 ④ 걸어서는 못 가고, 최소 미끄럼 횟수가 충분히 많음(쉽지 않음)
//   실행: node tools/art/spin-search.mjs <세로 칸 수> <시드> [최소 미끄럼 수]
//   결과(ASCII)를 gym-puzzles.mjs 에 붙여 넣음 — 같은 시드면 언제나 같은 결과
const DV = { '^': [0, -1], v: [0, 1], '<': [-1, 0], '>': [1, 0] };

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** rows: 문자열 배열. 마지막 줄 = 아래 통로(바닥), 첫 줄 = 출구 주머니 줄 */
export function analyze(rows) {
  const H = rows.length, W = rows[0].length;
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? '#' : rows[y][x]);
  const blocked = (x, y) => at(x, y) === '#';
  const slide = (x, y, d) => {
    const seen = new Set(); let hitW = at(x, y) === 'W';
    for (;;) {
      const k = `${x},${y},${d}`; if (seen.has(k)) return { loop: true, x, y };
      seen.add(k);
      const [dx, dy] = DV[d];
      if (blocked(x + dx, y + dy) || y + dy >= H) return { x, y, hitW };
      x += dx; y += dy;
      if (at(x, y) === 'W') hitW = true;
      if (at(x, y) === 'S') return { x, y, hitW };
      if (DV[at(x, y)]) d = at(x, y);
    }
  };
  let loopAt = null;
  // 한 번 움직이기: [도착 x, y, 미끄럼 여부, 스위치 밟음]
  const moves = (x, y) => {
    const out = [];
    for (const d of ['^', 'v', '<', '>']) {
      const [dx, dy] = DV[d]; const nx = x + dx, ny = y + dy;
      if (blocked(nx, ny) || ny >= H) continue;
      const c = at(nx, ny);
      if (DV[c]) { const r = slide(nx, ny, c); if (r.loop) { loopAt = [r.x, r.y]; return null; } out.push([r.x, r.y, 1, r.hitW]); }
      else out.push([nx, ny, 0, c === 'W']);
    }
    return out;
  };
  // 0-1 BFS: 걷기 0, 미끄럼 1 — 시작은 아래 통로 전체
  const dist = new Map(); const dq = [];
  for (let x = 0; x < W; x++) if (!blocked(x, H - 1)) { dist.set(`${x},${H - 1}`, 0); dq.push([x, H - 1]); }
  let wDist = Infinity, pocketDist = Infinity, walkW = false;
  const walkSeen = new Set(dq.map(([x, y]) => `${x},${y}`));
  while (dq.length) {
    const [x, y] = dq.shift(); const dcur = dist.get(`${x},${y}`);
    const ms = moves(x, y); if (!ms) return { bad: 'loop', loopAt };
    for (const [nx, ny, sl, hw] of ms) {
      const nd = dcur + sl; const k = `${nx},${ny}`;
      if (hw) wDist = Math.min(wDist, nd);
      if (ny === 0) pocketDist = Math.min(pocketDist, nd);
      if (!dist.has(k) || dist.get(k) > nd) { dist.set(k, nd); if (sl) dq.push([nx, ny]); else dq.unshift([nx, ny]); }
    }
  }
  // 걸어서만 스위치에 닿는가
  { const q = [...walkSeen].map((k) => k.split(',').map(Number));
    while (q.length) { const [x, y] = q.shift(); if (at(x, y) === 'W') walkW = true;
      for (const d of ['^', 'v', '<', '>']) { const [dx, dy] = DV[d]; const nx = x + dx, ny = y + dy; const k = `${nx},${ny}`;
        if (blocked(nx, ny) || ny >= H || walkSeen.has(k) || DV[at(nx, ny)]) continue; walkSeen.add(k); q.push([nx, ny]); } } }
  // 갇힘: 닿는 모든 칸에서 아래 통로로 돌아갈 수 있는가
  let stuck = 0;
  for (const k of dist.keys()) {
    const [sx, sy] = k.split(',').map(Number); const seen = new Set([k]); const q = [[sx, sy]]; let ok = false;
    while (q.length && !ok) { const [x, y] = q.shift(); if (y === H - 1) { ok = true; break; }
      for (const [nx, ny] of moves(x, y) ?? []) { const kk = `${nx},${ny}`; if (!seen.has(kk)) { seen.add(kk); q.push([nx, ny]); } } }
    if (!ok) stuck++;
  }
  return { wDist, pocketDist, walkW, stuck, reach: dist.size };
}

export function search(height, seed, minSlides = 6, tries = 40000, dens = [0.36, 0.48, 0.58], launch = [0.7, 0.82]) {
  const W = 32, R = rng(seed);
  let best = null;
  for (let t = 0; t < tries; t++) {
    const g = Array.from({ length: height }, () => Array(W).fill('.'));
    // 맨 위: 출구 주머니(가운데 4칸)만 빈칸, 맨 아래: 통로, 그 위: 발사 줄
    for (let x = 0; x < W; x++) g[0][x] = x >= 14 && x <= 17 ? '.' : '#';
    for (let y = 1; y < height - 2; y++) {
      g[y][0] = '#'; g[y][W - 1] = '#';
      for (let x = 1; x < W - 1; x++) {
        const r = R();
        g[y][x] = r < dens[0] ? '^v<>'[Math.floor(R() * 4)] : r < dens[1] ? 'S' : r < dens[2] ? '#' : '.';
      }
    }
    for (let x = 0; x < W; x++) { const r = R(); g[height - 2][x] = x === 0 || x === W - 1 ? '#' : r < launch[0] ? '^' : r < launch[1] ? '#' : x >= 14 && x <= 17 ? '^' : 'v'; }
    for (let x = 0; x < W; x++) g[height - 1][x] = '.';
    // 스위치: 위쪽 절반 아무 데나
    const wy = 1 + Math.floor(R() * Math.max(1, (height - 4) / 2)), wx = 1 + Math.floor(R() * (W - 2));
    g[wy][wx] = 'W';
    let rows = g.map((r) => r.join(''));
    let a = analyze(rows);
    for (let fix = 0; a.bad === 'loop' && a.loopAt && fix < 25; fix++) {
      const [lx, ly] = a.loopAt; if (ly <= 0 || ly >= height - 1) break;
      rows = rows.map((r, y) => (y === ly ? r.slice(0, lx) + 'S' + r.slice(lx + 1) : r));
      a = analyze(rows);
    }
    if (globalThis.__why) { const k = a.bad ? "loop" : a.stuck ? "stuck" : a.walkW ? "walkW" : !Number.isFinite(a.wDist) ? "noW" : !Number.isFinite(a.pocketDist) ? "noPocket" : a.wDist < minSlides ? "easy" : "ok"; globalThis.__why[k] = (globalThis.__why[k] ?? 0) + 1; }
    if (a.bad || a.stuck || a.walkW || !Number.isFinite(a.wDist) || !Number.isFinite(a.pocketDist)) continue;
    const score = Math.min(a.wDist, 12) * 2 + Math.min(a.pocketDist, 10);
    if (a.wDist >= minSlides && a.pocketDist >= Math.ceil(minSlides / 2) && (!best || score > best.score)) best = { rows, score, ...a, t };
  }
  return best;
}

if (process.argv[1]?.endsWith('spin-search.mjs') && process.argv[2] !== 'climb') {
  const [h = '10', seed = '1', min = '6', tries = '40000'] = process.argv.slice(2);
  const b = search(Number(h), Number(seed), Number(min), Number(tries));
  if (!b) { console.log('조건에 맞는 배치를 못 찾음'); process.exit(1); }
  console.log(`// 스위치까지 최소 미끄럼 ${b.wDist}번 · 출구 주머니까지 ${b.pocketDist}번 · 갇힘 0 · 시도 #${b.t}`);
  console.log(b.rows.map((r) => `    '${r}',`).join('\n'));
}

/** 언덕 오르기: 풀 수 있는(갇힘 0) 배치에서 칸을 조금씩 바꿔 가며 더 어렵게 다듬음 */
export function climb(height, seed, iters = 30000, target = 6) {
  const W = 32, R = rng(seed * 7919 + 13);
  const valid = (a) => !a.bad && !a.stuck && !a.walkW && Number.isFinite(a.wDist) && Number.isFinite(a.pocketDist);
  const count = (rows, ch) => rows.reduce((n, r) => n + r.split(ch).length - 1, 0);
  // 목표 난이도까지 어렵게 + 정지 타일 · 벽은 적게(깔끔하게) + 넓게 돌아다닐 수 있게
  const score = (a, rows) => Math.min(a.wDist, target) * 4 + Math.min(a.pocketDist, Math.ceil(target * 0.6)) * 3 - (a.wDist > target + 2 ? (a.wDist - target - 2) * 2 : 0) - count(rows, 'S') * 0.15 - count(rows, '#') * 0.04 + a.reach / 200;
  const fixLoops = (rows) => {
    let a = analyze(rows);
    for (let fix = 0; a.bad === 'loop' && a.loopAt && fix < 25; fix++) {
      const [lx, ly] = a.loopAt; if (ly <= 0 || ly >= height - 1) break;
      rows = rows.map((r, y) => (y === ly ? r.slice(0, lx) + 'S' + r.slice(lx + 1) : r));
      a = analyze(rows);
    }
    return [rows, a];
  };
  // 출발점: 조건을 만족하는 아무 배치 (최소 미끄럼 1)
  let start = null;
  for (let s = seed; !start; s++) start = search(height, s, 1, 4000);
  let rows = start.rows, a = analyze(rows), best = score(a, rows);
  const cells = '^v<>^v<>SS##....';
  for (let i = 0; i < iters; i++) {
    const g = rows.map((r) => r.split(''));
    const n = 1 + Math.floor(R() * 3);
    for (let k = 0; k < n; k++) {
      const y = 1 + Math.floor(R() * (height - 2)), x = 1 + Math.floor(R() * (W - 2));
      if (g[y][x] === 'W') continue;
      if (y === height - 2) g[y][x] = R() < 0.75 ? '^' : R() < 0.5 ? '#' : x >= 14 && x <= 17 ? '^' : 'v';
      else g[y][x] = cells[Math.floor(R() * cells.length)];
    }
    if (R() < 0.05) {   // 스위치 옮기기
      const wy0 = g.findIndex((r) => r.includes('W')), wx0 = g[wy0].indexOf('W');
      const y = 1 + Math.floor(R() * (height - 3)), x = 1 + Math.floor(R() * (W - 2));
      g[wy0][wx0] = '.'; g[y][x] = 'W';
    }
    const [r2, a2] = fixLoops(g.map((r) => r.join('')));
    if (!valid(a2)) continue;
    const sc = score(a2, r2);
    if (sc >= best) { rows = r2; a = a2; best = sc; }
  }
  return { rows, ...a, score: best };
}

if (process.argv[1]?.endsWith('spin-search.mjs') && process.argv[2] === 'climb') {
  const [, h = '10', seed = '1', iters = '30000', target = '6'] = process.argv.slice(2);
  const b = climb(Number(h), Number(seed), Number(iters), Number(target));
  console.log(`// 스위치까지 최소 미끄럼 ${b.wDist}번 · 출구 주머니까지 ${b.pocketDist}번 · 갇힘 0 · 닿는 칸 ${b.reach}`);
  console.log(b.rows.map((r) => `    '${r}',`).join('\n'));
}
