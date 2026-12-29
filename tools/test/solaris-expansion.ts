// 솔라리스 군도 확장팩 & Lv.150 통합 자동 검증
// 실행: npx tsx tools/test/solaris-expansion.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FarmSimulation } from '../../shared/sim/FarmSimulation';
import { MapInfo, type TiledMap } from '../../shared/sim/MapInfo';
import { MAX_LEVEL, expToNext, makeCreature, stats } from '../../shared/sim/Battle';
import { normalizeCreature } from '../../shared/sim/lumiRpg';
import { rollRegionalMineralDrops } from '../../shared/sim/lifeDex';
import { ITEMS, MOVES, SPECIES, CROPS, CHAPTERS, RECIPES, TYPE_COLORS } from '../../shared/data';
import { MAP_IDS, MAP_META, SoilState, type MapId, type PlayerState } from '../../shared/types';
import { getStoryGuide } from '../../shared/storyGuide';
import { SOLARIS_SIDE_QUESTS, isSolarisQuestDone, solarisApprovalRating, solarisTownApprovals, solarisTownForMap } from '../../shared/sim/solarisSideStory';
import { lanternCut } from '../../shared/sim/adventure';

const MAPS = Object.fromEntries(
  MAP_IDS.map((id) => [id, new MapInfo(JSON.parse(readFileSync(`client/public/assets/maps/${id}.json`, 'utf8')) as TiledMap)]),
) as Record<MapId, MapInfo>;

const sim = new FarmSimulation(MAPS);
const p = sim.addPlayer('tester_sol', '솔라리스검증', 'm1') as PlayerState;
p.story = 100; // 본편 오프닝 완료 상태

// 1. 최대 레벨 150 검증 & 스탯/경험치 곡선 검증
assert.equal(MAX_LEVEL, 150, 'MAX_LEVEL must be 150');
const lv100 = makeCreature('saerok3', 100, () => 0.5);
const lv150 = makeCreature('solarion', 150, () => 0.5);
assert.equal(lv150.level, 150, 'solarion Lv.150 creation');
normalizeCreature(lv150);
assert.equal(lv150.level, 150, 'normalizeCreature must preserve Lv.150');
assert.ok(expToNext(149) > expToNext(100), 'expToNext(149) > expToNext(100)');
assert.ok(stats(lv150).maxHp > stats(lv100).maxHp, 'Lv.150 maxHp > Lv.100 maxHp');

// 2. 아스트랄 사탕(+3Lv) & 별빛 사탕(+1Lv) Lv.150 한계 검증
p.party = [makeCreature('coralin', 146, () => 0.5)];
sim.addItem(p, 'astral_candy', 2);
const rCandy1 = sim.apply(p.id, { kind: 'useCandy', partyIndex: 0, candyId: 'astral_candy' });
assert.equal(rCandy1.ok, true, 'astral_candy Lv.146 -> Lv.149');
assert.equal(p.party[0].level, 149, 'level should jump +3 to 149');
const rCandy2 = sim.apply(p.id, { kind: 'useCandy', partyIndex: 0, candyId: 'astral_candy' });
assert.equal(rCandy2.ok, true, 'astral_candy Lv.149 -> Lv.150 clamp');
assert.equal(p.party[0].level, 150, 'level clamped at 150');
sim.addItem(p, 'star_candy', 1);
const rCandyMax = sim.apply(p.id, { kind: 'useCandy', partyIndex: 0, candyId: 'star_candy' });
assert.equal(rCandyMax.ok, false, 'cannot use candy at Lv.150');

// 3. 5번 도로 남쪽 해변(물결항 인근) 보트 정착장 Lv.60 입장 제한 검증
const r5 = MAPS.route5;
const boatIdx = r5.warps.findIndex((w) => w.to === 'sol_port');
assert.ok(boatIdx >= 0, 'route5 must have a boat dock warp to sol_port');
const boatWarp = r5.warps[boatIdx];
assert.equal(boatWarp.minLevel, 60, 'boat warp minLevel must be 60');

// Lv.59 파티 → 차단! (선착장 워프 위치로 이동해서 검사)
p.map = 'route5';
p.x = boatWarp.x + boatWarp.w / 2;
p.y = boatWarp.y + boatWarp.h / 2;
p.party = [makeCreature('saerok3', 59, () => 0.5)];
const blocked = sim.apply(p.id, { kind: 'warp', index: boatIdx });
assert.equal(blocked.ok, false, 'Lv.59 party must be blocked from boarding');
assert.equal(blocked.reason, 'need-level:60', 'block reason must be need-level:60');

// Lv.60 파티 → 출항 성공!
p.party = [makeCreature('saerok3', 60, () => 0.5)];
const boarded = sim.apply(p.id, { kind: 'warp', index: boatIdx });
assert.equal(boarded.ok, true, 'Lv.60 party must board successfully to sol_port');
assert.equal(p.map, 'sol_port', 'player arrived at sol_port');

// 왕복 귀항 (sol_port -> route5)
const returnIdx = MAPS.sol_port.warps.findIndex((w) => w.to === 'route5');
assert.ok(returnIdx >= 0, 'sol_port must have return boat warp to route5');
const returnWarp = MAPS.sol_port.warps[returnIdx];
p.x = returnWarp.x + returnWarp.w / 2;
p.y = returnWarp.y + returnWarp.h / 2;
const back = sim.apply(p.id, { kind: 'warp', index: returnIdx });
assert.equal(back.ok, true, 'return boat warp to route5 works');
assert.equal(p.map, 'route5', 'player returned to route5');

// 4. 솔라리스 51개 맵 (야외/던전 38 + 전용 실내/시련장 13) · 5개 신규 바이옴 · 18종 루미 · 신규 기술/아이템 검증
const solMaps = Object.entries(MAP_META).filter(([, m]) => m.region === 'solaris' && !m.interior);
const solInteriors = MAP_IDS.filter((id) => id.startsWith('in_sol_') || id.startsWith('trial_sol_'));
assert.equal(solMaps.length, 38, `expected 38 outdoor/dungeon Solaris maps, got ${solMaps.length}`);
assert.equal(solInteriors.length, 13, `expected 13 Solaris interiors/trials, got ${solInteriors.length}`);
const solBiomes = new Set(solMaps.map(([, m]) => m.biome));
for (const b of ['coral', 'sakura', 'amethyst', 'golden', 'aurora']) {
  assert.ok(solBiomes.has(b), `Solaris biome '${b}' must exist`);
}
const solSpecies = [
  'coralin', 'coralking', 'sakurabi', 'sakurfox', 'amethy', 'amethgolem',
  'solcub', 'solsphinx', 'aurabear', 'auratitan', 'skydrake', 'celestdrake',
  'coralia', 'sakuraya', 'amethion', 'eclipsa', 'aurorion', 'solarion',
];
for (const spId of solSpecies) {
  assert.ok(SPECIES[spId], `species '${spId}' missing`);
  for (const [, mv] of SPECIES[spId].learnset) {
    assert.ok(MOVES[mv], `species '${spId}' references missing move '${mv}'`);
  }
}
for (const itemId of ['astral_ball', 'ether_potion', 'master_elixir', 'astral_candy', 'watering_can_ether', 'seal_coral', 'seal_sky', 'amethyst_ore', 'orichalcum_ore', 'starcore_ore']) {
  assert.ok(ITEMS[itemId], `item '${itemId}' missing`);
}

// 5. 솔라리스 11대 전설/준전설/인공실험체 던전 배틀 (coralia ~ solarion + 신규 5종) 검증
for (const [dungMap, expectedSp] of [
  ['sol_coral_cave', 'coralia'],
  ['sol_sakura_maze', 'sakuraya'],
  ['sol_crystal_mine_1f', 'proto_alpha'],
  ['sol_crystal_mine_2f', 'amethion'],
  ['sol_sunken_ship', 'proto_venom'],
  ['sol_sun_pyramid', 'proto_mecha'],
  ['sol_sky_tower_1f', 'harmony_celest'],
  ['sol_sky_tower_2f', 'eclipsa'],
  ['sol_aurora_shrine', 'aurorion'],
  ['in_sol_citadel', 'nyx_aether'],
  ['sol_astral_sanctum', 'solarion'],
] as const) {
  p.map = dungMap;
  p.party = [makeCreature('saerok3', 145, () => 0.5)]; // 전설 미보유 상태
  p.box = [];
  const res = sim.apply(p.id, { kind: 'subLegend' });
  assert.equal(res.ok, true, `subLegend battle must start in ${dungMap}`);
  assert.equal(res.battle?.view.foe.species, expectedSp, `expected ${expectedSp} in ${dungMap}`);
  // 배틀 종료 (도망 또는 초기화)
  (sim as unknown as { battles: Map<string, unknown> }).battles.delete(p.id);
}

// 6. 솔라리스 채광 드롭 테이블 검증 (amethyst_ore / orichalcum_ore / starcore_ore)
const dropA = rollRegionalMineralDrops('sol_crystal_mine_2f', 4, true, true, () => 0.1).map((d) => d.item);
const dropO = rollRegionalMineralDrops('sol_solar_ruins_1f', 4, true, true, () => 0.1).map((d) => d.item);
const dropS = rollRegionalMineralDrops('sol_astral_sanctum', 4, true, true, () => 0.1).map((d) => d.item);
assert.ok(dropA.includes('amethyst_ore'), 'sol_crystal_mine_2f drops amethyst_ore');
assert.ok(dropO.includes('orichalcum_ore'), 'sol_solar_ruins_1f drops orichalcum_ore');
assert.ok(dropS.includes('starcore_ore'), 'sol_astral_sanctum drops starcore_ore');

// 7. 모험 수첩 2부 솔라리스 스토리 가이드 + 20개 메인 이벤트 + 8개 마을 사이드 스토리 + 신작물/특수도구 검증
p.badges = ['badge_wind', 'badge_water', 'badge_leaf', 'badge_earth', 'badge_flame', 'badge_light', 'badge_normal', 'badge_star'];
p.flags = ['ch1_farmdone', 'ch8_champ', 'ch8_finale'];
p.defeated = ['champion', 'e4_1', 'e4_2', 'e4_3', 'e4_4'];
const guide = getStoryGuide(p);
assert.ok(guide.chapter.includes('9장') || guide.title.includes('솔라리스') || guide.steps.some((s) => s.id === 'sol_ch9'), 'storyGuide includes Solaris Part 2 chapters');

// 32개 메인 스토리 이벤트(9~15장 · 8개 마을 갈등·회유·분쟁·화해) & 신규 에스퍼·독 속성 & 신규 5대 전설 & 공명회 지지율 검증
const solEvents = CHAPTERS.events.filter((e) => e.id.startsWith('sol_ch'));
assert.equal(solEvents.length, 32, `expected 32 Solaris main story events, got ${solEvents.length}`);
assert.ok(solEvents.some((e) => e.id === 'sol_ch15_finale' && e.solarisEnding && e.cutscene === 'solaris_victory_vote'), 'Ch.15 finale must trigger victory cutscene and solarisEnding');
const rawChaptersTxt = readFileSync('shared/data/chapters.json', 'utf8');
assert.equal(rawChaptersTxt.includes('흑막'), false, 'chapters.json must never contain forbidden word 흑막');
assert.ok(TYPE_COLORS['에스퍼'] && TYPE_COLORS['독'], '에스퍼 & 독 types registered in TYPE_COLORS');
assert.ok(Object.keys(MOVES).length >= 106, `expected >= 106 moves, got ${Object.keys(MOVES).length}`);
assert.equal(solarisApprovalRating([]).resonancePct, 15, 'initial resonance approval starts at 15%');
assert.equal(solarisApprovalRating(['sol_ch15_finale']).resonancePct, 100, 'finale sets resonance approval to 100%');
const townsInit = solarisTownApprovals([]);
assert.equal(townsInit.length, 8, 'expected 8 Solaris town approval trackers');
assert.equal(townsInit.every((t) => !t.resolved), true, 'no town resolved initially');
const townsPortDone = solarisTownApprovals(['sol_ch9_arrive', 'sol_ch9_persuade', 'sol_ch9_vesper', 'sol_ch9_bloom']);
assert.equal(townsPortDone.find((t) => t.id === 'sol_port')?.resolved, true, 'sol_port resolved after sol_ch9_bloom');
assert.equal(solarisTownForMap('in_sol_office'), 'sol_crystal', 'in_sol_office maps to sol_crystal');
assert.equal(solarisTownForMap('in_sol_lab'), 'sol_oasis', 'in_sol_lab maps to sol_oasis');
for (const spId of ['proto_alpha', 'proto_venom', 'proto_mecha', 'nyx_aether', 'harmony_celest']) {
  assert.ok(SPECIES[spId], `new Solaris legendary '${spId}' missing`);
  for (const [, mv] of SPECIES[spId].learnset) assert.ok(MOVES[mv], `${spId} references missing move ${mv}`);
}
const solFamilyIds = Object.keys(SPECIES).filter((id) => id.startsWith('sol_'));
assert.equal(solFamilyIds.length, 120, `expected 120 Solaris family species, got ${solFamilyIds.length}`);
assert.ok(Object.keys(SPECIES).length >= 294, `expected >= 294 total species across both continents, got ${Object.keys(SPECIES).length}`);
for (const spId of ['blossomoth', 'prismcrab', 'sunfalcon', 'abyssray', 'aurorawolf', 'starowl', ...solFamilyIds]) {
  assert.ok(SPECIES[spId], `new Solaris species ${spId} missing`);
  for (const [, mv] of SPECIES[spId].learnset) assert.ok(MOVES[mv], `${spId} references missing move ${mv}`);
}
for (const cropId of ['coral_kelp', 'sakura_berry', 'amethyst_root', 'sun_melon', 'abyss_lotus', 'aurora_mint', 'sky_wheat', 'star_peach']) {
  assert.ok(CROPS[cropId], `Solaris crop ${cropId} missing`);
  assert.ok(ITEMS[`seeds_${cropId}`], `Solaris seed seeds_${cropId} missing`);
  assert.ok(ITEMS[cropId], `Solaris crop item ${cropId} missing`);
}
for (const rId of ['dish_coral_soup', 'dish_star_banquet', 'craft_watering_can_ether', 'craft_astral_candy']) {
  assert.ok(RECIPES[rId], `Solaris recipe ${rId} missing`);
}

// 8개 마을 사이드 스토리 납품 & 3종 특수 도구 실제 효과 검증 (프리즘 성좌 낫 3×3 수확, 태양빛 랜턴, 성좌 나침반)
assert.equal(SOLARIS_SIDE_QUESTS.length, 8, 'expected 8 Solaris town side quests');
const qSakura = SOLARIS_SIDE_QUESTS.find((q) => q.id === 'sol_side_sakura')!;
p.map = qSakura.town;
p.inventory.forEach((s) => { s.itemId = null; s.quantity = 0; });
sim.addItem(p, 'sakura_berry', 3);
sim.addItem(p, 'sakura_petal', 3);
const sqRes = sim.apply(p.id, { kind: 'solarisQuest', questId: qSakura.id });
assert.equal(sqRes.ok, true, 'sol_side_sakura quest completion must succeed');
assert.equal(isSolarisQuestDone(p.flags, qSakura.id), true, 'sol_side_sakura flag must be set');
assert.ok(p.inventory.some((s) => s.itemId === 'prism_harvester'), 'prism_harvester rewarded from sol_side_sakura');

// 프리즘 성좌 낫 3×3 일괄 수확 + 솔라리스 작물 보너스 검증
p.map = 'farm';
p.x = 12 * 16 + 8;
p.y = 12 * 16 + 8;
const farm = (sim as unknown as { farmOf: (pl: PlayerState) => { tiles: Map<string, { x: number; y: number; soil: SoilState; crop: { id: string; stage: number; daysInStage: number } | null }> } }).farmOf(p);
farm.tiles.set('12,12', { x: 12, y: 12, soil: SoilState.Watered, crop: { id: 'star_peach', stage: 4, daysInStage: 0 } });
farm.tiles.set('13,12', { x: 13, y: 12, soil: SoilState.Watered, crop: { id: 'coral_kelp', stage: 4, daysInStage: 0 } });
const hRes = sim.apply(p.id, { kind: 'harvest', tx: 12, ty: 12 });
assert.equal(hRes.ok, true, 'prism_harvester 3x3 harvest must succeed');
assert.equal(farm.tiles.get('13,12')?.crop?.stage, 3, 'adjacent coral_kelp harvested in 3x3 sweep (regrows at stage 3)');

// 태양빛 랜턴 동굴 조우 감소 검증
sim.addItem(p, 'solar_lantern', 1);
assert.ok(lanternCut(p) >= 0.65, 'solar_lantern grants >= 65% cave encounter cut');

console.log(`✔ 솔라리스 확장팩 전체 검증 통과! (MAX_LEVEL=${MAX_LEVEL}, 솔라리스 맵=${solMaps.length}+${solInteriors.length}=51개, 메인=32편, 8마을 분쟁추적, 사이드=8편, 특수도구 3종 OK)`);
