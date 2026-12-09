// 이상한 값 퍼징: 모든 액션에 NaN · 음수 · 거대값 · 문자열 · 객체 등을 넣어도
// 골드 · 캐쉬 · 가방 · 아이템 · 루미 · 위치가 망가지지 않는지 검사 (npx tsx tools/test/fuzz-actions.ts)
import { readFileSync } from 'node:fs';
import { MapInfo, type TiledMap } from '../../shared/sim/MapInfo';
import { FarmSimulation } from '../../shared/sim/FarmSimulation';
import { makeCreature } from '../../shared/sim/Battle';
import { MAP_IDS, type MapId } from '../../shared/types';
import { STORY } from '../../shared/story';
import { ITEMS } from '../../shared/data';

const MAPS = Object.fromEntries(
  MAP_IDS.map((id) => [id, new MapInfo(JSON.parse(readFileSync(`client/public/assets/maps/${id}.json`, 'utf8')) as TiledMap)]),
) as Record<MapId, MapInfo>;

const typesSrc = readFileSync('shared/types.ts', 'utf8');
const KINDS = [...typesSrc.matchAll(/\|\s*\{\s*kind:\s*'(\w+)'/g)].map((m) => m[1]).filter((k) => k !== 'debugDay');
const FIELDS = ['slot', 'tx', 'ty', 'objectId', 'shop', 'itemId', 'qty', 'npc', 'map', 'at', 'id', 'answer', 'trainerId', 'species',
  'index', 'game', 'bet', 'pick', 'step', 'recipe', 'times', 'look', 'name', 'productId', 'orderId', 'partyIndex', 'boxIndex', 'a', 'b',
  'level', 'dx', 'dy', 'toX', 'toY', 'to', 'gateId', 'group', 'quest', 'sub', 'where', 'targetStat', 'moveId', 'replaceSlot', 'off',
  'resource', 'out', 'key', 'category', 'giftId', 'milestoneId', 'on', 'force', 'reason', 'provider', 'useCash', 'from'];
const WEIRD: unknown[] = [...Object.keys(ITEMS).slice(0, 40), NaN, Infinity, -Infinity, -1, -5, -1e9, 1e9, 1e300, 0.5, 2.5, 0, 1, 3, '1', '-3', '', 'x', '__proto__',
  'constructor', null, undefined, {}, [], [1], true, 'party', 'box', 'seed_turnip', 'potion', 'lumiball', 'mart', 'farm', 'town'];

let seed = 12345;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)];

const sim = new FarmSimulation(MAPS);
const p = sim.addPlayer('fuzz', '퍼저', 'm1');
sim.apply(p.id, { kind: 'chooseStarter', species: 'saerok' });
p.story = STORY.DONE;
const ITEM_IDS = Object.keys(ITEMS);
const restock = () => {
  p.inventory.forEach((s, i) => { const id = ITEM_IDS[(i * 7) % ITEM_IDS.length]; s.itemId = id; s.quantity = 5; delete s.dur; });
  for (const id of ['lumiball', 'potion', 'super_potion', 'return_wing']) p.bag[id] = 5;
  if (p.party.length < 3) p.party.push(makeCreature('saerok', 20), makeCreature('chalang', 20), makeCreature('morak', 20));
  if (p.box.length < 3) p.box.push(makeCreature('saerok', 10), makeCreature('morak', 10));
};
restock();
let ok = 0;
const isInt = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && Number.isInteger(n);
const problems = new Map<string, string>();
const thrown = new Map<string, string>();

function check(tag: string) {
  const bad: string[] = [];
  if (!isInt(p.gold) || p.gold < 0) bad.push(`gold=${p.gold}`);
  const cash = (p as unknown as { cash?: number }).cash;
  if (cash !== undefined && (!isInt(cash) || cash < 0)) bad.push(`cash=${cash}`);
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) bad.push(`pos=${p.x},${p.y}`);
  for (const s of p.inventory) if (s && s.itemId != null && (!isInt(s.quantity) || s.quantity <= 0 || typeof s.itemId !== "string")) bad.push(`inv=${JSON.stringify(s)}`);
  for (const [k, v] of Object.entries(p.bag ?? {})) if (!isInt(v) || v < 0) bad.push(`bag.${k}=${v}`);
  for (const c of [...p.party, ...p.box]) {
    if (!c || typeof c !== 'object') { bad.push(`creature=${JSON.stringify(c)}`); continue; }
    const cc = c as unknown as Record<string, unknown>;
    for (const f of ['hp', 'level', 'exp']) if (cc[f] !== undefined && (!isInt(cc[f]) || (cc[f] as number) < 0)) bad.push(`lumi.${f}=${cc[f]}`);
  }
  if (p.party.length > 6) bad.push(`party=${p.party.length}`);
  if (bad.length && !problems.has(tag)) problems.set(tag, bad.slice(0, 3).join(' '));
  return bad.length > 0;
}

const N = Number(process.env.FUZZ_N ?? 40000);
for (let i = 0; i < N; i++) {
  p.gold = 5000; (p as unknown as { cash?: number }).cash = 5000;
  const kind = pick(KINDS);
  const a: Record<string, unknown> = { kind };
  const nf = 1 + Math.floor(rnd() * 4);
  for (let j = 0; j < nf; j++) a[pick(FIELDS)] = pick(WEIRD);
  const snap = JSON.stringify({ inv: p.inventory, bag: p.bag, party: p.party.length });
  if (i % 500 === 0) restock();
  try { const r = sim.apply('fuzz', a as never) as { ok?: boolean }; if (r?.ok) ok++; }
  catch (e) { const k = `${kind}`; if (!thrown.has(k)) thrown.set(k, `${(e as Error).message} ← ${JSON.stringify(a)}`); }
  if (check(kind)) {
    const tag = kind;
    if (!problems.has(tag + '#a')) problems.set(tag + '#a', JSON.stringify(a, (_k, v) => (typeof v === 'number' && !Number.isFinite(v) ? String(v) : v)));
    // 다음 반복이 계속 실패로 물들지 않게 되돌림
    const s = JSON.parse(snap) as { inv: typeof p.inventory; bag: typeof p.bag };
    p.inventory = s.inv; p.bag = s.bag;
    p.x = Number.isFinite(p.x) ? p.x : 100; p.y = Number.isFinite(p.y) ? p.y : 100;
    p.party = p.party.filter((c) => c && typeof c === 'object').slice(0, 6);
  }
}

console.log(`퍼징 ${N}회 · 액션 ${KINDS.length}종 · 성공 처리 ${ok}회 · 파티 ${p.party.length} 보관함 ${p.box.length}`);
if (thrown.size) { console.log(`\n[예외 ${thrown.size}종] (서버는 잡아내지만 상태가 반쯤 바뀌었을 수 있음)`); for (const [k, v] of thrown) console.log(`  ${k}: ${v.slice(0, 220)}`); }
if (problems.size) { console.log(`\n[상태 손상 ${problems.size / 2}종]`); for (const [k, v] of problems) console.log(`  ${k}: ${v.slice(0, 240)}`); process.exitCode = 1; }
else console.log('✓ 상태 손상 없음');
