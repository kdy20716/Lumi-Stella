#!/usr/bin/env node
// 회전 화살표 체육관 해법 검사기 — 게임(FarmScene.checkGimmicks)과 같은 규칙으로 칸 단위 시뮬레이션
//   · 걸어서 화살표 칸에 올라서면 그 방향으로 미끄러짐 (회전 화살표는 끝없이)
//   · 미끄러지는 중: 정지 타일(■)에서 멈춤 · 다른 화살표에서 방향 바뀜 · 앞이 막히면 그 자리에서 멈춤
//   · 스위치는 지나가기만 해도 눌림(관문 열림) · 워프 패드는 걸어서 밟아야 작동
// 검사: ① 입구 → 관장 앞까지 갈 수 있는가 ② 어디에 서 있든 입구로 돌아갈 수 있는가(갇힘 없음) ③ 끝없이 도는 화살표 고리가 없는가
//   실행: node tools/map/solve-spin.mjs [맵id=in_gym] [--goal=x,y] [--quiet]
import { readFileSync } from 'node:fs';

export function solveSpin(map, { goal, start } = {}) {
  const W = map.width, H = map.height;
  const P = (o, k) => o.properties?.find((p) => p.name === k)?.value;
  const col = map.layers.find((l) => l.name.toLowerCase() === 'collision')?.data ?? [];
  const objs = map.layers.find((l) => l.name === 'Objects')?.objects ?? [];
  const spawns = map.layers.find((l) => l.name === 'Spawns')?.objects ?? [];
  const arrows = new Map(), stops = new Set(), warps = new Map(), switches = new Map(), gates = new Map(), solid = new Set();
  const DV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  for (const o of objs) {
    const cx = P(o, 'cellX'), cy = P(o, 'cellY'), w = P(o, 'cellW') ?? 1, h = P(o, 'cellH') ?? 1;
    if (cx == null) continue;
    for (let y = cy - h + 1; y <= cy; y++) for (let x = cx; x < cx + w; x++) {
      const i = y * W + x;
      if (o.type === 'arrow_pad') arrows.set(i, P(o, 'dir') ?? 'up');
      else if (o.type === 'stop_tile') stops.add(i);
      else if (o.type === 'warp_pad') warps.set(i, Number(P(o, 'toY')) * W + Number(P(o, 'toX')));
      else if (o.type === 'switch_btn') switches.set(i, String(P(o, 'gateId')));
      else if (o.type === 'gate_bar') { const g = String(P(o, 'gateId')); gates.set(i, g); }
    }
  }
  // 충돌 레이어: 0 이 아니면 막힘 (관문은 열리면 통과)
  for (let i = 0; i < W * H; i++) if (col[i] && !gates.has(i)) solid.add(i);
  const blocked = (i, open) => {
    const x = i % W, y = (i / W) | 0;
    if (x < 0 || y < 0 || x >= W || y >= H) return true;
    if (gates.has(i)) return !open.has(gates.get(i));
    return solid.has(i);
  };
  const step = (i, d) => {
    const [dx, dy] = DV[d]; const x = (i % W) + dx, y = ((i / W) | 0) + dy;
    return x < 0 || y < 0 || x >= W || y >= H ? -1 : y * W + x;
  };

  /** i 칸에서 d 방향으로 미끄러지기 → { at, opened[], loop } */
  function slide(i, d, open) {
    let cur = i, dir = d; const seen = new Set(); const opened = [];
    const press = (c) => { const g = switches.get(c); if (g && !open.has(g)) opened.push(g); };
    press(cur);
    for (;;) {
      const key = cur * 4 + 'udlr'.indexOf(dir[0]);
      if (seen.has(key)) return { at: cur, opened, loop: true };
      seen.add(key);
      const nx = step(cur, dir);
      if (nx < 0 || blocked(nx, new Set([...open, ...opened]))) return { at: cur, opened, loop: false };
      cur = nx; press(cur);
      if (stops.has(cur)) return { at: cur, opened, loop: false };
      if (arrows.has(cur)) dir = arrows.get(cur);
    }
  }
  /** 서 있는 칸 s 에서 한 번 움직였을 때 도착하는 곳들 */
  function moves(s, open) {
    const out = [];
    for (const d of ['up', 'down', 'left', 'right']) {
      const n = step(s, d);
      if (n < 0 || blocked(n, open)) continue;
      if (arrows.has(n)) out.push(slide(n, arrows.get(n), open));
      else {
        const g = switches.get(n); const opened = g && !open.has(g) ? [g] : [];
        out.push({ at: warps.has(n) ? warps.get(n) : n, opened, loop: false });
      }
    }
    return out;
  }
  const key = (s, open) => `${s}|${[...open].sort().join(',')}`;
  const startI = start ?? (() => { const sp = spawns.find((o) => o.name === 'entry'); return Math.floor((sp.y - 1) / 16) * W + Math.floor(sp.x / 16); })();
  // 전체 상태 탐색 (서 있는 칸 + 열린 관문들)
  const states = new Map(); const queue = [[startI, new Set()]]; const loops = new Set();
  states.set(key(startI, new Set()), [startI, new Set()]);
  while (queue.length) {
    const [s, open] = queue.shift();
    for (const m of moves(s, open)) {
      if (m.loop) { loops.add(m.at); continue; }
      const o2 = new Set([...open, ...m.opened]);
      const k = key(m.at, o2);
      if (!states.has(k)) { states.set(k, [m.at, o2]); queue.push([m.at, o2]); }
    }
  }
  const goalI = goal ? goal[1] * W + goal[0] : -1;
  const reachedGoal = [...states.values()].some(([s]) => s === goalI);
  // 갇힘 검사: 각 상태에서 (그 관문 상태 그대로) 입구로 돌아갈 수 있는가
  const canReturn = (from, open) => {
    const seen = new Set([from]); const q = [from];
    while (q.length) {
      const s = q.shift(); if (s === startI) return true;
      for (const m of moves(s, open)) if (!m.loop && !seen.has(m.at)) { seen.add(m.at); q.push(m.at); }
    }
    return false;
  };
  const stuck = [];
  const checked = new Set();
  for (const [s, open] of states.values()) {
    const k = key(s, open); if (checked.has(k)) continue; checked.add(k);
    if (!canReturn(s, open)) stuck.push([s % W, (s / W) | 0, [...open].sort().join(',')]);
  }
  return { W, H, states: states.size, reachedGoal, stuck, loops: [...loops].map((i) => [i % W, (i / W) | 0]), xy: (i) => [i % W, (i / W) | 0] };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('solve-spin.mjs')) {
  const id = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'in_gym';
  const goalArg = process.argv.find((a) => a.startsWith('--goal='));
  const goal = goalArg ? goalArg.slice(7).split(',').map(Number) : id === 'in_gym' ? [25, 7] : undefined;
  const map = JSON.parse(readFileSync(new URL(`../../client/public/assets/maps/${id}.json`, import.meta.url), 'utf8'));
  const r = solveSpin(map, { goal });
  console.log(`${id}: 상태 ${r.states}개 · 관장 앞(${goal}) 도착 ${r.reachedGoal ? '가능 ✓' : '불가 ✗'} · 갇히는 곳 ${r.stuck.length}개 · 무한 회전 ${r.loops.length}곳`);
  if (!process.argv.includes('--quiet')) {
    const uniq = [...new Map(r.stuck.map(([x, y, g]) => [`${x},${y}`, [x, y, g]])).values()];
    if (uniq.length) console.log('  갇히는 칸(x,y · 열린 관문):', uniq.slice(0, 40).map(([x, y, g]) => `(${x},${y}${g ? ` · ${g}` : ''})`).join(' '));
    if (r.loops.length) console.log('  무한 회전 시작 칸:', r.loops.slice(0, 20).map(([x, y]) => `(${x},${y})`).join(' '));
  }
  process.exit(r.reachedGoal && !r.stuck.length && !r.loops.length ? 0 : 1);
}
