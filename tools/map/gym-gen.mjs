#!/usr/bin/env node
// 체육관 퍼즐 설계 도우미 — 결과(ASCII)를 tools/art/gym-puzzles.mjs 에 붙여 넣어 고정해서 씀 (게임 실행 중에는 안 씀)
//   node tools/map/gym-gen.mjs maze  <칸 가로> <칸 세로> <시드> [고리 비율 0~1]
//     → 통로 2칸 · 벽 1칸 미로. 고리 비율이 높을수록 막다른 길이 줄어 쉬워짐
//   node tools/map/gym-gen.mjs arrow <가로> <세로> <시드> <최소 미끄럼> <최대 미끄럼> [시도 횟수] [정지 타일 수] [기둥 수]
//     → 화살표 미끄럼 퍼즐. 맨 아래 줄 = 걸어 다니는 출발 바닥, 맨 위 가운데 2칸 = 출구(정지 타일)
//        게임과 같은 규칙으로 풀어 보고: 출구까지 최소 미끄럼 수가 범위 안 · 갇힘 0 · 끝없이 도는 고리 0 인 것만 고름

/** 시드 고정 난수 (같은 시드 → 같은 결과) */
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// ── 미로: 칸 cw×ch, 통로 2칸 + 벽 1칸 → (3cw+1)×(3ch+1) 글자 ──
export function maze(cw, ch, seed, loops = 0) {
  const R = rng(seed);
  const W = cw * 3 + 1, H = ch * 3 + 1;
  const g = Array.from({ length: H }, () => Array(W).fill('#'));
  const open = (cx, cy) => { for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) g[cy * 3 + 1 + y][cx * 3 + 1 + x] = '.'; };
  const link = (ax, ay, bx, by) => {
    if (ax === bx) { const y = Math.max(ay, by) * 3; for (let x = 0; x < 2; x++) g[y][ax * 3 + 1 + x] = '.'; }
    else { const x = Math.max(ax, bx) * 3; for (let y = 0; y < 2; y++) g[ay * 3 + 1 + y][x] = '.'; }
  };
  const seen = new Set([0]); const stack = [[0, 0]]; open(0, 0);
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [x + dx, y + dy]).filter(([a, b]) => a >= 0 && b >= 0 && a < cw && b < ch && !seen.has(b * cw + a));
    if (!nb.length) { stack.pop(); continue; }
    const [nx, ny] = nb[Math.floor(R() * nb.length)];
    seen.add(ny * cw + nx); open(nx, ny); link(x, y, nx, ny); stack.push([nx, ny]);
  }
  // 막다른 길 일부를 뚫어 고리로 (쉬워짐)
  for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) {
    if (R() >= loops) continue;
    const dirs = [[1, 0], [0, 1]].filter(([dx, dy]) => cx + dx < cw && cy + dy < ch);
    if (!dirs.length) continue;
    const [dx, dy] = dirs[Math.floor(R() * dirs.length)];
    link(cx, cy, cx + dx, cy + dy);
  }
  return g.map((r) => r.join(''));
}

/** 미로 안 두 칸 사이 걸음 수 (BFS) */
export function mazeDist(rows, [sx, sy]) {
  const H = rows.length, W = rows[0].length, d = Array.from({ length: H }, () => Array(W).fill(-1));
  d[sy][sx] = 0; const q = [[sx, sy]];
  while (q.length) {
    const [x, y] = q.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || rows[ny][nx] === '#' || d[ny][nx] >= 0) continue;
      d[ny][nx] = d[y][x] + 1; q.push([nx, ny]);
    }
  }
  return d;
}

// ── 소코반 풀이 (밀기 단위 BFS) ──
//   #=벽 · G=관문 · X=퇴장 워프 · R=초기화 패드 (모두 못 지나감) · $=블록 · .=목표 · *=목표 위 블록 · @=시작
//   → { pushes: 최소 밀기 수, states } · 못 풀면 null
export function solveSoko(rows, limit = 400000) {
  const H = rows.length, W = Math.max(...rows.map((r) => r.length));
  const at = (x, y) => rows[y]?.[x] ?? '#';
  const wall = (x, y) => { const c = at(x, y); return c === '#' || c === 'G' || c === 'X' || c === 'R'; };
  let p = null; const boxes = [], goals = new Set();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = at(x, y); if (c === '@') p = y * W + x; if (c === '$' || c === '*') boxes.push(y * W + x); if (c === '.' || c === '*') goals.add(y * W + x); }
  const key = (p, b) => p + ':' + [...b].sort((a, c) => a - c).join(',');
  const D = [1, -1, W, -W];
  // 데드 칸: 목표가 아닌 구석 (벽 두 방향)
  const dead = new Set();
  for (let i = 0; i < W * H; i++) { const x = i % W, y = (i / W) | 0; if (wall(x, y) || goals.has(i)) continue;
    const w = (dx, dy) => wall(x + dx, y + dy); if ((w(1, 0) || w(-1, 0)) && (w(0, 1) || w(0, -1))) dead.add(i); }
  const start = { p, b: boxes, d: 0 }; const seen = new Set([key(p, boxes)]); let q = [start], pushes = 0;
  // 밀기 단위 BFS
  while (q.length) {
    const nq = [];
    for (const s of q) {
      const bs = new Set(s.b);
      if (s.b.every((b) => goals.has(b))) return { pushes, states: seen.size };
      // 플레이어가 닿는 칸
      const reach = new Set([s.p]); const st = [s.p];
      while (st.length) { const c = st.pop(); for (const d of D) { const n = c + d; const x = n % W, y = (n / W) | 0; if (wall(x, y) || bs.has(n) || reach.has(n)) continue; reach.add(n); st.push(n); } }
      for (const b of s.b) for (const d of D) {
        if (!reach.has(b - d)) continue; const t = b + d; const tx = t % W, ty = (t / W) | 0;
        if (wall(tx, ty) || bs.has(t) || dead.has(t)) continue;
        const nb = s.b.map((x) => (x === b ? t : x)); const k = key(b, nb);
        if (seen.has(k)) continue; seen.add(k); if (seen.size > limit) return null; nq.push({ p: b, b: nb });
      }
    }
    q = nq; pushes++;
  }
  return null;
}

// ── 화살표 미끄럼 퍼즐 ──
const DV = { '^': [0, -1], v: [0, 1], '<': [-1, 0], '>': [1, 0] };
const ARROW = new Set(Object.keys(DV));

/** 퍼즐 풀기: 게임 규칙(FarmScene 화살표 · tools/map/solve-spin.mjs)과 같음
 *  · 화살표 칸에 들어서면 그 방향으로 미끄러짐 · 다른 화살표에서 방향 바뀜 · 맨바닥에서도 계속 미끄러짐
 *  · 정지 타일(S)에서 멈춤 · 앞이 막히면(벽 · 기둥 P · 퍼즐 밖) 그 자리에서 멈춤
 *  rows: 맨 위 줄 = 벽 + 출구 S, 맨 아래 줄 = 출발 바닥 '.' */
export function solveArrow(rows) {
  const H = rows.length, W = rows[0].length;
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? '#' : rows[y][x]);
  const solid = (c) => c === '#' || c === 'P';
  function slide(x, y, d) {
    const seen = new Set();
    for (;;) {
      const k = `${x},${y},${d}`; if (seen.has(k)) return { loop: true, x, y };
      seen.add(k);
      const [dx, dy] = DV[d]; const nx = x + dx, ny = y + dy;
      if (solid(at(nx, ny))) return { x, y };
      x = nx; y = ny;
      const c = at(x, y);
      if (c === 'S') return { x, y };
      if (ARROW.has(c)) d = c;
    }
  }
  function moves(x, y) {
    const out = [];
    for (const [dx, dy] of Object.values(DV)) {
      const nx = x + dx, ny = y + dy, c = at(nx, ny);
      if (solid(c)) continue;
      if (ARROW.has(c)) out.push({ ...slide(nx, ny, c), cost: 1 });
      else out.push({ x: nx, y: ny, cost: 0 });   // 맨바닥 · 정지 타일은 걸어서
    }
    return out;
  }
  // 출발: 맨 아래 줄 아무 데나 (걸어서 다 이어짐) → 0-1 BFS 로 최소 미끄럼 수
  const dist = new Map(); const dq = [];
  for (let x = 0; x < W; x++) if (at(x, H - 1) === '.') { dist.set(`${x},${H - 1}`, 0); dq.push([x, H - 1]); }
  let loops = 0;
  while (dq.length) {
    const [x, y] = dq.shift(); const d0 = dist.get(`${x},${y}`);
    for (const m of moves(x, y)) {
      if (m.loop) { loops++; continue; }
      const k = `${m.x},${m.y}`, nd = d0 + m.cost;
      if (!dist.has(k) || dist.get(k) > nd) { dist.set(k, nd); if (m.cost) dq.push([m.x, m.y]); else dq.unshift([m.x, m.y]); }
    }
  }
  const exits = []; for (let x = 0; x < W; x++) if (at(x, 0) === 'S') exits.push(`${x},0`);
  const best = Math.min(...exits.map((k) => dist.get(k) ?? Infinity));
  // 갇힘: 닿는 모든 자리에서 출발 줄로 돌아올 수 있는가 (출구는 다음 구역으로 가니 제외)
  let stuck = 0;
  for (const k of dist.keys()) {
    if (exits.includes(k)) continue;
    const [sx, sy] = k.split(',').map(Number);
    const seen = new Set([k]); const q = [[sx, sy]]; let ok = false;
    while (q.length && !ok) {
      const [x, y] = q.shift(); if (y === H - 1) { ok = true; break; }
      for (const m of moves(x, y)) { const kk = `${m.x},${m.y}`; if (!m.loop && !seen.has(kk)) { seen.add(kk); q.push([m.x, m.y]); } }
    }
    if (!ok) stuck++;
  }
  // 멈출 수 있는 자리 수 (탐색할 거리가 얼마나 되는지)
  const stands = [...dist.keys()].filter((k) => !k.endsWith(`,${H - 1}`)).length;
  return { best, loops, stuck, stands };
}

/** 화살표 판 만들기: 같은 방향 화살표가 2~6칸씩 이어진 '레일' 조각으로 채워서 보기 좋게 */
export function arrowBoard(W, H, R, { stops = 8, pillars = 8 } = {}) {
  const fh = H - 2; // 가운데 퍼즐 판 (맨 위 = 벽/출구, 맨 아래 = 출발 바닥)
  const g = Array.from({ length: fh }, () => Array(W).fill(''));
  const free = () => { const c = []; for (let y = 0; y < fh; y++) for (let x = 0; x < W; x++) if (!g[y][x]) c.push([x, y]); return c; };
  for (let i = 0; i < pillars; i++) { const c = free(); const [x, y] = c[Math.floor(R() * c.length)]; g[y][x] = 'P'; }
  for (let i = 0; i < stops; i++) { const c = free(); const [x, y] = c[Math.floor(R() * c.length)]; g[y][x] = 'S'; }
  for (;;) {
    const c = free(); if (!c.length) break;
    const [x, y] = c[Math.floor(R() * c.length)];
    const horiz = R() < 0.5, len = 2 + Math.floor(R() * 5);
    const d = horiz ? (R() < 0.5 ? '<' : '>') : (R() < 0.62 ? '^' : 'v');
    for (let k = 0; k < len; k++) {
      const xx = horiz ? x + k : x, yy = horiz ? y : y + k;
      if (xx >= W || yy >= fh || g[yy][xx]) break;
      g[yy][xx] = d;
    }
  }
  const mid = Math.floor(W / 2);
  const top = Array(W).fill('#'); top[mid - 1] = 'S'; top[mid] = 'S';
  return [top.join(''), ...g.map((r) => r.join('')), '.'.repeat(W)];
}

export function searchArrow(W, H, seed, min, max, tries = 20000, opts = {}) {
  const R = rng(seed); let best = null;
  const { stops = 8, pillars = 8 } = opts;
  // 보기 좋은 정도: 이웃한 화살표끼리 방향이 다르면 감점 (레일처럼 이어져 보이게) · 정지 타일 · 기둥 개수는 목표에 가깝게
  const look = (rows) => {
    let noise = 0, nS = 0, nP = 0;
    for (let y = 1; y < H - 1; y++) for (let x = 0; x < W; x++) {
      const c = rows[y][x]; if (c === 'S') nS++; if (c === 'P') nP++;
      if (!DV[c]) continue;
      const horiz = c === '<' || c === '>';
      const n1 = horiz ? rows[y][x + 1] : rows[y + 1]?.[x];
      if (n1 && DV[n1] && n1 !== c) noise++;
    }
    return noise * 0.5 + Math.abs(nS - stops) * 4 + Math.abs(nP - pillars) * 4;
  };
  const cost = (r, rows) => r.loops * 40 + r.stuck * 25 + (isFinite(r.best) ? Math.max(0, min - r.best, r.best - max) * 12 : 300) + look(rows);
  const hard = (r) => !r.loops && !r.stuck && r.best >= min && r.best <= max;
  const restarts = Math.max(1, Math.floor(tries / 1500));
  for (let rs = 0; rs < restarts; rs++) {
    let rows = arrowBoard(W, H, R, opts), r = solveArrow(rows), c = cost(r, rows);
    for (let it = 0; it < 1500; it++) {
      // 바꾸기: 레일 조각 하나를 새 방향으로 (가끔 정지 타일 · 기둥 위치도 옮김)
      const g = rows.map((x) => x.split(''));
      const x = Math.floor(R() * W), y = 1 + Math.floor(R() * (H - 2));
      const roll = R();
      if (roll < 0.08 && g[y][x] !== 'S') g[y][x] = g[y][x] === 'P' ? '^' : 'P';
      else if (roll < 0.16 && g[y][x] !== 'P') g[y][x] = g[y][x] === 'S' ? '^' : 'S';
      else {
        const horiz = R() < 0.5, len = 1 + Math.floor(R() * 4);
        const d = horiz ? (R() < 0.5 ? '<' : '>') : (R() < 0.62 ? '^' : 'v');
        for (let k = 0; k < len; k++) { const xx = horiz ? x + k : x, yy = horiz ? y : y + k; if (xx >= W || yy >= H - 1 || g[yy][xx] === 'S' || g[yy][xx] === 'P') break; g[yy][xx] = d; }
      }
      const rows2 = g.map((z) => z.join('')), r2 = solveArrow(rows2), c2 = cost(r2, rows2);
      const better = c2 < c || (c2 === c && r2.stands >= r.stands);
      if (better || R() < 0.02) { rows = rows2; r = r2; c = c2; }
      if (hard(r)) {
        const score = r.stands * 0.5 + r.best * 6 - look(rows);
        if (!best || score > best.score) best = { rows, ...r, score };
      }
    }
  }
  return best;
}

if (process.argv[1]?.endsWith('gym-gen.mjs')) {
  const [kind, ...a] = process.argv.slice(2);
  if (kind === 'maze') {
    const rows = maze(+a[0], +a[1], +a[2], +(a[3] ?? 0));
    console.log(rows.map((r) => `  '${r}',`).join('\n'));
  } else if (kind === 'arrow') {
    const b = searchArrow(+a[0], +a[1], +a[2], +a[3], +a[4], +(a[5] ?? 20000), { stops: +(a[6] ?? 8), pillars: +(a[7] ?? 8) });
    if (!b) { console.log('조건에 맞는 판을 못 찾았어요. 시드나 범위를 바꿔 보세요.'); process.exit(1); }
    console.log(`// 최소 미끄럼 ${b.best}번 · 멈출 수 있는 자리 ${b.stands}곳 · 갇힘 0 · 고리 0`);
    console.log(b.rows.map((r) => `  '${r}',`).join('\n'));
  } else console.log('사용법: node tools/map/gym-gen.mjs maze|arrow ...');
}

// ── 얼음 미끄럼 퍼즐 (서리 도장) ──
//   판: 맨 위 줄 = 벽 + 관장 쪽 출구 'G'(바닥) · 맨 아래 줄 = 벽 + 입구 '.'(가운데 2칸) · 그 사이 = 얼음 'I' · 얼음 바위 'P' · 화살표 '^v<>'(얼음 위)
//   규칙(게임과 같음): 얼음 위에서 방향을 누르면 막힐 때까지 쭉 미끄러짐 · 화살표를 지나면 그 방향으로 꺾임 · 얼음 밖 바닥에 닿으면 멈춤
//   길 하나: 입구에서 출구까지 가는 '서로 다른 길'(같은 자리를 두 번 지나지 않는 길)이 딱 1개
export function solveIce(rows) {
  const H = rows.length, W = rows[0].length;
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? '#' : rows[y][x]);
  const solid = (c) => c === '#' || c === 'P';
  const LOBBY = 'L', GOAL = 'G';
  // 미끄러지기 → 멈춘 곳 (얼음 칸 'x,y' · 입구 'L' · 출구 'G' · 고리 null)
  function slide(x, y, d) {
    const seen = new Set();
    const c = at(x, y);
    if (c === 'G') return GOAL;                          // 바로 옆 바닥으로 한 걸음
    if (c === '.') return y === H - 1 ? LOBBY : null;
    if (DV[c]) d = c;
    for (;;) {
      const k = `${x},${y},${d}`; if (seen.has(k)) return null; seen.add(k);
      const [dx, dy] = DV[d]; const nx = x + dx, ny = y + dy, n = at(nx, ny);
      if (solid(n)) return `${x},${y}`;
      x = nx; y = ny;
      if (n === '.') return y === H - 1 ? LOBBY : null;   // 판 안 맨바닥은 쓰지 않음
      if (n === 'G') return GOAL;
      if (DV[n]) d = n;
    }
  }
  function moves(s) {
    const out = new Set(); let loop = false;
    const add = (r) => { if (r === null) loop = true; else out.add(r); };
    if (s === LOBBY) { for (let x = 0; x < W; x++) if (at(x, H - 1) === '.' && !solid(at(x, H - 2))) add(slide(x, H - 2, '^')); }
    else {
      const [x, y] = s.split(',').map(Number);
      for (const d of Object.keys(DV)) { const [dx, dy] = DV[d]; if (!solid(at(x + dx, y + dy))) { const r = slide(x + dx, y + dy, d); add(r === null ? null : r); } }
    }
    out.delete(s);
    return { out: [...out], loop };
  }
  // 그래프
  const edges = new Map(); let loops = 0; const q = [LOBBY]; edges.set(LOBBY, null);
  while (q.length) {
    const s = q.shift(); if (s === GOAL) { edges.set(GOAL, []); continue; }
    const m = moves(s); if (m.loop) loops++;
    edges.set(s, m.out);
    for (const t of m.out) if (!edges.has(t)) { edges.set(t, null); q.push(t); }
  }
  const nodes = [...edges.keys()];
  const reachGoal = edges.has(GOAL);
  // 갇힘: 입구나 출구로 갈 수 없는 자리
  const rev = new Map(nodes.map((n) => [n, []]));
  for (const [s, out] of edges) for (const t of out ?? []) rev.get(t).push(s);
  const back = new Set([LOBBY, GOAL]); const bq = [LOBBY, GOAL];
  while (bq.length) { const t = bq.shift(); for (const s of rev.get(t) ?? []) if (!back.has(s)) { back.add(s); bq.push(s); } }
  const stuck = nodes.filter((n) => !back.has(n)).length;
  // 최소 미끄럼 수
  const dist = new Map([[LOBBY, 0]]); const dq = [LOBBY];
  while (dq.length) { const s = dq.shift(); for (const t of edges.get(s) ?? []) if (!dist.has(t)) { dist.set(t, dist.get(s) + 1); dq.push(t); } }
  const best = dist.get(GOAL) ?? Infinity;
  // 서로 다른 길 수 (입구는 다시 지나지 않음 · 50개까지만 셈)
  let paths = 0;
  if (reachGoal) {
    const canGoal = new Set([GOAL]); const gq = [GOAL];
    while (gq.length) { const t = gq.shift(); for (const s of rev.get(t) ?? []) if (s !== LOBBY && !canGoal.has(s)) { canGoal.add(s); gq.push(s); } }
    const onPath = new Set(); let budget = 4000; const dfs = (s) => {
      if (paths >= 50) return;
      if (--budget < 0) { paths = 50; return; }   // 너무 많이 갈라지면 '길 여러 개'로 봄
      if (s === GOAL) { paths++; return; }
      for (const t of edges.get(s) ?? []) if (t !== LOBBY && canGoal.has(t) && !onPath.has(t)) { onPath.add(t); dfs(t); onPath.delete(t); }
    };
    dfs(LOBBY);
  }
  return { best, loops, stuck, paths, stands: nodes.length - 2 };
}

/** 얼음 판 만들기: W×H (맨 위 줄 · 맨 아래 줄 포함) */
export function iceBoard(W, H, R, { rocks = 30, arrows = 6 } = {}) {
  const g = Array.from({ length: H }, (_, y) => Array(W).fill(y === 0 || y === H - 1 ? '#' : 'I'));
  const mid = Math.floor(W / 2); g[0][mid - 1] = 'G'; g[0][mid] = 'G'; g[H - 1][mid - 1] = '.'; g[H - 1][mid] = '.';
  const put = (ch, n) => { for (let i = 0; i < n; i++) { const x = Math.floor(R() * W), y = 1 + Math.floor(R() * (H - 2)); if (g[y][x] === 'I') g[y][x] = ch(); } };
  put(() => 'P', rocks);
  put(() => '^v<>'[Math.floor(R() * 4)], arrows);
  return g.map((r) => r.join(''));
}

export function searchIce(W, H, seed, min, max, iters = 30000, { rocks = 30, arrows = 6 } = {}) {
  const R = rng(seed); let best = null;
  const count = (rows, ch) => rows.slice(1, -1).join('').split('').filter((c) => ch.includes(c)).length;
  const cost = (r, rows) => (isFinite(r.best) ? 0 : 400) + r.loops * 40 + r.stuck * 30 + Math.max(0, r.paths - 1) * 20
    + (isFinite(r.best) ? Math.max(0, min - r.best, r.best - max) * 10 : 0)
    + Math.abs(count(rows, 'P') - rocks) * 1.5 + Math.abs(count(rows, '^v<>') - arrows) * 6;
  let rows = iceBoard(W, H, R, { rocks, arrows }), r = solveIce(rows), c = cost(r, rows);
  for (let it = 0; it < iters; it++) {
    const g = rows.map((x) => x.split(''));
    const x = Math.floor(R() * W), y = 1 + Math.floor(R() * (H - 2)), roll = R();
    g[y][x] = roll < 0.45 ? (g[y][x] === 'P' ? 'I' : 'P') : roll < 0.6 ? (DV[g[y][x]] ? 'I' : '^v<>'[Math.floor(R() * 4)]) : g[y][x];
    if (roll >= 0.6) { // 바위 하나 옆으로 옮기기
      const ps = []; g.forEach((row, yy) => row.forEach((ch, xx) => { if (ch === 'P') ps.push([xx, yy]); }));
      if (ps.length) { const [px, py] = ps[Math.floor(R() * ps.length)]; const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(R() * 4)]; const nx = px + dx, ny = py + dy; if (ny >= 1 && ny < H - 1 && nx >= 0 && nx < W && g[ny][nx] === 'I') { g[py][px] = 'I'; g[ny][nx] = 'P'; } }
    }
    const rows2 = g.map((z) => z.join('')), r2 = solveIce(rows2), c2 = cost(r2, rows2);
    if (c2 <= c || R() < 0.01) { rows = rows2; r = r2; c = c2; }
    if (isFinite(r.best) && !r.loops && !r.stuck && r.paths === 1 && r.best >= min && r.best <= max) {
      const score = r.best * 4 + r.stands * 0.3 - Math.abs(count(rows, '^v<>') - arrows) * 3;
      if (!best || score > best.score) best = { rows, ...r, score };
    }
  }
  return best;
}
