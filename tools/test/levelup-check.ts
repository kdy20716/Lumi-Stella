// 레벨업 검사: 모든 루미가 배우는 기술 표대로 기술을 배우는지 · 진화 레벨에서 진화하는지
//   실행: npx tsx tools/test/levelup-check.ts
//   두 길을 모두 봄 — ① 배틀 경험치(grantMemberExp) ② 별빛 사탕(useCandy)
import { readFileSync } from 'node:fs';
import { BattleEngine, makeCreature, movesAt } from '../../shared/sim/Battle';
import { FarmSimulation } from '../../shared/sim/FarmSimulation';
import { MapInfo, type TiledMap } from '../../shared/sim/MapInfo';
import { SPECIES } from '../../shared/data';
import { MAP_IDS, type MapId, type PlayerState, type CreatureInst } from '../../shared/types';
import { expToNext } from '../../shared/sim/Battle';

const MAPS = Object.fromEntries(MAP_IDS.map((id) => [id, new MapInfo(JSON.parse(readFileSync(`client/public/assets/maps/${id}.json`, 'utf8')) as TiledMap)])) as Record<MapId, MapInfo>;
const sim = new FarmSimulation(MAPS);
const p = sim.addPlayer('tester_lv', '레벨검사', 'm1') as PlayerState;
const engine = (sim as unknown as { engine: BattleEngine }).engine;
const rng = () => 0.5;
const problems: string[] = [];
let learnChecks = 0, evoChecks = 0;

/** 배틀 경험치로 한 레벨 올리기 */
function battleLevelUp(c: CreatureInst) {
  const st = { myIdx: 0, participants: new Set([c.uid]) } as unknown as Parameters<BattleEngine['grantMemberExp']>[1];
  p.party = [c];
  (engine as unknown as { grantMemberExp: (...a: unknown[]) => void }).grantMemberExp(p, st, c, expToNext(c.level) - c.exp, { stat: 'hp', amount: 0 }, []);
}
/** 별빛 사탕으로 한 레벨 올리기 */
function candyLevelUp(c: CreatureInst) {
  p.party = [c];
  sim.addItem(p, 'star_candy', 1);
  (sim as unknown as { useCandy: (p: PlayerState, i: number) => unknown }).useCandy(p, 0);
}

for (const [way, up] of [['배틀 경험치', battleLevelUp], ['별빛 사탕', candyLevelUp]] as const) {
  for (const sp of Object.values(SPECIES)) {
    // ① 기술: 표에 있는 (레벨 ≥ 2) 기술마다, 바로 앞 레벨에서 한 단계 올려 배우는지
    for (const [lv, mv] of sp.learnset) {
      if (lv < 2) continue;
      const c = makeCreature(sp.id, lv - 1, rng);
      if (c.moves.includes(mv)) continue;   // 이미 아는 기술 (같은 기술을 앞서 배움)
      up(c);
      learnChecks++;
      // 그 레벨에 진화했으면 진화 전 종의 표 기준으로 배웠어야 함
      if (!c.moves.includes(mv)) problems.push(`[${way}] ${sp.id} ${sp.name}: Lv.${lv} 에 ${mv} 를 못 배움 (기술 ${c.moves.join(',')})`);
    }
    // ② 진화: 진화 레벨 바로 전에서 한 레벨 올리면 진화하는지
    const evo = sp.evolves;
    if (evo) {
      if (!SPECIES[evo.to]) { problems.push(`${sp.id}: 진화 대상 ${evo.to} 가 없음`); continue; }
      const c = makeCreature(sp.id, evo.level - 1, rng);
      up(c);
      evoChecks++;
      if (c.species !== evo.to) problems.push(`[${way}] ${sp.id} ${sp.name}: Lv.${evo.level} 에 ${evo.to} 로 진화하지 않음 (지금 ${c.species} Lv.${c.level})`);
      // 진화한 모습의 표에서 진화 레벨에 배우는 기술도 받았는지
      for (const [lv, mv] of SPECIES[evo.to].learnset) if (lv === evo.level && !c.moves.includes(mv)) problems.push(`[${way}] ${sp.id}→${evo.to}: 진화하면서 Lv.${lv} 기술 ${mv} 를 못 받음`);
    }
  }
}
// ③ 진화 레벨이 이상한 곳 (진화 전보다 낮은 레벨에서 진화하는 등)
for (const sp of Object.values(SPECIES)) {
  const evo = sp.evolves; if (!evo) continue;
  const next = SPECIES[evo.to]?.evolves;
  if (next && next.level <= evo.level) problems.push(`${sp.id}→${evo.to}→${next.to}: 2단 진화 레벨(${next.level})이 1단(${evo.level})보다 낮음`);
}
void movesAt;
console.log(`검사: 기술 습득 ${learnChecks}번 · 진화 ${evoChecks}번`);
if (problems.length) {
  const kinds: Record<string, string[]> = {};
  for (const s of problems) (kinds[/진화하면서/.test(s) ? '진화 때 받을 기술' : /진화하지 않음/.test(s) ? '진화 안 됨' : /못 배움/.test(s) ? '레벨업 기술' : '기타'] ??= []).push(s);
  console.log(`문제 ${problems.length}개`);
  for (const [k, list] of Object.entries(kinds)) { console.log(`- ${k}: ${list.length}개`); for (const s of list.slice(0, 8)) console.log('   ✗ ' + s); }
  process.exitCode = 1;
}
else console.log('✓ 모든 루미가 레벨업 때 기술을 배우고, 진화 레벨에서 진화함');
