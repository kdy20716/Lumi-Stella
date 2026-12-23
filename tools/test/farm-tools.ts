// 망치로 밭 정리 · 물뿌리개 등급별 범위 검증: npx tsx tools/test/farm-tools.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MapInfo, type TiledMap } from '../../shared/sim/MapInfo';
import { FarmSimulation } from '../../shared/sim/FarmSimulation';
import { ITEMS } from '../../shared/data';
import { MAP_IDS, SoilState, type FarmTile, type MapId, type PlayerState } from '../../shared/types';

const MAPS = Object.fromEntries(
  MAP_IDS.map((id) => [id, new MapInfo(JSON.parse(readFileSync(`client/public/assets/maps/${id}.json`, 'utf8')) as TiledMap)]),
) as Record<MapId, MapInfo>;
const log = (m: string) => console.log(`✓ ${m}`);
const sim = new FarmSimulation(MAPS);
sim.time.weather = 'sun' as typeof sim.time.weather;
const inner = sim as unknown as { ensureFarm(id: string): { tiles: Map<string, FarmTile> }; plotOf(id: string, m: MapId): { tiles: Map<string, FarmTile> } };
const TOOLS = ['hammer', 'watering_can', 'watering_can_copper', 'watering_can_iron', 'watering_can_star'];
const join = (id: string) => {
  const p = sim.addPlayer(id, id, 'm1');
  p.flags.push('ch1_home', 'farm_tut_done');
  p.inventory = Array.from({ length: 24 }, (_, i) => ({ slotIndex: i, itemId: TOOLS[i] ?? null, quantity: TOOLS[i] ? 1 : 0 }));
  return p;
};
const CX = 20, CY = 20;
const standAt = (p: PlayerState, x: number, y: number, map: MapId = 'farm', inst = p.id) => { p.map = map; p.inst = inst; p.x = x * 16 + 8; p.y = y * 16 + 12; };
const count = (p: PlayerState, id: string) => p.inventory.reduce((n, s) => n + (s.itemId === id ? s.quantity : 0), 0);

const a = join('owner');
const tiles = inner.ensureFarm(a.id).tiles;
const fill = () => { tiles.clear(); for (let y = CY - 5; y <= CY + 5; y++) for (let x = CX - 5; x <= CX + 5; x++) tiles.set(`${x},${y}`, { x, y, soil: SoilState.Plowed, crop: null }); };
const wet = () => [...tiles.values()].filter((t) => t.soil === SoilState.Watered).map((t) => `${t.x - CX},${t.y - CY}`).sort();
const box = (rx: number, ry: number) => { const o: string[] = []; for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) o.push(`${x},${y}`); return o.sort(); };

// 1. 등급별 범위: 세로로 볼 때와 가로로 볼 때, 내구도 · 기력은 한 번 분만
for (const [slot, vertical, horizontal] of [[1, box(0, 0), box(0, 0)], [2, box(1, 0), box(0, 1)], [3, box(1, 1), box(1, 1)], [4, box(2, 2), box(2, 2)]] as const) {
  const id = TOOLS[slot];
  for (const [dx, dy, want] of [[0, 1, vertical], [0, -1, vertical], [1, 0, horizontal], [-1, 0, horizontal]] as const) {
    fill(); standAt(a, CX + dx, CY + dy);
    const dur = a.inventory[slot].dur ?? ITEMS[id].durability!, energy = a.energy;
    assert.equal(sim.apply(a.id, { kind: 'useTool', slot, tx: CX, ty: CY }).ok, true);
    assert.deepEqual(wet(), want, `${ITEMS[id].name} 범위 (${dx},${dy})`);
    assert.equal(a.inventory[slot].dur, dur - 1, '내구도 1 소모');
    assert.equal(energy - a.energy, 1, '기력 1 소모');
    assert.equal(sim.apply(a.id, { kind: 'useTool', slot, tx: CX, ty: CY }).ok, false, '이미 다 젖었으면 소모 없이 실패');
    assert.equal(a.inventory[slot].dur, dur - 1);
  }
}
log('물뿌리개 1×1 · 1×3 · 3×3 · 5×5, 한 번에 내구도 1 · 기력 1');

// 2. 밭이 아닌 칸은 건너뛰고, 가운데가 젖어 있어도 둘레가 말랐으면 적심
fill(); standAt(a, CX, CY + 1);
tiles.delete(`${CX + 1},${CY}`); tiles.get(`${CX},${CY}`)!.soil = SoilState.Watered;
assert.equal(sim.apply(a.id, { kind: 'useTool', slot: 3, tx: CX, ty: CY }).ok, true);
assert.equal(wet().length, 8); assert.ok(!tiles.has(`${CX + 1},${CY}`), '안 간 땅에 밭이 생기지 않음');
assert.equal(sim.apply(a.id, { kind: 'useTool', slot: 4, tx: CX, ty: CY - 4 }).reason, 'far', '먼 칸은 여전히 못 씀');
log('빈 땅은 건너뜀 · 사거리 그대로');

// 3. 망치: 자라는 작물 → 풀 섬유 + 빈 밭 → 풀밭
const hit = (p: PlayerState) => sim.apply(p.id, { kind: 'hammer', tx: CX, ty: CY });
const tile = () => tiles.get(`${CX},${CY}`);
fill(); tile()!.crop = { id: 'tomato', stage: 4, daysInStage: 0 };
assert.equal(hit(a).reason, 'crop-ready'); assert.ok(tile()!.crop, '다 자란 작물은 보호');
tile()!.crop = { id: 'tomato', stage: 3, daysInStage: 0, regrowing: true };
assert.deepEqual([hit(a).reason, tile()!.crop, count(a, 'fiber')], ['crop', null, 1]);
assert.deepEqual([hit(a).reason, tile(), count(a, 'fiber')], ['soil', undefined, 1]);
assert.equal(hit(a).ok, false, '풀밭에는 더 할 일이 없음');
log('망치: 작물 제거(풀 섬유 1) → 빈 밭 → 풀밭, 다 자란 작물 보호');

// 4. 가방이 가득 차도 작물은 치워짐
fill(); tile()!.crop = { id: 'parsnip', stage: 1, daysInStage: 0 };
const keep = a.inventory.map((s) => ({ ...s }));
a.inventory.forEach((s) => { if (!s.itemId || s.itemId === 'fiber') { s.itemId = 'hoe'; s.quantity = 1; } });
assert.equal(hit(a).ok, true); assert.equal(tile()!.crop, null);
a.inventory = keep;
log('가방이 가득 차도 작물은 치울 수 있음');

// 5. 놀러 온 친구는 남의 밭을 못 치움
const b = join('guest'); standAt(b, CX, CY + 1, 'farm', a.id);
tile()!.crop = { id: 'parsnip', stage: 1, daysInStage: 0 };
assert.equal(hit(b).reason, 'not-owner'); assert.ok(tile()!.crop);
tile()!.crop = null; assert.equal(hit(b).ok, false); assert.ok(tile());
log('친구 농장의 작물 · 밭은 못 치움');

// 6. 마을 텃밭: 내 텃밭은 치워지고, 같은 좌표의 집 농장 설치물은 건드리지 않음
const town: MapId = 'town';   // 지금 지도에는 마을 텃밭이 없어서 테스트용으로 하나 만듦
if (!MAPS[town].farmZones.length) MAPS[town].farmZones.push({ ...MAPS.farm.farmZones[0], x: CX - 2, y: CY - 2, w: 5, h: 5 });
const farm = inner.ensureFarm(a.id) as unknown as { placed: Map<string, unknown> };
farm.placed.set('x', { id: 'x', type: 'fence', item: 'fence_wood', x: CX, y: CY, by: a.id });
const plot = inner.plotOf(a.id, town).tiles;
plot.set(`${CX},${CY}`, { x: CX, y: CY, soil: SoilState.Plowed, crop: { id: 'parsnip', stage: 1, daysInStage: 0 } });
standAt(a, CX, CY + 1, town);
assert.equal(hit(a).reason, 'crop'); assert.equal(hit(a).reason, 'soil'); assert.ok(!plot.size); assert.ok(farm.placed.has('x'));
standAt(a, CX, CY + 1);
assert.equal(hit(a).ok, true); assert.ok(!farm.placed.has('x')); assert.equal(count(a, 'fence_wood'), 1);
log('마을 텃밭 정리 · 기존 설치물 부수기 그대로');
console.log('\n🎉 농사 도구 검증 통과');
process.exit(0);
