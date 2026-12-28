#!/usr/bin/env node
// 맵 생성기 → Tiled 호환 JSON (client/public/assets/maps/*.json) + 지방 데이터 (shared/data/region.json)
// Tiled 에디터로 열어서 수정 가능 (단, 다시 생성하면 덮어씀)
//   실행: npm run gen:map
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readdirSync, readFileSync, unlinkSync } from 'node:fs';
import { buildFarm } from './farm.mjs';
import { buildTown } from './town.mjs';
import { buildRoute1 } from './route1.mjs';
import { buildWindvale } from './windvale.mjs';
import { buildInterior, INTERIOR_IDS } from './interiors.mjs';
import { buildRegion } from './gen-world.mjs';
import { buildSolarisRegion, SOLARIS_TREES } from './gen-solaris.mjs';
import { ROOMS } from '../art/interior.mjs';
import { pos } from './region-graph.mjs';
import { buildLayouts } from './build-layout.mjs';
import { writeSafe } from './lib.mjs';
import { expandTown, sealTown, furnishTown, fillNature, mineCamp } from './town-post.mjs';
import { TREES } from './gen-world.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIR = join(HERE, '../../client/public/assets/maps');
const quiet = process.argv.includes('--quiet');
const log = console.log;
if (quiet) console.log = () => {};

/** 마을 넓히기 배율 (가로 · 세로 각각): √2 → 면적 2배. 첫 마을(별빛 마을)은 그대로 두고 봉인만 */
const TOWN_SCALE = Math.SQRT2;
const biomeOf = (b) => String(b.props.find((p) => p.name === 'biome')?.value ?? 'meadow');
const ALL_TREES = { ...TREES, ...SOLARIS_TREES };
const treesOf = (b) => (ALL_TREES[biomeOf(b)] ?? TREES.meadow).filter((t) => t !== 'dead_tree' || biomeOf(b) !== 'meadow');
/** 마을 후처리: 넓히기(첫 마을 제외) → 테두리 숲 · 투명 벽 */
function townPost(b, { expand = true, urban = false } = {}) {
  const trees = urban ? ['oak'] : treesOf(b);
  if (expand) {
    const fresh = expandTown(b, { fx: TOWN_SCALE, fy: TOWN_SCALE, trees, urban, nature: false });
    // 넓어진 땅: 이웃집 · 장터 · 가로등 · 주민 → 남은 곳에 나무 · 덤불 · 꽃
    if (!urban) { const n = fresh.reduce((a, v) => a + v, 0); furnishTown(b, fresh, { biome: biomeOf(b), maxHouses: Math.min(18, Math.round(n / 110)) }); fillNature(b, fresh, trees); }
  }
  sealTown(b, { trees, urban });
}

// 옛 생성물 정리 (지워진 맵이 남지 않게)
for (const f of readdirSync(DIR)) if (f.endsWith('.json')) unlinkSync(join(DIR, f));

buildFarm().write(join(DIR, 'farm.json'));
{ const t = buildTown(); townPost(t, { expand: false }); t.write(join(DIR, 'town.json')); }
buildRoute1().write(join(DIR, 'route1.json'));
{ const w = buildWindvale(); w.props.push({ name: 'biome', type: 'string', value: 'meadow' }); townPost(w); w.props.pop(); w.write(join(DIR, 'windvale.json')); }
for (const id of INTERIOR_IDS) buildInterior(id).write(join(DIR, `${id}.json`));

const { builders, data } = buildRegion();
// 솔라리스 신대륙(Lv.60~150) 맵 생성 및 route5 남쪽 해안 Lv.60+ 선착장 증설 (본토 RNG 불변!)
const solarisBuilders = buildSolarisRegion(builders, data);
const allBuilders = [...builders, ...solarisBuilders];
/** 걸어서 닿지 않는 보물은 뺌 (나무 · 절벽에 갇힌 자리) */
function pruneLoot(b) {
  const W = b.W, H = b.H, P = (o, k) => o.properties.find((p) => p.name === k)?.value;
  const surfOnly = b.props.some((p) => p.name === 'surfOnly' && String(p.value) === 'true');
  const pass = new Set(); for (const o of b.objects) if (P(o, 'skill') || ['glint', 'tuft', 'tallgrass', 'stairs_up', 'cave_hole', 'portal', 'sea_current'].includes(o.type)) pass.add(P(o, 'cellY') * W + P(o, 'cellX'));
  const blocked = (x, y) => x < 0 || y < 0 || x >= W || y >= H || ((b.blocked[y][x] || (!surfOnly && b.terrain[y][x] === 2 && !b.bridge[y * W + x])) && !pass.has(y * W + x));
  const st = b.spawns.find((q) => q.name === 'player') ?? b.spawns[0]; if (!st) return;
  const seen = new Uint8Array(W * H), q = [[Math.floor(st.x / 16), Math.floor(st.y / 16)]];
  while (q.length) { const [x, y] = q.pop(); if (blocked(x, y) || seen[y * W + x]) continue; seen[y * W + x] = 1; q.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
  b.objects = b.objects.filter((o) => { if (P(o, 'interact') !== 'loot') return true; const cx = P(o, 'cellX'), cy = P(o, 'cellY'); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (seen[(cy + dy) * W + cx + dx]) return true; b.blocked[cy][cx] = false; return false; });
}
for (const b of allBuilders) { if (data.maps[b.name]?.kind === 'town') townPost(b); if (b.name === 'underground') mineCamp(b); pruneLoot(b); b.write(join(DIR, `${b.name}.json`)); }
// 텍스트 레이아웃으로 직접 설계한 맵(tools/map/layouts)이 생성 맵을 덮어씀
const parts = await buildLayouts(DIR, undefined, (b) => townPost(b, { urban: true, expand: !b.noExpand }));
// 큰 도시를 나눈 구역 맵: 원래 도시로 오던 도로 출구 중, 도착 지점(from_xxx)이 구역 맵 쪽에 있으면 목적지를 구역 맵으로 바꿈
{
  const spawnsOf = (id) => { const j = JSON.parse(readFileSync(join(DIR, `${id}.json`), 'utf8')); return new Set(j.layers.flatMap((l) => l.objects ?? []).filter((o) => o.type === 'spawn').map((o) => o.name)); };
  const byParent = {};
  for (const p of parts) (byParent[p.parent] ??= []).push({ id: p.id, spawns: spawnsOf(p.id) });
  for (const f of readdirSync(DIR)) {
    if (!f.endsWith('.json')) continue;
    const path = join(DIR, f), j = JSON.parse(readFileSync(path, 'utf8'));
    let changed = false;
    for (const o of j.layers.flatMap((l) => l.objects ?? [])) {
      if (o.type !== 'warp') continue;
      const to = o.properties?.find((q) => q.name === 'to'), sp = o.properties?.find((q) => q.name === 'spawn');
      const subs = to && byParent[to.value]; if (!subs || !sp) continue;
      if (spawnsOf(to.value).has(sp.value)) continue;
      const hit = subs.find((s) => s.spawns.has(sp.value) && s.id !== f.slice(0, -5));
      if (hit) { to.value = hit.id; o.name = `to_${hit.id}`; changed = true; }
    }
    if (changed) writeSafe(path, JSON.stringify(j));
  }
}

// 맵 목록 · 메타 (이름 / 종류 / 휴대폰 지도 좌표)
const meta = {
  farm: { name: '별빛 농장', kind: 'farm', biome: 'meadow', x: pos.farm[0], y: pos.farm[1], tier: 1 },
  ...data.maps,
};
meta.town = { ...meta.town, name: '별빛 마을' };
meta.route1 = { ...meta.route1, name: '1번 도로 · 산들길 (1/2)' };
for (const id of INTERIOR_IDS) meta[id] = { ...(meta[id] ?? { kind: 'room', biome: 'room', x: 0, y: 0, tier: 1 }), name: meta[id]?.name ?? ROOMS[id].name, interior: true };
for (const p of parts) {
  const base = meta[p.parent];
  meta[p.id] = { ...base, name: p.title, kind: 'area', parent: p.parent, x: base.x + p.dx, y: base.y + p.dy };
}
const outdoor = ['farm', 'town', 'route1', 'windvale', ...allBuilders.map((b) => b.name), ...parts.map((p) => p.id)];
const ids = [...outdoor, ...INTERIOR_IDS];
for (const id of Object.keys(meta)) if (!ids.includes(id)) delete meta[id];

// 맵 사이 연결 (휴대폰 모험 수첩의 "가는 길" 안내용): 워프 · 바깥 맵으로 이어지는 문(동굴 · 탑 입구 등)
const links = {};
for (const id of outdoor) {
  const j = JSON.parse(readFileSync(join(DIR, `${id}.json`), 'utf8'));
  const to = new Set();
  for (const layer of j.layers ?? []) for (const o of layer.objects ?? []) {
    const P = (k) => o.properties?.find((p) => p.name === k)?.value;
    const t = o.type === 'warp' ? P('to') : P('interior');
    if (t && t !== id && outdoor.includes(t)) to.add(t);
  }
  links[id] = [...to];
}
for (const [a, tos] of Object.entries(links)) for (const b of tos) if (links[b] && !links[b].includes(a)) links[b].push(a);

const region = { ids, interior: INTERIOR_IDS, maps: meta, links, grass: data.grass, fish: data.fish, forage: data.forage, trainers: data.trainers, npcs: data.npcs, hands: data.hands };
writeSafe(join(HERE, '../../shared/data/region.json'), JSON.stringify(region));
console.log = log;
console.log(`✔ 맵 ${ids.length}개 (바깥 ${outdoor.length} · 실내 ${INTERIOR_IDS.length}) · 트레이너 ${Object.keys(data.trainers).length} · 주민 ${Object.keys(data.npcs).length}`);
