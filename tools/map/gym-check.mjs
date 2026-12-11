#!/usr/bin/env node
// 체육관 우회 · 막힘 검사기 — 장치(스위치 · 카드 · 소코반 · 레이저 · 수위 등)는 '풀 수 있다'고 보고,
//   ① 입구에서 관장 앞까지 갈 수 있는가  ② 관문을 하나씩 '안 열린다'고 해도 관장에게 갈 수 있는가(= 우회로가 있는가)
//   게임과 같은 규칙: 벽 · 구덩이(pit) 막힘 · 워프 패드 순간이동 · 화살표/얼음 미끄럼 · 레일 레버로 화살표 방향 바뀜 · 수위별 다리
//   실행: node tools/map/gym-check.mjs [맵id ...]   (생략하면 8개 체육관 전부)
import { readFileSync } from 'node:fs';

export function checkGym(map) {
  const W = map.width, H = map.height; const P = (o, k) => o.properties?.find((p) => p.name === k)?.value;
  const col = map.layers.find((l) => l.name.toLowerCase() === 'collision')?.data ?? [];
  const solid = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) if (col[i]) solid[i] = 1;
  const gateAt = new Map(), trig = new Map(), warp = new Map(), arrow = new Map(), ice = new Set(), stop = new Set(), bridge = new Map(), wsw = new Map();
  const objs = map.layers.find((l) => l.name === 'Objects')?.objects ?? [];
  const addTrig = (g, i) => { if (!trig.has(g)) trig.set(g, []); trig.get(g).push(i); };
  for (const o of objs) {
    const cx = P(o, 'cellX'), cy = P(o, 'cellY'), w = P(o, 'cellW') ?? 1, h = P(o, 'cellH') ?? 1; if (cx == null) continue;
    const g = P(o, 'gateId') == null ? null : String(P(o, 'gateId'));
    for (let y = cy - h + 1; y <= cy; y++) for (let x = cx; x < cx + w; x++) {
      const i = y * W + x;
      if (o.type === 'pit') solid[i] = 1;
      else if (o.type === 'gate_bar') gateAt.set(i, g);
      else if (o.type === 'warp_pad') warp.set(i, Number(P(o, 'toY')) * W + Number(P(o, 'toX')));
      else if (o.type === 'arrow_pad') arrow.set(i, { dir: P(o, 'dir'), alt: P(o, 'altDir'), steps: Number(P(o, 'steps') ?? 3), spin: !!P(o, 'spin'), rg: P(o, 'railGroup') });
      else if (o.type === 'ice_tile') ice.add(i); else if (o.type === 'stop_tile') stop.add(i);
      else if (o.type === 'water_bridge') bridge.set(i, Number(P(o, 'reqLevel') ?? 0));
      else if (o.type === 'water_switch') wsw.set(i, Number(P(o, 'level')));
      else if (o.type === 'laser_src' || o.type === 'laser_dst' || o.type === 'push_block' || o.type === 'snowball') solid[i] = 1;
      if (g != null && !['gate_bar', 'push_block', 'laser_src', 'laser_dst'].includes(o.type)) addTrig(g, i);
    }
  }
  // 레이저 · 밀기 블록은 옆 칸에 서면 '풀 수 있음'
  for (const o of objs) {
    const g = P(o, 'gateId'); if (g == null || !['laser_src', 'laser_dst', 'push_block'].includes(o.type)) continue;
    const cx = P(o, 'cellX'), cy = P(o, 'cellY');
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const i = (cy + dy) * W + cx + dx; if (!solid[i]) addTrig(String(g), i); }
  }
  const sp = map.layers.find((l) => l.name === 'Spawns')?.objects ?? [];
  const L = sp.find((o) => String(o.name).startsWith('trainer:leader')) ?? sp.find((o) => o.name === 'trainer:sena');
  const goal = (Math.floor(L.y / 16) + 2) * W + Math.floor(L.x / 16);
  const ent = sp.find((o) => o.name === 'entry') ?? sp.find((o) => o.name === 'player');
  let start = Math.floor(ent.y / 16) * W + Math.floor(ent.x / 16); if (solid[start]) start -= W;
  const DV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const anyOne = (g) => objs.some((o) => String(P(o, 'gateId')) === g && ['switch_btn', 'rail_switch', 'prism', 'laser_src', 'laser_dst'].includes(o.type));
  function run(disabled) {
    const open = new Set(), wl = new Set([0]); let changed = true, seen;
    while (changed) {
      changed = false; seen = new Set([start]); const q = [start];
      const free = (i) => { if (i < 0 || i >= W * H) return false; if (gateAt.has(i)) return open.has(gateAt.get(i)); if (bridge.has(i)) return wl.has(bridge.get(i)); return !solid[i]; };
      const dirOf = (a) => (a.rg && open.has(String(a.rg)) && a.alt ? a.alt : a.dir);
      while (q.length) {
        const i = q.shift();
        if (wsw.has(i) && !wl.has(wsw.get(i))) { wl.add(wsw.get(i)); changed = true; }
        const x = i % W, y = (i / W) | 0;
        for (const d of Object.keys(DV)) {
          const [dx, dy] = DV[d]; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const j = ny * W + nx; if (!free(j)) continue;
          let cur = j, dir = d, left = 0, mode = null, guard = 0; const a = arrow.get(j);
          if (a) { mode = 'arrow'; dir = dirOf(a); left = a.spin ? 1e9 : a.steps; } else if (ice.has(j)) { mode = 'ice'; left = 1e9; }
          while (mode && guard++ < 999) {
            const [ex, ey] = DV[dir]; const k = cur + ey * W + ex; if (!free(k)) break;
            cur = k; left--; if (stop.has(cur)) break;
            const b = arrow.get(cur); if (b) { dir = dirOf(b); left = b.spin ? 1e9 : b.steps; }
            if (mode === 'ice' && !ice.has(cur) && !arrow.has(cur)) break;
            if (left <= 0) break;
          }
          const to = warp.has(cur) ? warp.get(cur) : cur;
          if (!seen.has(to)) { seen.add(to); q.push(to); }
        }
      }
      for (const [g, cells] of trig) {
        if (open.has(g) || g === disabled) continue;
        if (anyOne(g) ? cells.some((c) => seen.has(c)) : cells.every((c) => seen.has(c))) { open.add(g); changed = true; }
      }
    }
    return seen.has(goal);
  }
  const reach = run(null);
  const bypass = [...new Set(gateAt.values())].filter((g) => run(g));
  return { reach, bypass };
}

export const GYM_MAPS = ['in_gym', 'gym_harbor', 'gym_maple', 'gym_forge', 'gym_ember', 'gym_lumina', 'gym_frost', 'gym_summit'];

if (process.argv[1]?.endsWith('gym-check.mjs')) {
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : GYM_MAPS;
  let bad = 0;
  for (const id of ids) {
    const map = JSON.parse(readFileSync(new URL(`../../client/public/assets/maps/${id}.json`, import.meta.url), 'utf8'));
    const r = checkGym(map);
    const ok = r.reach && !r.bypass.length; if (!ok) bad++;
    console.log(`${ok ? '✓' : '✗'} ${id}: 관장까지 ${r.reach ? '갈 수 있음' : '못 감'}${r.bypass.length ? ` · 우회되는 관문 ${r.bypass.join(', ')}` : ''}`);
  }
  process.exit(bad ? 1 : 0);
}
