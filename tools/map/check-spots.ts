// 자리 검사: 맵마다 '사람 · 물건이 놓인 자리'가 이상한지 찾아 표로 보여 줌 (파일은 바꾸지 않음)
//   · 도착 자리: 다른 맵에서 들어올 때 서는 자리가 벽 · 물건 위이거나, 바로 다시 나가는 출구 위인지
//   · 사람: 트레이너 · 주민이 벽 위에 서 있거나, 말을 걸 수 있는 옆 칸에 걸어서 닿지 않는지
//   · 표지판 등 읽는 물건: 옆 칸에 닿지 않아 읽을 수 없는지
//   · 채집물: 벽 위이거나 닿지 않는지 · 맵 밖에 놓인 것
//   걷기 규칙: 벽 · 물건 막힘, 2.5D 절벽 경계 넘기 금지, 물은 파도타기로 갈 수 있다고 봄, 체육관 관문 · 퍼즐 · 비전 기술 장애물은 열린 것으로 봄, 맵 안 워프 패드는 순간이동
//   실행: npx tsx tools/map/check-spots.ts [맵id]
import { readFileSync, readdirSync } from 'node:fs';
import { MapInfo, prop, type TiledMap, type TiledObject } from '../../shared/sim/MapInfo';

const DIR = new URL('../../client/public/assets/maps/', import.meta.url);
const ids = readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, ''));
const only = process.argv[2];
const raw: Record<string, TiledMap> = Object.fromEntries(ids.map((id) => [id, JSON.parse(readFileSync(new URL(`${id}.json`, DIR), 'utf8'))]));
const info: Record<string, MapInfo> = Object.fromEntries(ids.map((id) => [id, new MapInfo(raw[id])]));
const T = 16;
// 비전 기술 장애물(덩굴 · 금 간 바위 · 암벽)은 치운 것으로 봄 (check-paths 와 같음)
const SKILL = new Set(['vine', 'crack_rock', 'climb_wall', 'cracked_wall']);   // cracked_wall: 교도소 곡괭이로 부수는 벽
const cellOf = (o: { x: number; y: number }) => [Math.floor(o.x / T), Math.floor((o.y - 1) / T)] as const;

// 다른 맵에서 이 맵으로 들어오는 도착 자리 이름
const arrivals: Record<string, Set<string>> = {};
for (const id of ids) for (const w of info[id].warps) (arrivals[w.to] ??= new Set()).add(w.spawn);

type Row = { map: string; kind: string; what: string; at: string };
const rows: Row[] = [];
for (const id of ids) {
  if (only && id !== only) continue;
  const m = info[id], W = m.width, H = m.height;
  const objs = raw[id].layers.find((l) => l.name === 'Objects')?.objects ?? [];
  const spawns = m.spawnList;
  // 퍼즐 관문 칸은 열린 것으로
  const gate = new Set<number>();
  for (const o of objs) if (o.type === 'gate_bar' || SKILL.has(o.type)) {
    const cx = Number(prop(o, 'cellX', 0)), cy = Number(prop(o, 'cellY', 0)), cw = Number(prop(o, 'cellW', 1)), ch = Number(prop(o, 'cellH', 1));
    for (let y = cy - ch + 1; y <= cy; y++) for (let x = cx; x < cx + cw; x++) gate.add(y * W + x);
  }
  const free = (x: number, y: number) => m.inBounds(x, y) && (gate.has(y * W + x) || !m.isBlocked(x, y, true));
  // 시작점: 도착 자리들 + player
  const seeds: [number, number][] = [];
  for (const s of spawns) if (s.name === 'player' || s.name === 'entry' || arrivals[id]?.has(s.name)) seeds.push(cellOf(s) as [number, number]);
  const seen = new Uint8Array(W * H); const q: number[] = [];
  for (const [x, y] of seeds) if (free(x, y) && !seen[y * W + x]) { seen[y * W + x] = 1; q.push(y * W + x); }
  while (q.length) {
    const i = q.shift()!; const x = i % W, y = (i / W) | 0;
    const pad = m.warpPadAt(x, y);
    if (pad) { const j = pad.toY * W + pad.toX; if (m.inBounds(pad.toX, pad.toY) && !seen[j]) { seen[j] = 1; q.push(j); } }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy; if (!free(nx, ny) || !m.canCrossEdge(x, y, nx, ny)) continue;
      const j = ny * W + nx; if (!seen[j]) { seen[j] = 1; q.push(j); }
    }
  }
  const reach = (x: number, y: number) => m.inBounds(x, y) && !!seen[y * W + x];
  const nearReach = (x: number, y: number) => reach(x, y) || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => reach(x + dx, y + dy));
  const add = (kind: string, what: string, x: number, y: number) => rows.push({ map: id, kind, what, at: `${x},${y}` });

  for (const s of spawns) {
    const [x, y] = cellOf(s); const n = String(s.name);
    if (!m.inBounds(x, y)) { add('맵 밖', n, x, y); continue; }
    if (n === 'light' || n === 'windmill_hub') continue;
    const isArrival = n === 'player' || n === 'entry' || arrivals[id]?.has(n);
    if (isArrival) {
      if (!free(x, y)) add('도착 자리가 막힘', n, x, y);
      else { const w = m.warpAt(s.x, s.y - 1); if (w) add('도착하자마자 다시 나가는 출구', `${n} → ${w.to}`, x, y); }
      continue;
    }
    const person = n.startsWith('trainer:') || n.startsWith('wp_') || ['warden', 'yard_guard', 'stella', 'chicken', 'duck'].includes(n);
    if (person) {
      if (!free(x, y)) add('사람이 벽 · 물건 위', n, x, y);
      else if (!nearReach(x, y)) add('말을 걸 수 없는 사람', n, x, y);
    } else if (n === 'forage') {
      // 서버(forageSpot)가 막힌 자리의 채집물을 바로 옆 빈칸으로 옮기므로 그 칸으로 판정
      const open = (a: number, b: number) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => !m.isBlocked(a + dx, b + dy)).length;
      const nb = !m.isBlocked(x, y) ? [x, y] : [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([dx, dy]) => [x + dx, y + dy])
        .filter(([a, b]) => !m.isBlocked(a, b)).reduce<number[] | undefined>((best, c) => (!best || open(c[0], c[1]) > open(best[0], best[1]) ? c : best), undefined);
      if (!nb) add('채집물이 벽 · 물건에 갇힘', n, x, y);
      else if (!reach(nb[0], nb[1])) add('닿지 않는 채집물', n, x, y);
    }
  }
  for (const o of objs as TiledObject[]) {
    if (!o.properties?.some((p) => p.name === 'text')) continue;
    const cx = Number(prop(o, 'cellX', Math.floor(o.x / T))), cy = Number(prop(o, 'cellY', Math.floor(o.y / T)));
    const cw = Number(prop(o, 'cellW', 1));
    let ok = false; for (let x = cx; x < cx + cw; x++) if (nearReach(x, cy) || nearReach(x, cy + 1)) ok = true;
    if (!ok) add('읽을 수 없는 표지판', `${o.type}: ${String(prop(o, 'text', '')).split('\n')[0].slice(0, 24)}`, cx, cy);
  }
}
const by: Record<string, number> = {}; for (const r of rows) by[r.kind] = (by[r.kind] ?? 0) + 1;
console.log(`검사한 맵 ${only ? 1 : ids.length}곳 · 문제 ${rows.length}건`, JSON.stringify(by));
console.log('| 맵 | 종류 | 무엇 | 칸 |\n|---|---|---|---|');
for (const r of rows) console.log(`| ${r.map} | ${r.kind} | ${r.what} | ${r.at} |`);
