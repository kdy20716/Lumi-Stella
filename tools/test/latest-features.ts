// 최신 핵심 시스템 통합 시뮬레이션 검증 (npx tsx tools/test/latest-features.ts)
//  1. 8대 체육관 기믹 액션 (스위치·수위 조절·소코반 블록·함정 추락·얼음 화살표·워프패드)
//  2. 해신의 바다(ocean_shrine): 조류 비석 3개 공명 · 소용돌이 해제 · 보너스 상자 · 물 전설 '해랑' 포획
//  3. 별빛 교도소(in_prison): 성실 노역 석방 루트(석판·나무판 100/100 + 두부 귀가) & 불법 탈옥 루트(B5→1F·감시관 적발·재화 몰수·악행스택 100→선행 갱생)
//  4. 안티치트 무결성 서명(verifySaveIntegrity) & DEV_AUTH 기본 관리자 차단 검증
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MapInfo, prop, type TiledMap } from '../../shared/sim/MapInfo';
import { BattleEngine, makeCreature, matchupOf, stats } from '../../shared/sim/Battle';
import { FarmSimulation } from '../../shared/sim/FarmSimulation';
import { computeSaveSig, verifySaveIntegrity } from '../../shared/sim/antiCheat';
import { lifeDexSummary, registerLifeDex } from '../../shared/sim/lifeDex';
import { SHINY_BASE_BONUS, baseStatTotal, baseStatsOf, evTotalOf } from '../../shared/sim/lumiRpg';
import { MAP_IDS, PRISON_NEXT_FLOOR, SoilState, type MapId, type SaveData } from '../../shared/types';
import { CHAPTERS, ITEMS, LIFE_DEX, MOVES, SHOPS, SPECIES, martFor } from '../../shared/data';
import { STORY, rivalOf } from '../../shared/story';
import { RIDDLES } from '../../shared/sim/riddles';
import { BM_PRODUCT_MAP } from '../../shared/bmShop';
import { avatarPaidProducts, encodeAvatar, parseAvatar } from '../../shared/style';
// @ts-expect-error — 검사 도구는 JS 모듈
import { solveSpin } from '../map/solve-spin.mjs';
import { solveIce, solveSoko } from '../map/gym-gen.mjs';
import { checkGym, GYM_MAPS } from '../map/gym-check.mjs';
import { FORGE_SOKO, SUMMIT_ICE } from '../art/gym-puzzles.mjs';
import { FROST_ICE } from '../art/gym-new.mjs';

const T = 16;
const MAPS = Object.fromEntries(
  MAP_IDS.map((id) => [id, new MapInfo(JSON.parse(readFileSync(`client/public/assets/maps/${id}.json`, 'utf8')) as TiledMap)]),
) as Record<MapId, MapInfo>;

const log = (msg: string) => console.log(`✓ ${msg}`);

// ── 1. 체육관 기믹 검증 ───────────────────────────────────────────────
{
  const sim = new FarmSimulation(MAPS);
  const p = sim.addPlayer('tester_gym', '테스터', 'm1');
  sim.apply(p.id, { kind: 'chooseStarter', species: 'saerok' });

  // (a) 바람골 도장 스위치 → 전자문 개방
  sim.warpTo(p, 'in_gym');
  const btn = MAPS.in_gym.objects.find((o) => o.type === 'switch_btn');
  assert(btn, 'in_gym switch_btn 존재');
  const bx = Number(prop(btn, 'cellX', 0)), by = Number(prop(btn, 'cellY', 0));
  const gid = String(prop(btn, 'gateId', ''));
  p.x = bx * T + 8; p.y = by * T + 12;
  const swRes = sim.apply(p.id, { kind: 'switch', gateId: gid });
  assert.equal(swRes.ok, true, '바람골 도장 스위치 작동');

  // (b) 물결항 도장 3단 수위 스위치
  sim.warpTo(p, 'gym_harbor');
  for (const lv of [1, 2, 0]) {
    const wsw = MAPS.gym_harbor.objects.find((o) => o.type === 'water_switch' && Number(prop(o, 'level', -1)) === lv);
    if (!wsw) continue;
    p.x = Number(prop(wsw, 'cellX', 0)) * T + 8;
    p.y = Number(prop(wsw, 'cellY', 0)) * T + 12;
    const wRes = sim.apply(p.id, { kind: 'gymWater', level: lv });
    assert.equal(wRes.ok, true, `물결항 도장 수위 ${lv} 전환`);
  }

  // (c) 쇳불 도장 소코반 밀기 블록 & 리셋
  sim.warpTo(p, 'gym_forge');
  const blk = MAPS.gym_forge.pushBlocks[0];
  assert(blk, 'gym_forge push_block 존재');
  let moved = false;
  for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
    p.x = blk.x * T + 8;
    p.y = blk.y * T + 12;
    const r = sim.apply(p.id, { kind: 'gymPush', objectId: blk.id, dx, dy });
    if (r.ok) { moved = true; break; }
  }
  assert.equal(moved, true, '쇳불 도장 밀기 블록 이동');
  assert.equal(sim.apply(p.id, { kind: 'gymReset', group: blk.group }).ok, true, '쇳불 도장 블록 리셋');

  // (d) 잿빛 도장 함정 발판 추락
  sim.warpTo(p, 'gym_ember');
  const trap = MAPS.gym_ember.objects.find((o) => o.type === 'cracked_tile' || o.type === 'quiz_pad');
  if (trap) {
    p.x = Number(prop(trap, 'cellX', 0)) * T + 8;
    p.y = Number(prop(trap, 'cellY', 0)) * T + 12;
    const toX = Number(prop(trap, trap.type === 'cracked_tile' ? 'fallX' : 'failX', 0));
    const toY = Number(prop(trap, trap.type === 'cracked_tile' ? 'fallY' : 'failY', 0));
    if (toX > 0 && toY > 0) {
      assert.equal(sim.apply(p.id, { kind: 'gymFall', toX, toY }).ok, true, '잿빛 도장 함정 이동');
    }
  }

  // (e) 서리 도장: 얼음 미끄럼 퍼즐 — 관장까지 가는 길이 딱 하나 · 갇힘 0 · 끝없이 도는 고리 0 · 맵 파일이 설계와 같음
  {
    const r = solveIce(FROST_ICE);
    assert(Number.isFinite(r.best), '서리 도장: 입구에서 관장 쪽 출구까지 갈 수 있음');
    assert.equal(r.paths, 1, '서리 도장: 관장까지 가는 길은 단 하나');
    assert.equal(r.stuck, 0, '서리 도장: 어디서든 입구나 출구로 갈 수 있음 (갇힘 0)');
    assert.equal(r.loops, 0, '서리 도장: 끝없이 도는 고리 없음');
    const fm = MAPS.gym_frost;
    for (let ry = 0; ry < FROST_ICE.length; ry++) for (let rx = 0; rx < FROST_ICE[0].length; rx++) {
      const ch = FROST_ICE[ry][rx], x = 19 + rx, y = 30 + ry;
      if ('Iv^<>'.includes(ch)) assert(fm.isIce(x, y), `서리 도장 맵: (${x},${y}) 얼음`);
      if ('v^<>'.includes(ch)) assert(fm.arrowAt(x, y)?.dir === ({ '^': 'up', v: 'down', '<': 'left', '>': 'right' } as Record<string, string>)[ch], `서리 도장 맵: (${x},${y}) 화살표`);
    }
  }

  // (e2) 8개 체육관 전부: 입구 → 관장까지 갈 수 있고, 어떤 관문도 돌아서 지나갈 수 없음
  for (const id of GYM_MAPS) {
    const raw = JSON.parse(readFileSync(`client/public/assets/maps/${id}.json`, 'utf8'));
    const r = checkGym(raw);
    assert(r.reach, `${id}: 입구에서 관장까지 갈 수 있음`);
    assert.deepEqual(r.bypass, [], `${id}: 관문 우회로 없음`);
  }
  // (e3) 별마루 얼음 동굴: 출구까지 길 하나 · 갇힘 0 · 고리 0
  {
    const r = solveIce(SUMMIT_ICE);
    assert(Number.isFinite(r.best) && r.paths === 1 && !r.stuck && !r.loops, '별마루 얼음 동굴: 길 하나 · 갇힘 0 · 고리 0');
  }
  // (e4) 쇳불 소코반 3단계: 모두 풀 수 있음 (퇴장 워프 칸은 못 지나가는 칸으로 보고 풂)
  for (const [k, exit] of [['s1', [4, 6]], ['s_w', [7, 5]], ['s2', [4, 6]]] as const) {
    const g = (FORGE_SOKO as Record<string, string[]>)[k].map((r) => r.split(''));
    g[exit[1]][exit[0]] = 'X';
    assert(solveSoko(g.map((r) => r.join(''))), `쇳불 소코반 ${k}: 풀 수 있음`);
  }

  // (f) 별마루 도장 워프 패드
  sim.warpTo(p, 'gym_summit');
  const pad = MAPS.gym_summit.objects.find((o) => o.type === 'warp_pad');
  assert(pad, 'gym_summit warp_pad 존재');
  p.x = Number(prop(pad, 'cellX', 0)) * T + 8;
  p.y = Number(prop(pad, 'cellY', 0)) * T + 12;
  assert.equal(sim.apply(p.id, { kind: 'pad', objectId: pad.id }).ok, true, '별마루 도장 워프 패드 순간이동');

  log('8대 체육관 핵심 기믹(스위치·수위·블록·함정·얼음 화살표·워프패드) 검증 통과');
}

// ── 2. 해신의 바다(ocean_shrine) & 물 전설 '해랑' 검증 ────────────────
{
  const sim = new FarmSimulation(MAPS);
  const p = sim.addPlayer('tester_sea', '바다탐험가', 'f1');
  p.party.push(makeCreature('saerok', 70));
  p.bag.origin_ball = 2;

  sim.warpTo(p, 'ocean_shrine');
  // 봉인 해제 전에는 해랑 배틀 불가
  assert.equal(sim.apply(p.id, { kind: 'seaLegend' }).reason, 'sealed', '봉인 전 해랑 배틀 차단');

  // 서쪽 보너스 보물 상자 존재 및 개봉 확인
  const chest = MAPS.ocean_shrine.objects.find((o) => prop(o, 'interact', '') === 'loot');
  assert(chest, '해신의 바다 보너스 보물 상자 존재');
  p.x = Number(prop(chest, 'cellX', 0)) * T + 8;
  p.y = (Number(prop(chest, 'cellY', 0)) + 1) * T + 8;
  assert.equal(sim.apply(p.id, { kind: 'loot', objectId: chest.id }).ok, true, '해신의 바다 보물 상자 획득');

  // 조류 비석 3개 모두 활성화 → 소용돌이 해제
  const seals = MAPS.ocean_shrine.objects.filter((o) => o.type === 'tide_seal');
  assert.equal(seals.length, 3, '조류 비석 3개 존재');
  for (const s of seals) {
    p.x = Number(prop(s, 'cellX', 0)) * T + 8;
    p.y = (Number(prop(s, 'cellY', 0)) + 1) * T + 8;
    assert.equal(sim.apply(p.id, { kind: 'tideSeal', objectId: s.id }).ok, true);
  }
  assert(p.flags.includes('sea_shrine_open'), '조류 비석 3개 공명으로 sea_shrine_open 플래그 활성');

  // 모든 마을 사이드 스토리 완결 전에는 해랑 배틀 차단 → 5개 마을 스토리 완결 후 해랑 배틀 시작 및 포획
  assert.equal(sim.apply(p.id, { kind: 'seaLegend' }).reason, 'need-town-stories', '마을 사이드 스토리 미완결 시 해랑 배틀 차단');
  for (const tid of ['forge', 'ember', 'windvale', 'bloom', 'pinecone']) p.flags.push(`town_${tid}_done`);
  const battleStart = sim.apply(p.id, { kind: 'seaLegend' });
  assert.equal(battleStart.ok, true, '해랑 배틀 시작');
  assert.equal(battleStart.battle?.view.foe.species, 'haerang');
  assert(SPECIES.haerang, 'creatures.json 에 해랑(haerang) 등록됨');
  const catchRes = sim.apply(p.id, { kind: 'battleItem', itemId: 'origin_ball' });
  assert.equal(catchRes.battle?.ended, 'caught', '태초볼로 해랑 100% 포획');
  assert(p.caught.includes('haerang'), '도감에 해랑 포획 기록됨');

  log('해신의 바다 보물 상자 · 3대 조류 비석 · 소용돌이 해제 · 전설 루미 해랑 포획 검증 통과');
}

// ── 3. 별빛 교도소: 성실 노역 석방 루트 검증 ──────────────────────────
{
  const sim = new FarmSimulation(MAPS);
  const p = sim.addPlayer('tester_honest', '성실수감자', 'm2');
  p.gold = 12_500;
  p.cash = 5_000;

  assert.equal(sim.jailPlayer(p, '테스트 수감', true), true);
  assert.equal(p.jailed, true);
  assert.equal(p.map, 'in_prison');

  // 노역 채광장 입장
  assert.equal(sim.apply(p.id, { kind: 'prisonEnterYard' }).ok, true);
  assert.equal(p.map, 'in_prison_yard');

  // 실제 채집 1회 테스트 (돌·나무 오브젝트 앞)
  const yardStone = MAPS.in_prison_yard.objects.find((o) => o.type === 'yard_stone');
  const yardWood = MAPS.in_prison_yard.objects.find((o) => o.type === 'yard_wood');
  assert(yardStone && yardWood, '노역장 돌·나무 오브젝트 존재');
  p.x = Number(prop(yardStone, 'cellX', 0)) * T + 8;
  p.y = Number(prop(yardStone, 'cellY', 0)) * T + 12;
  assert.equal(sim.apply(p.id, { kind: 'yardGather', objectId: yardStone.id, resource: 'stone' }).ok, true);
  p.x = Number(prop(yardWood, 'cellX', 0)) * T + 8;
  p.y = Number(prop(yardWood, 'cellY', 0)) * T + 12;
  assert.equal(sim.apply(p.id, { kind: 'yardGather', objectId: yardWood.id, resource: 'wood' }).ok, true);

  // 제작 및 100/100 완납 시뮬레이션
  for (let batch = 0; batch < 10; batch++) {
    sim.addItem(p, 'stone', 50);
    sim.addItem(p, 'wood', 50);
    assert.equal(sim.apply(p.id, { kind: 'yardCraft', out: 'stone_slab', qty: 10 }).ok, true);
    assert.equal(sim.apply(p.id, { kind: 'yardCraft', out: 'wood_plank', qty: 10 }).ok, true);
    assert.equal(sim.apply(p.id, { kind: 'yardDeliver' }).ok, true);
  }
  assert.equal(p.jailed, false, '석판·나무판 100개 완납 후 정식 석방');
  assert.equal(p.gold, 0, '벌금 정산으로 골드 0원');
  assert.equal(p.cash, 0, '벌금 정산으로 캐쉬 0원');
  assert.equal(p.evilStack, 0, '성실 석방은 악행스택 0');
  assert.equal(p.momLeft, false, '성실 석방은 엄마 가출 없음');
  assert.equal(p.pendingHomecoming, 'honest', '엄마 귀가 환영 컷신 대기');
  assert.equal(p.map, 'home', '집 안으로 자동 귀가');

  const homeRes = sim.apply(p.id, { kind: 'completeHomecoming' });
  assert.equal(homeRes.ok, true);
  assert(p.inventory.some((s) => s.itemId === 'tofu' && s.quantity >= 1), '엄마에게 두부 수령');

  log('별빛 교도소 성실 노역 루트(채집·제작·100/100 납품·정식 석방·두부 수령) 검증 통과');
}

// ── 4. 별빛 교도소: 불법 탈옥(B5→1F) & 선행스택 갱생 루트 검증 ────────
{
  const sim = new FarmSimulation(MAPS);
  const p = sim.addPlayer('tester_escape', '탈옥수', 'm3');
  p.gold = 99_999;
  p.cash = 30_000;

  sim.flagCheater(p, '비정상 재화 변조 적발');
  assert.equal(p.jailed, true);
  assert.equal(p.map, 'in_prison');

  // B5 → B4 올라간 뒤 감시관에게 적발되면 B5 독방으로 즉시 원점 복귀하는지 확인
  const b5Wall = MAPS.in_prison.objects.find((o) => o.type === 'cracked_wall');
  assert(b5Wall, 'B5 금이 간 벽 존재');
  p.x = Number(prop(b5Wall, 'cellX', 0)) * T + 8;
  p.y = Number(prop(b5Wall, 'cellY', 0)) * T + 12;
  assert.equal(sim.apply(p.id, { kind: 'prisonBreakWall', objectId: b5Wall.id }).ok, true);

  const b5Stairs = MAPS.in_prison.objects.find((o) => o.type === 'prison_stairs_up');
  assert(b5Stairs, 'B5 계단 존재');
  p.x = (Number(prop(b5Stairs, 'cellX', 0)) + 0.5) * T;
  p.y = Number(prop(b5Stairs, 'cellY', 0)) * T + 8;
  assert.equal(sim.apply(p.id, { kind: 'prisonAscend', to: 'in_prison_b4' }).ok, true);
  assert.equal(p.map, 'in_prison_b4');
  assert.equal(sim.apply(p.id, { kind: 'prisonCaught' }).ok, true);
  assert.equal(p.map, 'in_prison', '감시관 적발 시 지하 5층 독방으로 원점 복귀');

  // B5 → B4 → B3 → B2 → B1 → 1F 연속 돌파
  let cur: MapId = 'in_prison';
  while (PRISON_NEXT_FLOOR[cur]) {
    const next = PRISON_NEXT_FLOOR[cur];
    const stairs = MAPS[cur].objects.find((o) => o.type === 'prison_stairs_up');
    assert(stairs, `${cur} 계단 존재`);
    p.x = (Number(prop(stairs, 'cellX', 0)) + 0.5) * T;
    p.y = Number(prop(stairs, 'cellY', 0)) * T + 8;
    assert.equal(sim.apply(p.id, { kind: 'prisonAscend', to: next }).ok, true);
    cur = next;
  }
  assert.equal(p.map, 'in_prison_1f');

  // 지상 1층 외벽 파괴 탈옥
  const exitWall = MAPS.in_prison_1f.objects.find((o) => o.type === 'prison_exit_wall' || prop(o, 'interact', '') === 'prison_escape_wall');
  if (exitWall) {
    p.x = (Number(prop(exitWall, 'cellX', 0)) + 1) * T;
    p.y = Number(prop(exitWall, 'cellY', 0)) * T + 8;
  }
  assert.equal(sim.apply(p.id, { kind: 'prisonEscape' }).ok, true);
  assert.equal(p.jailed, false);
  assert.equal(p.gold, 0, '탈옥 벌금으로 골드 0원 몰수');
  assert.equal(p.cash, 0, '탈옥 벌금으로 캐쉬 0원 몰수');
  assert.equal(p.evilStack, 100, '불법 탈옥 악행스택 100 부여');
  assert.equal(p.momLeft, true, '불법 탈옥으로 엄마 가출');
  assert(p.notices?.some((n) => n.kind === 'fine'), '벌금 고지서 발송됨');

  // 같은 주민 연속 도움 방지 검사 + 100회 교차 선행으로 엄마 복귀 검증
  assert.equal(sim.apply(p.id, { kind: 'goodDeed', npc: 'hana' }).ok, true);
  assert.equal(sim.apply(p.id, { kind: 'goodDeed', npc: 'hana' }).reason, 'same-npc', '동일 NPC 연속 선행 어뷰징 차단');
  for (let i = 1; i < 100; i++) {
    const npc = i % 2 === 1 ? 'minsu' : 'hana';
    assert.equal(sim.apply(p.id, { kind: 'goodDeed', npc }).ok, true);
  }
  assert.equal(p.evilStack, 0, '선행 100회 달성으로 악행스택 0');
  assert.equal(p.momLeft, false, '엄마 집 복귀');
  assert.equal(p.pendingHomecoming, 'mom_returned', '엄마 복귀 컷신 대기');
  assert.equal(sim.apply(p.id, { kind: 'completeHomecoming' }).ok, true);

  log('별빛 교도소 불법 탈옥(B5→1F·적발 리셋·재화 몰수·악행스택 100→선행 복귀) 검증 통과');
}

// ── 5. 오프라인 세이브 무결성 해시 검증 ───────────────────────────────
{
  const sig = computeSaveSig({ gold: 1000, cash: 500, jailed: false, muteRemainingSec: 0 });
  assert.equal(verifySaveIntegrity({ gold: 1000, cash: 500, jailed: false, muteRemainingSec: 0, saveSig: sig }).ok, true);
  assert.equal(verifySaveIntegrity({ gold: 999999, cash: 500, jailed: false, muteRemainingSec: 0, saveSig: sig }).ok, false, '골드 변조 탐지');
  assert.equal(verifySaveIntegrity({ gold: 1000, cash: 99999, jailed: false, muteRemainingSec: 0, saveSig: sig }).ok, false, '캐쉬 변조 탐지');
  assert.equal(verifySaveIntegrity({ gold: 1000, cash: 500, jailed: false, muteRemainingSec: 0, saveSig: computeSaveSig({ gold: 1000, cash: 500, jailed: true, muteRemainingSec: 0 }) }).ok, false, '수감 상태 변조 탐지');
  log('세이브 무결성 서명(computeSaveSig / verifySaveIntegrity) 변조 탐지 검증 통과');
}

// ── 6. 트랙 A: 생활 도감(90종)·17개 마을 특산물·포만감/요리 통합 검증 ──
{
  assert.equal(LIFE_DEX.length, 90, '생활 도감 총 90종(농사 30 · 채광 30 · 낚시 30) 정의됨');

  const sim = new FarmSimulation(MAPS);
  const p = sim.addPlayer('tester_lifedex', '생활장인', 'f2');
  p.gold = 50_000;
  p.party.push(makeCreature('saerok', 20));
  p.party[0].hp = Math.max(1, p.party[0].hp - 25);
  const hpBeforeEat = p.party[0].hp;

  // 기본 도구 지급
  sim.addItem(p, 'hoe', 1);
  sim.addItem(p, 'watering_can', 1);
  sim.addItem(p, 'pickaxe', 1);
  sim.addItem(p, 'rod', 1);

  // (a) 서리 마을 마트에서 특산 씨앗(설원 순무) 구매 + 계절 제한 및 본고장 텃밭 사계절 재배 검증
  sim.time.minutes = 10 * 60; // 마트 영업 시간(10:00)
  sim.time.season = 'summer'; // 설원 순무 비재배 계절(여름)
  sim.warpTo(p, 'frost');
  const frostShop = martFor('frost');
  assert.equal(frostShop, 'mart_frost', '서리 마을 전용 마트 ID 매핑');
  assert.equal(sim.apply(p.id, { kind: 'buy', shop: frostShop, itemId: 'seeds_snow_turnip', qty: 3 }).ok, true, '서리 마을 특산 씨앗 구매');

  // 여름철 내 농장에서는 설원 순무 심기 불가 확인 (집 농사는 엄마에게 배운 뒤 열림)
  p.flags.push('ch1_home');
  sim.warpTo(p, 'farm');
  const hoeSlot = p.inventory.findIndex((s) => s.itemId === 'hoe');
  const seedSlot = p.inventory.findIndex((s) => s.itemId === 'seeds_snow_turnip');
  let farmTillX = -1, farmTillY = -1;
  for (let y = 8; y < MAPS.farm.height - 4 && farmTillX < 0; y++) {
    for (let x = 8; x < MAPS.farm.width - 4; x++) {
      p.x = (x - 1) * T + 8; p.y = y * T + 12;
      if (sim.apply(p.id, { kind: 'useTool', slot: hoeSlot, tx: x, ty: y }).ok) {
        farmTillX = x; farmTillY = y; break;
      }
    }
  }
  assert(farmTillX >= 0, '내 농장 경작 가능 타일 확보');
  assert.equal(sim.apply(p.id, { kind: 'plant', slot: seedSlot, tx: farmTillX, ty: farmTillY }).reason, 'season', '여름철 일반 농장에서 설원 순무 파종 차단');

  // 마을에는 이제 텃밭이 없음 (농사는 집 농장에서만) → 제철(가을)에 집 농장에서 파종 · 수확 → 생활 도감(farm) 자동 등록
  assert.equal(sim.isField('frost'), false, '서리 마을에는 텃밭이 없음');
  sim.time.season = 'fall';
  sim.warpTo(p, 'farm');
  p.x = (farmTillX - 1) * T + 8; p.y = farmTillY * T + 12;
  assert.equal(sim.apply(p.id, { kind: 'plant', slot: seedSlot, tx: farmTillX, ty: farmTillY }).ok, true, '제철에는 집 농장에서 설원 순무 파종 성공');
  const plotSnap = sim.snapshot(p.id);
  assert(plotSnap.tiles.some((t) => t.x === farmTillX && t.y === farmTillY && t.crop?.id === 'snow_turnip'), '농장 스냅샷에 설원 순무 반영');
  const waterSlot = p.inventory.findIndex((s) => s.itemId === 'watering_can');
  for (let d = 0; d < 6; d++) {
    sim.warpTo(p, 'farm');
    p.x = (farmTillX - 1) * T + 8; p.y = farmTillY * T + 12;
    sim.apply(p.id, { kind: 'useTool', slot: waterSlot, tx: farmTillX, ty: farmTillY });
    sim.warpTo(p, 'home');
    sim.apply(p.id, { kind: 'sleep' });
  }
  sim.warpTo(p, 'farm');
  p.x = (farmTillX - 1) * T + 8; p.y = farmTillY * T + 12;
  assert.equal(sim.apply(p.id, { kind: 'harvest', tx: farmTillX, ty: farmTillY }).ok, true, '집 농장 설원 순무 수확 성공');
  assert((p.lifeDex?.farm.snow_turnip ?? 0) >= 1, '수확 즉시 생활 도감(농사: 설원 순무) 등록됨');

  // (b) 비경 채광(별빛 미궁) → 생활 도감(mine) 등록 확인
  sim.warpTo(p, 'star_maze');
  const oreObj = MAPS.star_maze.objects.find((o) => !!prop(o, 'mine', '') || o.type === 'rock' || o.type === 'rock_big');
  assert(oreObj, '별빛 미궁 채광 오브젝트 존재');
  p.x = oreObj.x;
  p.y = oreObj.y;
  assert.equal(sim.apply(p.id, { kind: 'mine', objectId: oreObj.id }).ok, true, '별빛 미궁 채광 성공');
  assert(Object.keys(p.lifeDex?.mine ?? {}).length >= 1, '채광 즉시 생활 도감(채광) 광물 등록됨');

  // (c) 물결항 낚시 → 생활 도감(fish) 등록 확인 (야생 루미 입질 시 도망 후 재시도)
  sim.warpTo(p, 'harbor');
  sim.addItem(p, 'rod_star', 1); // 내구도 넉넉한 별빛 낚싯대
  let fishDone = false;
  for (let y = 2; y < MAPS.harbor.height - 2 && !fishDone; y++) {
    for (let x = 2; x < MAPS.harbor.width - 2 && !fishDone; x++) {
      if (MAPS.harbor.terrainAt(x, y) === '2' && !MAPS.harbor.isBlocked(x, y - 1)) {
        p.x = x * T + 8; p.y = (y - 1) * T + 12;
        for (let tries = 0; tries < 12; tries++) {
          const fr = sim.apply(p.id, { kind: 'fish', tx: x, ty: y });
          if (!fr.ok) break;
          if (fr.battle) {
            sim.apply(p.id, { kind: 'battleRun' });
            // battleRun 실패 시 강제 기절 방지를 위해 체력 소진 없이 반복
            while (sim.inBattle(p.id)) sim.apply(p.id, { kind: 'battleRun' });
            continue;
          }
          if (fr.data?.item) { fishDone = true; break; }
        }
      }
    }
  }
  assert.equal(fishDone, true, '물결항 물고기 낚시 성공');
  assert(Object.keys(p.lifeDex?.fish ?? {}).length >= 1, '낚시 즉시 생활 도감(낚시) 어종 등록됨');

  // (d) 특산물 요리(바람밀 주먹밥) 조리 · 포만감 감소 · 식사 회복 · 편한 모드 토글 · 배지 자동 레시피 해금 검증
  sim.addItem(p, 'wind_wheat', 2);
  sim.addItem(p, 'lumi_herb', 2);
  assert.equal(sim.apply(p.id, { kind: 'craft', recipe: 'dish_onigiri', times: 1 }).ok, true, '기본 요리 레시피(바람밀 주먹밥) 조리 성공');

  // 배지 1개 획득 시 특수 볼(물방울볼) 및 요리 레시피 자동 해금 확인
  sim.addItem(p, 'ore_aqua_quartz', 2);
  sim.addItem(p, 'copper_ore', 2);
  assert.equal(sim.apply(p.id, { kind: 'craft', recipe: 'tide_ball', times: 1 }).ok, false, '배지 미보유 시 물방울볼 제작 차단');
  p.badges.push('badge_wind');
  assert.equal(sim.apply(p.id, { kind: 'craft', recipe: 'tide_ball', times: 1 }).ok, true, '배지 1개 달성 자동 해금 특수 볼(물방울볼) 제작 성공');
  assert((p.bag.tide_ball ?? 0) >= 2, '모험 가방에 물방울볼 지급됨');

  // 야외 시간 경과로 포만감 감소 → 요리 섭취로 포만감 + 파티 HP 동시 회복!
  sim.warpTo(p, 'route1');
  p.food = 40;
  sim.tick(35_000); // 인게임 30분 이상 경과 유도
  assert((p.food ?? 40) < 40, '야외 활동 시간 경과 시 포만감 자연 감소');
  const dishSlot = p.inventory.findIndex((s) => s.itemId === 'dish_onigiri');
  assert(dishSlot >= 0, '가방에 바람밀 주먹밥 존재');
  assert.equal(sim.apply(p.id, { kind: 'eat', slot: dishSlot }).ok, true, '요리 섭취 성공');
  assert((p.food ?? 0) > 40, '요리 섭취로 포만감 회복');
  assert(p.party[0].hp > hpBeforeEat, '요리 섭취로 파티 루미 체력 회복');

  // 편한 모드는 폐지: 요청해도 거절, 포만감은 계속 줄어듦
  assert.equal(sim.apply(p.id, { kind: 'setHungerMode', off: true }).ok, false, '편한 모드 요청 거절');
  assert.equal(p.hungerOff, false);
  const foodBefore = p.food ?? 80, energyBefore = p.energy;
  sim.tick(60_000);
  assert((p.food ?? 0) < foodBefore, '시간이 지나면 허기 감소 (편한 모드 없음)');
  assert(p.energy < energyBefore, '시간이 지나면 기력(피로도) 감소');

  // 직접 키운 작물도 먹을 수 있음
  sim.addItem(p, 'parsnip', 1);
  const cropSlot = p.inventory.findIndex((s) => s.itemId === 'parsnip');
  const f1 = p.food ?? 0;
  assert.equal(sim.apply(p.id, { kind: 'eat', slot: cropSlot }).ok, true, '작물 먹기 성공');
  assert((p.food ?? 0) > f1, '작물로 허기 회복');

  // 허기 0 → 1시간 뒤 쓰러짐 → 가까운 마을 루미 센터 앞(여관)에서 깨어나고 숙박비 자동 차감
  const collapseEvents: unknown[] = [];
  const offC = sim.on((e) => { if (e.type === 'collapse' && e.playerId === p.id) collapseEvents.push(e); });
  sim.warpTo(p, 'route1');
  p.food = 0; p.exhaustMin = 0; p.gold = 5000;
  const goldBeforeCollapse = p.gold;
  sim.tick(80_000);
  assert.equal(collapseEvents.length, 1, '허기 0으로 1시간 지나면 쓰러짐');
  assert(p.gold < goldBeforeCollapse, '쓰러지면 숙박비 자동 차감');
  assert((p.food ?? 0) > 0 && p.map !== 'route1', '여관에서 눈을 뜨고 허기 일부 회복');
  offC();

  // 루미 센터 숙박 · 외식
  sim.warpTo(p, 'in_center'); p.inst = 'windvale:1';
  p.food = 10; p.energy = 10;
  assert.equal(sim.apply(p.id, { kind: 'dine' }).ok, true, '식당 외식');
  assert((p.food ?? 0) >= 70, '외식으로 허기 +60');
  assert.equal(sim.apply(p.id, { kind: 'lodge' }).ok, true, '여관 숙박');
  assert.equal(p.energy, p.maxEnergy, '숙박으로 기력 가득');

  // (e) 도감 9종 이상 등록 후 10% 마일스톤(ldex_10) 보상 수령 및 중복 수령 차단
  for (const entry of LIFE_DEX.slice(0, 10)) registerLifeDex(p, entry.item, 1);
  assert(lifeDexSummary(p).total >= 10, '생활 도감 10종 이상 등록 확인');
  const goldBeforeClaim = p.gold;
  assert.equal(sim.apply(p.id, { kind: 'claimDexMilestone', milestoneId: 'ldex_10' }).ok, true, '생활 도감 10% 마일스톤 수령 성공');
  assert(p.gold > goldBeforeClaim, '마일스톤 골드 보상 지급됨');
  assert.equal(sim.apply(p.id, { kind: 'claimDexMilestone', milestoneId: 'ldex_10' }).reason, 'already', '마일스톤 중복 수령 차단');

  // (f) 구버전 세이브(lifeDex 필드 없음) 로드 시 보유 아이템·출하 기록 기반 자동 마이그레이션 검증
  const legacySave = {
    v: 1,
    name: '구버전유저',
    look: 'm1',
    gold: 500,
    energy: 100,
    maxEnergy: 100,
    inventory: [{ slotIndex: 0, itemId: 'parsnip', quantity: 3 }, { slotIndex: 1, itemId: 'copper_ore', quantity: 2 }],
    party: [],
    box: [],
    bag: {},
    badges: [],
    defeated: [],
    seen: [],
    caught: [],
    bin: [{ itemId: 'fish_trout', quantity: 1 }],
    farm: { tiles: [{ x: 10, y: 10, soil: SoilState.Plowed, crop: null }], removed: [], placed: [] },
    story: 0,
    flags: [],
    visited: ['town'],
    recipes: [],
    pos: { map: 'farm', inst: 'legacy_u', x: 368, y: 232, dir: 'down' },
    savedAt: Date.now(),
  } as SaveData;
  const migrated = sim.addPlayer('legacy_u', '구버전유저', 'm1', legacySave);
  assert.equal(lifeDexSummary(migrated).total, 3, '구버전 세이브의 인벤토리·출하함 아이템 3종(설탕당근·금광석·잉어) 자동 도감 복원');

  log('트랙 A: 생활 도감 90종 · 마을 특산물 본고장 재배 · 채광/낚시 · 요리/포만감 · 마일스톤 · 구버전 세이브 마이그레이션 검증 통과');
}

// ── 7. 루미 RPG 시스템 (6대 능력치·종족치·이로치 보너스·개체치/노력치작·성격·특성·지닌 도구·기술) ──
{
  // (a) 이로치 종족치 미세 보너스 (+4/스탯 = 총합 +24) 검증
  const normalBase = baseStatsOf('saerok', false);
  const shinyBase = baseStatsOf('saerok', true);
  assert.equal(shinyBase.hp - normalBase.hp, SHINY_BASE_BONUS, '이로치 HP 종족치 +4 보너스');
  assert.equal(baseStatTotal('saerok', true) - baseStatTotal('saerok', false), SHINY_BASE_BONUS * 6, '이로치 종족치 총합 +24 보너스');

  const normalLumi = makeCreature('saerok', 50, () => 0.5, { forceShiny: false, guaranteedV: 0 });
  const shinyLumi = makeCreature('saerok', 50, () => 0.5, { forceShiny: true, guaranteedV: 0 });
  shinyLumi.ivs = { ...normalLumi.ivs! };
  shinyLumi.nature = normalLumi.nature;
  const ns = stats(normalLumi), ss = stats(shinyLumi);
  assert(ss.maxHp > ns.maxHp && ss.atk > ns.atk && ss.spAtk > ns.spAtk && ss.spd > ns.spd, '동일 조건에서 이로치 실수치가 일반보다 살짝 높음');

  // (b) 능력치작(영양제·초기화열매·성격민트·은빛/금빛왕관·특성캡슐) + 지닌도구 + 기술교체 검증
  const sim = new FarmSimulation(MAPS);
  const p = sim.addPlayer('tester_rpg', '능력치장인', 'm1');
  const ace = makeCreature('saerok', 20, () => 0.2, { forceShiny: false, guaranteedV: 0 });
  ace.nature = 'hardy';
  ace.ivs = { hp: 10, atk: 12, def: 14, spAtk: 15, spDef: 11, spd: 9 };
  p.party.push(ace);
  const bench = makeCreature('chalang', 10, () => 0.3, { forceShiny: false, guaranteedV: 0 });
  p.party.push(bench);

  // 성격 민트 (고집: 공격↑ 특공↓)
  const beforeAtk = stats(ace).atk, beforeSpAtk = stats(ace).spAtk;
  sim.addItem(p, 'mint_adamant', 1);
  assert.equal(sim.apply(p.id, { kind: 'trainLumi', where: 'party', index: 0, itemId: 'mint_adamant' }).ok, true, '고집 민트 적용');
  assert.equal(ace.nature, 'adamant');
  assert(stats(ace).atk > beforeAtk && stats(ace).spAtk < beforeSpAtk, '고집 성격 보정(공격 +10% · 특공 -10%) 반영');

  // 영양제(타우린) 노력치 +10 × 26회 → 252 상한 도달 검증
  sim.addItem(p, 'vit_atk', 30);
  for (let i = 0; i < 26; i++) {
    assert.equal(sim.apply(p.id, { kind: 'trainLumi', where: 'party', index: 0, itemId: 'vit_atk', targetStat: 'atk' }).ok, true);
  }
  assert.equal(ace.evs!.atk, 252, '공격 노력치 개별 상한 252 도달');
  assert.equal(sim.apply(p.id, { kind: 'trainLumi', where: 'party', index: 0, itemId: 'vit_atk', targetStat: 'atk' }).reason, 'ev-full', '252 초과 차단');

  // 초기화 열매로 전체 초기화
  sim.addItem(p, 'berry_reset', 1);
  assert.equal(sim.apply(p.id, { kind: 'trainLumi', where: 'party', index: 0, itemId: 'berry_reset' }).ok, true, '초기화 열매 사용');
  assert.equal(evTotalOf(ace.evs), 0, '노력치 전체 초기화 완료');

  // 은빛 왕관 (1스탯 IV 31) & 금빛 왕관 (6V)
  sim.addItem(p, 'silver_cap', 1);
  assert.equal(sim.apply(p.id, { kind: 'trainLumi', where: 'party', index: 0, itemId: 'silver_cap', targetStat: 'spd' }).ok, true, '은빛 왕관 특훈');
  assert.equal(ace.ivs!.spd, 31, '스피드 개체치 31(V) 달성');
  sim.addItem(p, 'gold_cap', 1);
  assert.equal(sim.apply(p.id, { kind: 'trainLumi', where: 'party', index: 0, itemId: 'gold_cap' }).ok, true, '금빛 왕관 6V 특훈');
  assert.deepEqual(ace.ivs, { hp: 31, atk: 31, def: 31, spAtk: 31, spDef: 31, spd: 31 }, '6대 능력치 전부 31(6V)');

  // 특성 캡슐
  const oldAb = ace.ability;
  sim.addItem(p, 'ability_capsule', 1);
  assert.equal(sim.apply(p.id, { kind: 'trainLumi', where: 'party', index: 0, itemId: 'ability_capsule' }).ok, true, '특성 캡슐 사용');
  assert.notEqual(ace.ability, oldAb, '다른 특성으로 전환됨');

  // 지닌 도구 장착 & 해제 (파워리스트 / 학습장치)
  sim.addItem(p, 'held_power_bracer', 1);
  sim.addItem(p, 'held_exp_share', 1);
  assert.equal(sim.apply(p.id, { kind: 'equipHeldItem', where: 'party', index: 0, itemId: 'held_power_bracer' }).ok, true, '파워리스트 장착');
  assert.equal(ace.heldItem, 'held_power_bracer');
  assert.equal(sim.apply(p.id, { kind: 'equipHeldItem', where: 'party', index: 1, itemId: 'held_exp_share' }).ok, true, '학습장치 장착');
  assert.equal(bench.heldItem, 'held_exp_share');

  // 기술 떠올리기
  assert.equal(sim.apply(p.id, { kind: 'learnLumiMove', where: 'party', index: 0, moveId: 'tackle', replaceSlot: 0 }).ok, true, '이전 레벨 기술 떠올리기 교체');
  assert.equal(ace.moves[0], 'tackle');

  // (c) 배틀 중 노력치 획득 + 파워리스트 보너스(+4) + 학습장치(비참전 50% 경험치) 검증
  sim.warpTo(p, 'route1');
  const grassObj = MAPS.route1.objects.find((o) => o.type === 'tallgrass');
  assert(grassObj, '1번 도로 풀숲 존재');
  p.x = grassObj.x; p.y = grassObj.y;
  const benchExpBefore = bench.exp;
  const enc = sim.apply(p.id, { kind: 'encounter' });
  assert.equal(enc.ok, true, '야생 배틀 시작');
  let guard = 0;
  while (sim.inBattle(p.id) && guard++ < 20) {
    // 가장 센 공격 기술 사용 (상태 기술만 쓰면 배틀이 끝나지 않음)
    const best = ace.moves.reduce((bi, m, i) => ((MOVES[m]?.power ?? 0) > (MOVES[ace.moves[bi]]?.power ?? 0) ? i : bi), 0);
    sim.apply(p.id, { kind: 'battleMove', index: best });
  }
  assert(evTotalOf(ace.evs) >= 5, '승리 후 기본 노력치 + 파워리스트(+4) 획득 확인');
  assert(bench.exp > benchExpBefore || bench.level > 10, '학습장치 지닌 비참전 파티원 경험치 공유 확인');

  // 도구 해제 시 인벤토리 복귀 확인
  assert.equal(sim.apply(p.id, { kind: 'equipHeldItem', where: 'party', index: 0, itemId: '' }).ok, true, '지닌 도구 해제');
  assert.equal(ace.heldItem, undefined);
  assert(p.inventory.some((s) => s.itemId === 'held_power_bracer' && s.quantity >= 1), '해제한 도구가 가방으로 복귀');

  log('루미 RPG 시스템(6대 능력치·이로치 종족치 보너스·IV/EV 능력치작·성격·특성·지닌 도구·기술·학습장치) 검증 통과');
}

// ── 8. 탐험 장비 · 환경 위험 · 필드 소모품 · 아이템 창고 · 우편 주문 (로드맵 5~7단계) ──
{
  const sim = new FarmSimulation(MAPS);
  const p = sim.addPlayer('tester_adv', '탐험가', 'm1');
  const lead = makeCreature('saerok', 5, () => 0.5, { forceShiny: false, guaranteedV: 0 });
  p.party.length = 0; p.party.push(lead);

  // (a) 장애물: 배지가 없으면 막힘 → 등반 갈고리(장비)로 직접 넘음, 루미 없이도 가능
  sim.warpTo(p, 'acuity_lake');
  const wall = MAPS.acuity_lake.objects.find((o) => o.type === 'climb_wall')!;
  const stand = () => { p.x = wall.x; p.y = wall.y + 4; };
  stand();
  assert.equal(sim.apply(p.id, { kind: 'skill', objectId: wall.id }).reason, 'need:climb', '배지 · 장비 없으면 암벽 불가');
  sim.addItem(p, 'climb_hook', 1); stand();
  assert.equal(sim.apply(p.id, { kind: 'skill', objectId: wall.id }).ok, true, '등반 갈고리로 암벽 넘기');

  // (b) 깨지는 바위: 강철 곡괭이(등급 2) 이상이면 직접 부숨, 구리 곡괭이는 안 됨
  sim.warpTo(p, 'iron_2f');
  const rock = MAPS.iron_2f.objects.find((o) => o.type === 'crack_rock')!;
  p.x = rock.x; p.y = rock.y + 4;
  sim.addItem(p, 'pickaxe_copper', 1);
  assert.equal(sim.apply(p.id, { kind: 'skill', objectId: rock.id }).reason, 'need:smash', '구리 곡괭이로는 못 부숨');
  sim.addItem(p, 'pickaxe_iron', 1); p.x = rock.x; p.y = rock.y + 4;
  assert.equal(sim.apply(p.id, { kind: 'skill', objectId: rock.id }).ok, true, '강철 곡괭이로 바위 부수기');

  // (c) 환경 위험: 화산에서 방열 망토 없으면 기력이 3배로 닳음, 있으면 보통
  const drain = () => { sim.warpTo(p, 'ember'); p.energy = p.maxEnergy; p.food = 100; p.exhaustMin = 0; const e0 = p.energy, m0 = sim.time.minutes; sim.tick(20_000); return (e0 - p.energy) / Math.max(1, (sim.time.minutes - m0) / 10); };
  const hot = drain();
  sim.addItem(p, 'heat_cloak', 1);
  const cool = drain();
  assert(hot > cool * 2, `방열 망토 없으면 화산에서 기력이 훨씬 빨리 닳음 (${hot} vs ${cool})`);

  // (d) 기피 스프레이: 선두보다 약한 야생 루미가 안 나옴 · 시간이 지나면 끝남
  sim.warpTo(p, 'route1');
  const grass = MAPS.route1.objects.find((o) => o.type === 'tallgrass')!;
  lead.level = 60; lead.hp = stats(lead).maxHp;
  p.bag.repel = 1;
  assert.equal(sim.apply(p.id, { kind: 'useBagItem', itemId: 'repel', partyIndex: 0 }).ok, true, '기피 스프레이 사용');
  assert.equal(p.repelMin, 60);
  assert.equal(p.bag.repel, undefined, '스프레이 소모');
  p.x = grass.x; p.y = grass.y;
  const realNow = Date.now; let fake = realNow();
  Date.now = () => (fake += 10_000);
  try {
    for (let i = 0; i < 5; i++) assert.equal(sim.apply(p.id, { kind: 'encounter' }).reason, 'repel', '약한 야생 루미는 기피됨');
  } finally { Date.now = realNow; }
  sim.tick(60_000 * 1.2);
  assert.equal(p.repelMin, 0, '1시간 지나면 기피 효과 끝');

  // (e) 되살림 약: 쓰러진 루미만 · 체력 절반
  lead.hp = 0;
  p.bag.revive = 1;
  assert.equal(sim.apply(p.id, { kind: 'useBagItem', itemId: 'revive', partyIndex: 0 }).ok, true, '되살림 약 사용');
  assert.equal(lead.hp, Math.floor(stats(lead).maxHp * 0.5), '체력 절반으로 깨어남');
  p.bag.revive = 1;
  assert.equal(sim.apply(p.id, { kind: 'useBagItem', itemId: 'revive', partyIndex: 0 }).reason, 'not-fainted', '안 쓰러진 루미엔 못 씀');

  // (f) 탈출 로프(동굴만) · 귀환 날개(바깥 → 농장)
  p.bag.escape_rope = 1;
  assert.equal(sim.apply(p.id, { kind: 'useBagItem', itemId: 'escape_rope', partyIndex: 0 }).reason, 'not-cave', '동굴 밖에선 로프 불가');
  sim.warpTo(p, 'iron_2f');
  assert.equal(sim.apply(p.id, { kind: 'useBagItem', itemId: 'escape_rope', partyIndex: 0 }).ok, true, '동굴에서 로프로 탈출');
  assert.notEqual(p.map, 'iron_2f');
  sim.warpTo(p, 'route1');
  p.bag.return_wing = 1; p.story = STORY.DONE;
  assert.equal(sim.apply(p.id, { kind: 'useBagItem', itemId: 'return_wing', partyIndex: 0 }).ok, true, '귀환 날개 사용');
  assert.equal(p.map, 'farm', '농장으로 돌아옴');

  // (g) 아이템 창고: 넣기 · 빼기, 도구는 못 넣음
  sim.addItem(p, 'parsnip', 7);
  const ps = p.inventory.findIndex((s) => s.itemId === 'parsnip');
  assert.equal(sim.apply(p.id, { kind: 'store', slot: ps, qty: 0 }).ok, true, '창고에 넣기');
  assert.equal(p.storage?.parsnip, 7);
  assert(!p.inventory.some((s) => s.itemId === 'parsnip'), '소지품에서 빠짐');
  if (!p.inventory.some((s) => s.itemId === 'hoe')) sim.addItem(p, 'hoe', 1);
  const hoe = p.inventory.findIndex((s) => s.itemId === 'hoe');
  assert.equal(sim.apply(p.id, { kind: 'store', slot: hoe, qty: 0 }).reason, 'not-storable', '도구는 창고 불가');
  assert.equal(sim.apply(p.id, { kind: 'unstore', itemId: 'parsnip', qty: 3 }).ok, true, '창고에서 3개 빼기');
  assert.equal(p.storage?.parsnip, 4);

  // (h) 우편 씨앗 주문: 가 본 마을 마트 씨앗만 · 다음 날 아침 배달
  if (!p.visited.includes('town')) p.visited.push('town');
  const mart = SHOPS[martFor('town')].items.find((e) => ITEMS[e.itemId]?.type === 'seed')!;
  p.gold = 10_000;
  assert.equal(sim.apply(p.id, { kind: 'mailOrder', itemId: 'potion', qty: 1 }).reason, 'not-in-catalog', '씨앗이 아니면 주문 불가');
  { const g0 = p.gold;
    for (const bad of [undefined, 'abc', NaN, Infinity] as unknown as number[]) assert.equal(sim.apply(p.id, { kind: 'mailOrder', itemId: mart.itemId, qty: bad }).ok, false, '숫자가 아닌 수량은 거절');
    assert.equal(p.gold, g0, '이상한 수량으로 골드가 NaN 이 되지 않음'); }
  assert.equal(sim.apply(p.id, { kind: 'mailOrder', itemId: mart.itemId, qty: 5 }).ok, true, '우편 주문');
  assert(p.gold < 10_000 && p.mailOrders?.length === 1, '값 선불 · 주문 대기');
  const seedsBefore = p.inventory.filter((s) => s.itemId === mart.itemId).reduce((a, s) => a + s.quantity, 0);
  sim.newDay(false, false);
  const seedsAfter = p.inventory.filter((s) => s.itemId === mart.itemId).reduce((a, s) => a + s.quantity, 0);
  assert.equal(seedsAfter - seedsBefore + (p.storage?.[mart.itemId] ?? 0), 5, '다음 날 아침 5개 배달');
  assert.equal(p.mailOrders?.length, 0);

  // (i) 저장 · 불러오기에 창고 · 효과 시간 유지
  p.lureMin = 30;
  const save = sim.exportSave(p.id)!;
  const sim2 = new FarmSimulation(MAPS);
  const q = sim2.addPlayer('tester_adv', '탐험가', 'm1', save);
  assert.equal(q.storage?.parsnip, 4, '창고 저장 유지');
  assert.equal(q.lureMin, 30, '유인 시간 저장 유지');

  log('탐험 장비(장애물 대체 · 환경 위험) · 기피/유인 · 되살림 · 로프/날개 · 아이템 창고 · 우편 주문 · 저장 검증 통과');
}

// ── 9. 배틀: 기술 상성 안내 · 기술별 연출 데이터 ──
{
  assert.equal(matchupOf({ type: '물', category: 'atk' }, '불').label, '효과가 굉장함', '물 → 불 굉장함');
  assert.equal(matchupOf({ type: '불', category: 'atk' }, '물').label, '효과가 별로임', '불 → 물 별로임');
  assert.equal(matchupOf({ type: '노말', category: 'atk' }, '풀').label, '효과가 있음', '노말 → 풀 보통');
  assert.equal(matchupOf({ type: '풀', category: 'heal' }, '불').tone, 'status', '변화 기술은 상성 대신 효과 설명');
  const fxSrc = readFileSync('client/src/battle/MoveFx.ts', 'utf8');
  for (const m of Object.values(MOVES)) {
    assert(m.fx, `${m.id} 에 fx 가 있음`);
    assert(fxSrc.includes(`fx_${m.fx}(`), `${m.id} 의 연출 fx_${m.fx} 구현됨`);
  }
  log(`배틀 상성 안내(굉장함 · 있음 · 별로임) · 기술 ${Object.keys(MOVES).length}개 전용 연출 검증 통과`);
}

// ── 속이다: 배틀 시작 · 교체 · 기절 뒤 등장 모두 '처음 행동하는 턴'에만 성공 ──────
{
  const setup = (mine: string[][], theirs: string[][], rand = () => 0.5) => {
    const sp = ['kongkong', 'poreureu'];
    const mk = (mv: string[], i: number) => {
      const c = makeCreature(sp[i], 50, () => 0.5, { allowShiny: false });
      c.moves = [...mv]; c.pp = mv.map(() => 10); c.ability = 'adaptability'; c.hp = stats(c).maxHp;
      return c;
    };
    const sim = new FarmSimulation(MAPS);
    const p = sim.addPlayer('tester_fakeout', '속이다', 'm1');
    p.party = mine.map(mk);
    const eng = new BattleEngine(rand);
    const { state: st } = eng.startTrainer(p, { id: 't', name: '시험', title: '시험', sprite: 'leader', map: 'town', sight: 0, team: theirs.map((_, i) => [sp[i], 50]), reward: 0, intro: [], defeat: [], after: [] } as never);
    st.foes = theirs.map(mk);
    return { p, st, eng };
  };
  type Up = { log: { t: string; text?: string }[] };
  const has = (u: Up, re: RegExp) => u.log.some((e) => e.t === 'text' && re.test(e.text ?? ''));
  const hit = (u: Up, msg: string) => assert(has(u, /속이다!/) && has(u, /풀이 죽어/) && !has(u, /첫 턴이 아니라/), msg);
  const miss = (u: Up, msg: string) => assert(has(u, /첫 턴이 아니라/), msg);
  const F = ['fake_out'], G = ['growl'];
  { const { p, st, eng } = setup([F], [G]); hit(eng.move(p, st, 0), '내 선봉 첫 턴 성공'); miss(eng.move(p, st, 0), '내 선봉 둘째 턴 실패'); }
  { const { p, st, eng } = setup([G, F], [G]); eng.move(p, st, 0); eng.switchTo(p, st, 1); hit(eng.move(p, st, 0), '직접 교체한 루미의 첫 행동 성공'); miss(eng.move(p, st, 0), '교체 뒤 둘째 행동 실패'); }
  { const { p, st, eng } = setup([G, F], [['tackle']]); p.party[0].hp = 1; eng.move(p, st, 0); assert(st.mustSwitch, '기절 뒤 선택 대기'); eng.switchTo(p, st, 1); hit(eng.move(p, st, 0), '기절 뒤 나온 루미의 첫 행동 성공'); miss(eng.move(p, st, 0), '기절 뒤 나온 루미의 둘째 행동 실패'); }
  { const { p, st, eng } = setup([['tackle', 'growl']], [G, F]); st.foes[0].hp = 1; eng.move(p, st, 0); assert.equal(st.foeIdx, 1, '상대 다음 루미 등장'); hit(eng.move(p, st, 1), '상대 다음 루미의 첫 행동 성공'); miss(eng.move(p, st, 1), '상대 다음 루미의 둘째 행동 실패'); }
  { // 턴이 끝날 때 독으로 쓰러져 나온 루미도 딱 한 번만
    const { p, st, eng } = setup([G], [G, F]); st.foes[0].hp = 1; st.status.foe[st.foes[0].uid] = 'psn'; eng.move(p, st, 0); assert.equal(st.foeIdx, 1, '독으로 기절 뒤 등장'); hit(eng.move(p, st, 0), '독 기절 뒤 첫 행동 성공'); miss(eng.move(p, st, 0), '독 기절 뒤 둘째 행동 실패'); }
  { // 배틀 타워 AI 교체 (교체 판단만 대신 정해 줌)
    const { p, st, eng } = setup([G], [G, F]); eng.move(p, st, 0); st.mode = 'tower'; st.level50 = true; st.towerFloor = 10;
    let n = 0; (eng as unknown as { towerPlan: () => object }).towerPlan = () => (n++ === 0 ? { switchTo: 1 } : {});
    st.foeLevelBonus = 6;
    const sw = eng.move(p, st, 0); assert.equal(st.foeIdx, 1, '타워 상대 교체');
    const rec = sw.log.findIndex((e) => e.t === 'recall' && e.side === 'foe'), snd = sw.log.findIndex((e) => e.t === 'send' && e.side === 'foe');
    assert(rec >= 0 && snd > rec, '타워 교체: 회수 연출 뒤 새 루미 등장 (그림도 바뀜)');
    const sent = sw.log[snd]; assert(sent.t === 'send' && sent.view.species === st.foes[1].species && sent.view.level === sw.view.foe.level && sent.view.maxHp === sw.view.foe.maxHp, '등장한 루미의 종 · 레벨 · 체력이 배틀 화면과 일치');
    hit(eng.move(p, st, 0), '타워 교체 뒤 첫 행동 성공'); miss(eng.move(p, st, 0), '타워 교체 뒤 둘째 행동 실패'); }
  // 상대 AI: 다른 기술이 있으면 실패할 속이다를 고르지 않음 (일반 · 타워 전 등급)
  for (const floor of [0, 1, 3, 6, 10, 20, 30]) {
    let seed = floor + 1;
    const { p, st, eng } = setup([G], [['fake_out', 'growl', 'puff_up']], () => (seed = (seed * 16807) % 2147483647) / 2147483647);
    if (floor) { st.mode = 'tower'; st.level50 = true; st.towerFloor = floor; }
    for (let t = 0; t < 30 && !st.over && !st.mustSwitch; t++) {
      p.party[0].hp = stats(p.party[0]).maxHp; p.party[0].pp = [10];
      const u = eng.move(p, st, 0);
      if (t > 0) assert(!has(u, /속이다!/), `상대가 첫 턴 뒤 속이다를 고르지 않음 (층 ${floor}, 턴 ${t + 1})`);
    }
  }
  log('속이다: 직접 교체 · 기절 뒤 · 독 기절 · 타워 교체 첫 행동 성공, 둘째 행동 실패, 상대 AI 낭비 없음 검증 통과');
}

// ── 루미 교체 · 기절 후 직접 고르기 (포켓몬 방식) ──────────────────────
{
  const sim = new FarmSimulation(MAPS);
  const p = sim.addPlayer('tester_swap', '교체', 'm1');
  sim.apply(p.id, { kind: 'chooseStarter', species: 'saerok' });
  p.party = [makeCreature('saerok', 5), makeCreature('posil', 30), makeCreature('poreureu', 30)];
  const eng = new BattleEngine(() => 0.5);
  const { state: st } = eng.startWild(p, 'saerok', 60, 'grass');
  st.foes[0].moves = [Object.keys(MOVES).find((m) => MOVES[m].category === 'atk' && MOVES[m].power >= 40 && MOVES[m].accuracy >= 100)!];
  // 1) 직접 교체: 한 턴 소모 → 돌아와 · 회수 연출 · 가라 → 그다음 상대가 새 루미를 공격
  const sw = eng.switchTo(p, st, 1)!;
  const kinds = sw.log.map((e) => e.t);
  assert(kinds.indexOf('recall') >= 0 && kinds.indexOf('recall') < kinds.indexOf('send'), '교체: 회수 연출 뒤 새 루미 등장');
  assert(kinds.indexOf('attack') > kinds.indexOf('send'), '교체: 상대 공격은 새 루미가 나온 다음');
  // 2) 기절: 자동으로 1번이 나오지 않고 고를 때까지 대기
  p.party[1].hp = 1;
  p.party[1].moves = [...st.foes[0].moves]; p.party[1].pp = undefined;   // 회복 · 방어 기술이 아닌 평범한 공격 (그래야 이번 턴에 기절)
  const mv = eng.move(p, st, 0);
  assert.equal(p.party[1].hp, 0, '약한 루미 기절');
  assert(mv.view.mustSwitch, '기절 뒤 다음 루미 선택 대기');
  assert(!mv.log.some((e) => e.t === 'send' && e.side === 'me'), '기절 뒤 자동으로 내보내지 않음');
  const before = p.party[2].hp;
  assert(eng.move(p, st, 0).log.every((e) => e.t === 'text'), '선택 전에는 기술 사용 불가');
  assert.equal(eng.run(p, st).ended, undefined, '선택 전에는 도망 불가');
  // 3) 원하는 루미(3번)를 골라 내보냄 — 공짜 교체라 상대 공격 없음
  const pick = eng.switchTo(p, st, 2)!;
  assert.equal(st.myIdx, 2, '고른 루미가 나감');
  assert(!pick.log.some((e) => e.t === 'attack'), '기절 뒤 교체는 상대 턴 없음');
  assert.equal(p.party[2].hp, before, '새로 나온 루미는 바로 맞지 않음');
  assert(!pick.view.mustSwitch, '선택 대기 해제');
  log('루미 교체(회수 → 등장 → 상대 공격) · 기절 뒤 원하는 루미 직접 선택 검증 통과');
}

// ── 열매 덤불: 산딸기만 따기 · 다음 날 다시 열림 ─────────────────────────
{
  const sim = new FarmSimulation(MAPS);
  const p = sim.addPlayer('tester_berry', '열매', 'm1');
  sim.apply(p.id, { kind: 'chooseStarter', species: 'saerok' });
  const m = MAPS.route1, o = m.objects.find((ob) => ob.type === 'bush_berry')!;
  assert(o, 'route1 에 열매 덤불이 있음');
  p.map = 'route1'; p.x = o.x; p.y = o.y + 6;
  const count = () => p.inventory.reduce((n, sl) => n + (sl.itemId === 'berry' ? sl.quantity : 0), 0);
  const before = count();
  const r = sim.apply(p.id, { kind: 'pickBerry', objectId: o.id });
  assert(r.ok, '열매 따기 성공');
  assert(count() - before >= 2, '산딸기 2개 이상 획득');
  assert(m.objects.includes(o), '덤불은 그대로 남음');
  assert.equal(sim.apply(p.id, { kind: 'pickBerry', objectId: o.id }).reason, 'picked', '같은 날 다시 딸 수 없음');
  const plain = m.objects.find((ob) => ob.type === 'bush');
  if (plain) assert(!sim.apply(p.id, { kind: 'pickBerry', objectId: plain.id }).ok, '열매 없는 덤불은 못 땀');
  p.x += 400; assert.equal(sim.apply(p.id, { kind: 'pickBerry', objectId: o.id }).reason, 'picked');
  sim.newDay(false);
  p.x = o.x; p.y = o.y + 6;
  assert(sim.apply(p.id, { kind: 'pickBerry', objectId: o.id }).ok, '다음 날 아침 다시 열려 딸 수 있음');
  log('열매 덤불: 산딸기만 따기 · 같은 날 재채집 불가 · 다음 날 다시 열림 검증 통과');
}

// ── 바람골 도장: 바람 미로 해법 검사 · 갇힘 0 · 도장 입구로 돌아가기 ──────────
{
  const raw = JSON.parse(readFileSync('client/public/assets/maps/in_gym.json', 'utf8'));
  const r = solveSpin(raw, { goal: [25, 7] });
  assert(r.reachedGoal, '바람골 도장: 입구에서 관장 앞까지 갈 수 있음');
  assert.equal(r.stuck.length, 0, '바람골 도장: 어디서든 입구로 돌아갈 수 있음 (갇힘 0)');
  assert.equal(r.loops.length, 0, '바람골 도장: 끝없이 도는 화살표 고리 없음');
  const sim = new FarmSimulation(MAPS);
  const p = sim.addPlayer('tester_gymexit', '도전자', 'm1');
  sim.apply(p.id, { kind: 'chooseStarter', species: 'saerok' });
  sim.warpTo(p, 'in_gym');
  p.x = 30 * 16; p.y = 30 * 16;
  assert(sim.apply(p.id, { kind: 'gymEntrance' }).ok, '도장 안에서는 입구로 돌아가기 가능');
  const entry = MAPS.in_gym.spawns.get('entry')!;
  assert(p.map === 'in_gym' && Math.abs(p.x - entry.x) < 1 && Math.abs(p.y - entry.y - 5) < 1, '도장 입구 자리로 이동');
  sim.warpTo(p, 'route1');
  assert(!sim.apply(p.id, { kind: 'gymEntrance' }).ok, '도장 밖에서는 쓸 수 없음');
  log(`바람골 도장 해법 검사(상태 ${r.states}개 · 관장 도착 · 갇힘 0 · 무한 회전 0) · 도장 입구로 돌아가기 검증 통과`);
}

// ── 자고 일어나면 내 방 침대 옆에서 · 집을 나서면 농장 집 앞 ──
{
  const sim = new FarmSimulation(MAPS);
  const p = sim.addPlayer('tester_wake', '잠꾸러기', 'm1');
  p.story = STORY.DONE;
  sim.warpTo(p, 'route1');
  sim.newDay();
  const wake = MAPS.home_2f.spawns.get('wake')!;
  assert(p.map === 'home_2f' && p.inst === p.id, '새 날: 내 집 2층 방에서 일어남');
  assert(Math.abs(p.x - wake.x) < 1 && Math.abs(p.y - wake.y - 5) < 1, '새 날: 침대 옆 자리');
  assert(p.ret?.map === 'farm' && p.ret.inst === p.id, '집을 나서면 내 농장으로');
  log('자고 일어나면 2층 방 침대 옆에서 시작 검증 통과');
}

// ── 본편 엔딩 = 별무리 포획 · 포스트게임 관장 재대결 ──
{
  const sim = new FarmSimulation(MAPS);
  const p = sim.addPlayer('tester_post', '도전자', 'm1');
  p.party.push(makeCreature('saerok', 50));
  sim.warpTo(p, 'altar');
  assert.equal(sim.apply(p.id, { kind: 'legend' }).reason, 'story', '총수를 막기 전에는 별무리가 깨어나지 않음');
  p.flags.push('ch7_altar');
  assert.equal(sim.apply(p.id, { kind: 'legend' }).reason, 'need-town-stories', '마을 사이드 스토리 미완결 시 별무리 도전 차단');
  for (const tid of ['forge', 'ember', 'windvale', 'bloom', 'pinecone']) p.flags.push(`town_${tid}_done`);
  const lg = sim.apply(p.id, { kind: 'legend' });
  assert(lg.ok && lg.battle, '제단 사건 뒤 별무리와 승부 (챔피언 아니어도)');
  sim.apply(p.id, { kind: 'battleRun' });
  const ending = CHAPTERS.events.find((e) => e.id === 'ending')!;
  assert(ending.map === 'altar' && ending.needs.includes('caught:byeolmuri') && ending.ending, '엔딩은 별무리를 잡은 뒤 제단에서');
  assert(!CHAPTERS.events.find((e) => e.id === 'league_champion')!.ending, '챔피언 전당은 포스트게임 (엔딩 아님)');
  // 관장 재대결
  sim.warpTo(p, 'in_gym');
  assert.equal(sim.apply(p.id, { kind: 'gymRematch', trainerId: 'sena' }).reason, 'story', '엔딩 전엔 재대결 없음');
  p.flags.push('ending'); p.defeated.push('sena');
  const rm = sim.apply(p.id, { kind: 'gymRematch', trainerId: 'sena' });
  assert(rm.ok && rm.battle, '엔딩 뒤 관장 재대결');
  assert.equal(rm.battle!.view.party.length >= 1, true);
  const foeLv = rm.battle!.view.foe.level;
  assert(foeLv >= 60, '재대결 관장은 Lv.60 이상');
  sim.apply(p.id, { kind: 'battleRun' });
  log(`별무리 포획 = 본편 엔딩 · 관장 재대결(상대 Lv.${foeLv}) 검증 통과`);
}


// ── 수수께끼 마을 단풍골: 그림 문 · 주민 수수께끼 8개 · 우물 입구 · 관원 퀴즈 ──
{
  const sim = new FarmSimulation(MAPS);
  const p = sim.addPlayer('tester_riddle', '탐정', 'm1');
  p.party.push(makeCreature('saerok', 20));
  sim.warpTo(p, 'maple');
  const m = MAPS.maple;
  const gym = m.objects.find((o) => prop(o, 'interior', '') === 'gym_maple')!;
  const cx = Number(prop(gym, 'cellX', 0)), cy = Number(prop(gym, 'cellY', 0)), cw = Number(prop(gym, 'cellW', 1));
  p.x = Number(prop(gym, 'doorCellX', cx + Math.floor(cw / 2))) * 16 + 8; p.y = (cy + 1) * 16 + 13;
  assert.equal(sim.apply(p.id, { kind: 'enter', objectId: gym.id }).reason, 'riddle-gate', '정문은 그림');
  assert.equal(sim.apply(p.id, { kind: 'riddle', id: 'door', answer: RIDDLES.door.answer }).reason, 'locked', '주민 수수께끼 전엔 우물 잠김');
  const v0 = RIDDLES.villagers[0], g0 = p.gold;
  assert.equal(sim.apply(p.id, { kind: 'riddle', id: v0.id, answer: (v0.answer + 1) % v0.choices.length }).reason, 'wrong');
  assert.equal(sim.apply(p.id, { kind: 'riddle', id: v0.id, answer: NaN as any }).reason, 'bad-answer');
  for (const v of RIDDLES.villagers) assert(sim.apply(p.id, { kind: 'riddle', id: v.id, answer: v.answer }).ok, v.id);
  assert.equal(p.gold, g0 + 150 * RIDDLES.villagers.length, '수수께끼 상금');
  sim.apply(p.id, { kind: 'riddle', id: v0.id, answer: v0.answer });
  assert.equal(p.gold, g0 + 150 * RIDDLES.villagers.length, '같은 문제 상금은 한 번만');
  // 주민 수수께끼 8개를 다 풀면 우물은 이미 열려 있음 (secretOpen) → 뚜껑 문제 없이 바로 내려감
  assert(sim.apply(p.id, { kind: 'riddle', id: 'door', answer: RIDDLES.door.answer }).ok, '우물 열림');
  assert.equal(p.map, 'gym_maple', '우물 → 도장 안');
  assert(p.flags.includes(RIDDLES.secretFlag));
  const q1 = RIDDLES.gymQuiz.gym_maple_t1;
  assert.equal(sim.apply(p.id, { kind: 'riddle', id: 'gym_maple_t1', answer: (q1.answer + 1) % 3 }).reason, 'wrong');
  assert(sim.apply(p.id, { kind: 'riddle', id: 'gym_maple_t1', answer: q1.answer }).ok && p.defeated.includes('gym_maple_t1'), '관원 퀴즈 정답 = 통과');
  assert.equal(sim.apply(p.id, { kind: 'riddle', id: 'gym_maple_t1', answer: q1.answer }).reason, 'done', '두 번 상금 없음');
  for (const v of [...RIDDLES.villagers, RIDDLES.door]) assert(v.answer >= 0 && v.answer < v.choices.length, v.id);
  log('수수께끼 마을: 그림 문 · 주민 8문제 · 우물 입구 · 관원 퀴즈 검증 통과');
}

// ── 비전 기술 하늘날기: 바람 배지 비전머신 → 바람 타입에게 가르침 · 기절/보관이면 택시 3,000G ──
{
  const sim = new FarmSimulation(MAPS);
  const p = sim.addPlayer('tester_fly', '비행', 'm1');
  sim.apply(p.id, { kind: 'chooseStarter', species: 'saerok' });
  p.story = STORY.DONE;
  p.party = [makeCreature('saerok', 20), makeCreature('poreureu', 20)];
  p.party[0].moves = ['tackle'];
  p.party[1].moves = ['gust', 'peck', 'tackle', 'growl'].filter((m) => MOVES[m]).slice(0, 4);
  while (p.party[1].moves.length < 4) p.party[1].moves.push('tackle');
  p.visited.push('windvale');
  assert.equal(sim.apply(p.id, { kind: 'fastTravel', to: 'windvale', taxi: true }).reason, 'need-badge', '바람 배지 전에는 하늘날기 · 택시 불가');
  p.badges.push('badge_wind');
  (sim as unknown as { migrateFarmFlow(p: unknown, f: boolean): void }).migrateFarmFlow(p, false);
  assert(p.inventory.some((s) => s.itemId === 'hm_fly'), '바람 배지 → 비전머신 지급');
  assert.equal(sim.apply(p.id, { kind: 'fastTravel', to: 'windvale' }).reason, 'need-fly', '하늘날기를 아는 루미가 없으면 불가');
  assert.equal(sim.apply(p.id, { kind: 'teachHm', itemId: 'hm_fly', partyIndex: 0 }).reason, 'cannot-learn', '풀 타입은 못 배움');
  assert.equal(sim.apply(p.id, { kind: 'teachHm', itemId: 'hm_fly', partyIndex: 1 }).reason, 'need-slot', '기술이 넷이면 잊을 기술을 골라야 함');
  assert(sim.apply(p.id, { kind: 'teachHm', itemId: 'hm_fly', partyIndex: 1, replaceSlot: 3 }).ok && p.party[1].moves[3] === 'sky_fly', '바람 타입에게 가르침');
  assert(p.flags.includes('fly_taught') && !p.inventory.some((s) => s.itemId === 'hm_fly'), '비전머신 사용 시 1개 소모');
  // 바람골 관장 클리어(badge_wind) 후 바람골 상점에서 5,000G로 재구매 가능
  p.map = 'windvale'; p.gold = 6000;
  assert(sim.apply(p.id, { kind: 'buy', shop: 'windvale', itemId: 'hm_fly', qty: 1 }).ok && p.gold === 1000, '바람골 상점에서 비전머신 5,000G 구매');
  const slot = p.inventory.findIndex((s) => s.itemId === 'hm_fly');
  assert.equal(sim.apply(p.id, { kind: 'store', slot, qty: 1 }).reason, 'not-storable', '비전머신은 창고에 못 넣음');
  assert.equal(sim.apply(p.id, { kind: 'ship', slot }).reason, 'wrong-map', '농장 밖에서는 출하 자체가 안 됨');
  assert.equal(sim.apply(p.id, { kind: 'fastTravel', to: 'windvale' }).ok, true, '하늘날기로 날아감');
  assert.equal(p.map, 'windvale', '도착한 마을');
  assert.equal(sim.apply(p.id, { kind: 'fastTravel', to: 'ember' }).reason, 'not-visited', '안 가 본 마을은 못 감');
  p.party[1].hp = 0;
  assert.equal(sim.apply(p.id, { kind: 'fastTravel', to: 'farm' }).reason, 'fly-fainted', '기절하면 못 날음');
  p.gold = 2999;
  assert.equal(sim.apply(p.id, { kind: 'fastTravel', to: 'farm', taxi: true }).reason, 'no-gold', '택시비 모자람');
  p.gold = 5000;
  assert(sim.apply(p.id, { kind: 'fastTravel', to: 'farm', taxi: true }).ok && p.map === 'farm' && p.gold === 2000, '택시 3,000G로 집');
  // 집 농사: 엄마에게 배우기 전에는 막힘 → 배운 뒤 다섯 가지 하면 끝
  const hoe = p.inventory.findIndex((s) => !s.itemId); p.inventory[hoe].itemId = 'hoe'; p.inventory[hoe].quantity = 1;
  const tx = Math.floor(p.x / 16), ty = Math.floor(p.y / 16) + 1;
  assert.equal(sim.apply(p.id, { kind: 'useTool', slot: hoe, tx, ty }).reason, 'farm-locked', '농사는 엄마에게 배우기 전엔 잠김');
  p.flags.push('ch1_momcall', 'ch1_home');
  for (const k of ['tut_till', 'tut_plant', 'tut_water', 'tut_rock']) (sim as unknown as { farmLesson(p: unknown, f: string): void }).farmLesson(p, k);
  assert(!p.flags.includes('farm_tut_done'), '넷만 하면 아직');
  (sim as unknown as { farmLesson(p: unknown, f: string): void }).farmLesson(p, 'tut_tree');
  assert(p.flags.includes('farm_tut_done'), '다섯 가지 → 농사 배우기 끝');
  log('하늘날기: 비전머신 · 바람 타입 · 기절 시 택시 3,000G · 집 농사 잠금/배우기 검증 통과');
}

// ── 스타일 공방: 캐쉬 전용 파츠 구매 · 착용 검증 ──
{
  const sim = new FarmSimulation(MAPS);
  const p = sim.addPlayer('tester_style', '스타일', 'f1');
  p.story = STORY.DONE;
  const look = encodeAvatar({ face: 'pretty', hair: 'twin', hc: 6, eye: 2, skin: 0, top: 'blouse', tc: 0, bottom: 'skirt', bc: 2, shoes: 'loafer', sc: 1, hat: 'ribbon', acc: 'none', ac: 9 });
  assert.equal(parseAvatar(look)?.hair, 'twin', '외형 문자열 왕복');
  assert.equal(parseAvatar('av:pretty.twin.99.2.0.blouse.0.skirt.2.loafer.1.ribbon.none.9'), null, '색 범위 밖이면 거부');
  assert.equal(parseAvatar('av:pretty.<b>.6.2.0.blouse.0.skirt.2.loafer.1.ribbon.none.9'), null, '없는 파츠면 거부');
  assert.equal(sim.apply(p.id, { kind: 'equipCosmetic', category: 'outfit', itemId: look }).reason, 'not-owned', '사지 않은 파츠는 못 입음');
  const paid = avatarPaidProducts(parseAvatar(look)!);
  assert.deepEqual(paid.sort(), ['st_bottom_skirt', 'st_face_pretty', 'st_hair_twin', 'st_hat_ribbon', 'st_shoes_loafer', 'st_top_blouse'].sort(), '유료 파츠 목록');
  const total = paid.reduce((s, id) => s + BM_PRODUCT_MAP[id].priceKrw, 0);
  p.cash = total - 1;
  const r0 = sim.apply(p.id, { kind: 'bmDeliver', productId: paid[0], orderId: 'o0', useCash: true });
  assert.equal(r0.ok, true);
  for (let i = 1; i < paid.length; i++) sim.apply(p.id, { kind: 'bmDeliver', productId: paid[i], orderId: `o${i}`, useCash: true });
  assert.equal((p.ownedOutfits ?? []).filter((id) => id.startsWith('st_')).length, paid.length - 1, '캐쉬가 1 모자라면 마지막 파츠는 못 삼');
  assert.equal(sim.apply(p.id, { kind: 'equipCosmetic', category: 'outfit', itemId: look }).reason, 'not-owned', '하나라도 없으면 못 입음');
  p.cash = 99999;
  sim.apply(p.id, { kind: 'bmDeliver', productId: paid[paid.length - 1], orderId: 'olast', useCash: true });
  assert.equal(sim.apply(p.id, { kind: 'equipCosmetic', category: 'outfit', itemId: look }).ok, true, '다 사면 입을 수 있음');
  assert.equal(p.look, look);
  assert.equal(rivalOf(p.look).id, 'rival_m', '미소녀 얼굴이면 라이벌은 한결');
  // 색만 바꾼 외형은 추가 구매 없이 입을 수 있음 (색은 무료)
  const recolor = look.replace('av:pretty.twin.6.', 'av:pretty.twin.3.');
  assert.equal(sim.apply(p.id, { kind: 'equipCosmetic', category: 'outfit', itemId: recolor }).ok, true, '색 변경은 무료');
  // 기본 파츠는 공짜 (얼굴만 사면 기본 옷으로 입을 수 있음)
  const basic = encodeAvatar({ ...parseAvatar(look)!, hair: 'long', top: 'tee', bottom: 'pants', shoes: 'basic', hat: 'none' });
  assert.equal(sim.apply(p.id, { kind: 'equipCosmetic', category: 'outfit', itemId: basic }).ok, true, '기본 파츠는 무료');
  assert.equal(sim.apply(p.id, { kind: 'bmDeliver', productId: 'st_face_pretty', orderId: 'dup', useCash: true }).reason, 'already-owned', '중복 구매 막기');
  log('스타일 공방: 파츠 구매 · 보유 검증 · 무료 색상 · 라이벌 성별 검증 통과');
}

// ── 신규 챌린지 미로(안개·어둠) · 준전설 1마리 제한 · 골드 상자 · 스탯 정상화 검증 ──
{
  const sim = new FarmSimulation(MAPS);
  const p = sim.addPlayer('tester_batch2', '검증자', 'm1');
  p.story = STORY.DONE;
  const hero = makeCreature('saerok', 60);
  hero.moves = ['tackle', 'growl', 'leaf_toss', 'vine_whip'];
  p.party = [hero];

  // 1) 챌린지 미로(안개 숲의 미로 / 어둠의 동굴 탈출 미로) 맵 존재 & 준전설 조우 + 1마리 보유 제한
  assert(MAPS.fog_labyrinth && MAPS.abyss_labyrinth, '안개 숲·어둠 동굴 탈출 미로 맵 존재');
  p.map = 'fog_labyrinth';
  const sub1 = sim.apply(p.id, { kind: 'subLegend' });
  assert(sub1.ok && sub1.battle?.view.foe.species === 'mirim', '안개 숲의 미로 준전설 미림 조우');
  sim.apply(p.id, { kind: 'battleRun' });
  // 파티 또는 PC에 보유 중이면 미등장(caught), 내보내기(boxRelease)하면 재등장!
  p.box.push(makeCreature('mirim', 55));
  assert.equal(sim.apply(p.id, { kind: 'subLegend' }).reason, 'caught', 'PC에 준전설 보유 시 재등장 차단');
  assert(sim.apply(p.id, { kind: 'boxRelease', boxIndex: 0 }).ok, 'PC에서 준전설 내보내기');
  const sub2 = sim.apply(p.id, { kind: 'subLegend' });
  assert(sub2.ok && sub2.battle?.view.foe.species === 'mirim', '내보내기 후 준전설 미림 재등장');
  sim.apply(p.id, { kind: 'battleRun' });

  // 2) 골드 보물 상자 지급 검증
  const goldChest = MAPS.fog_labyrinth.objects.find((o) => o.properties?.find((pr) => pr.name === 'loot')?.value === 'gold');
  assert(goldChest, '안개 숲의 미로에 골드 보물 상자 존재');
  p.x = goldChest!.x; p.y = goldChest!.y;
  const gBefore = p.gold;
  const lootR = sim.apply(p.id, { kind: 'loot', objectId: goldChest!.id });
  assert(lootR.ok && lootR.data?.item === 'gold' && p.gold > gBefore, '골드 보물 상자 수령 정상 작동');

  // 3) 루미 능력치·제거된 회복 기술 자동 정상화 검증
  const inflated = makeCreature('saerok', 30);
  inflated.ivs = { hp: 99, atk: 99, def: 99, spAtk: 99, spDef: 99, spd: 99 };
  inflated.evs = { hp: 252, atk: 252, def: 252, spAtk: 252, spDef: 252, spd: 252 };
  inflated.hp = 9999;
  inflated.moves = ['photosynth', 'tackle'];
  const simNorm = new FarmSimulation(MAPS);
  const pNorm = simNorm.addPlayer('tester_norm', '정상화', 'm1', { v: 1, name: '정상화', look: 'm1', gold: 500, energy: 270, maxEnergy: 270, inventory: [], party: [inflated], box: [], bag: {}, badges: [], defeated: [], seen: [], caught: [], bin: [], farm: { tiles: [], removed: [], placed: [] }, savedAt: Date.now() });
  const c0 = pNorm.party[0];
  const evSum = Object.values(c0.evs!).reduce((a, b) => a + b, 0);
  assert(c0.ivs!.hp <= 31 && evSum <= 510 && c0.hp <= 200, '과도한 IV/EV/HP 자동 정상화');
  assert(!c0.moves.includes('photosynth'), '비힐러 루미의 제거된 회복 기술 자동 교체');
  log('신규 챌린지 미로 · 준전설 1마리 제한/내보내기 재등장 · 골드 상자 · 능력치 정상화 검증 통과');

  // 4) 묘목 구매 · 심기 · 성장(2일) · 열매/나뭇가지 수확 · 나뭇가지 도구 제작 검증
  const simTree = new FarmSimulation(MAPS);
  const pt = simTree.addPlayer('tester_tree', '과수원', 'm1');
  pt.story = STORY.DONE;
  pt.gold = 2000;
  pt.map = 'town';
  assert(simTree.apply(pt.id, { kind: 'buy', shop: 'general', itemId: 'sapling_apple', qty: 1 }).ok, '소라네 루미 마트에서 별사과나무 묘목 구매');
  pt.map = 'farm';
  const sapSlot = pt.inventory.findIndex((s) => s.itemId === 'sapling_apple');
  let placedOk = false;
  for (let ty = 14; ty <= 28 && !placedOk; ty++) {
    for (let tx = 14; tx <= 34 && !placedOk; tx++) {
      pt.x = tx * 16 - 8; pt.y = ty * 16 + 8;
      if (simTree.apply(pt.id, { kind: 'place', slot: sapSlot, tx, ty }).ok) placedOk = true;
    }
  }
  assert(placedOk, '농장에 묘목 심기');
  const snap0 = simTree.snapshot(pt.id);
  const treeObj = snap0.placed?.find((o) => o.item === 'sapling_apple');
  assert(treeObj && treeObj.treeAge === 0 && !treeObj.fruitReady, '심은 직후 묘목 0일차');
  assert.equal(simTree.apply(pt.id, { kind: 'harvestTree', placedId: treeObj!.id }).reason, 'growing', '어린 묘목은 아직 수확 불가');
  simTree.newDay(false, false);
  simTree.newDay(false, false);
  const snap2 = simTree.snapshot(pt.id);
  const grownTree = snap2.placed?.find((o) => o.id === treeObj!.id);
  assert(grownTree && grownTree.treeAge === 2 && grownTree.fruitReady, '2일 성장 후 열매·나뭇가지 맺힘');
  assert(simTree.apply(pt.id, { kind: 'harvestTree', placedId: grownTree!.id }).ok, '성목에서 열매·나뭇가지 수확');
  const gotApple = pt.inventory.reduce((n, s) => n + (s.itemId === 'apple_fruit' ? s.quantity : 0), 0);
  const gotTwig = pt.inventory.reduce((n, s) => n + (s.itemId === 'twig' ? s.quantity : 0), 0);
  assert(gotApple >= 2 && gotTwig >= 2, '별사과 및 나뭇가지 수확 확인');
  // 나뭇가지 + 돌로 괭이 직접 제작 검증
  const freeSlot = pt.inventory.findIndex((s) => !s.itemId);
  pt.inventory[freeSlot].itemId = 'twig'; pt.inventory[freeSlot].quantity = 4;
  const freeSlot2 = pt.inventory.findIndex((s) => !s.itemId);
  pt.inventory[freeSlot2].itemId = 'stone'; pt.inventory[freeSlot2].quantity = 3;
  assert(simTree.apply(pt.id, { kind: 'craft', recipe: 'hoe_twig', times: 1 }).ok, '나뭇가지로 괭이 제작 성공');
  log('묘목 구매·심기·2일 성장·매일 열매/나뭇가지 수확·나뭇가지 도구 제작 검증 통과');

  // 5) 초전설 9종 정면·뒷모습 에셋 및 9종 개별 고유기(오로라 노바 포함) 검증
  const manifest = JSON.parse(readFileSync('client/public/assets/manifest.json', 'utf8')) as {
    lumiBig?: Record<string, string>;
    lumiHd?: Record<string, { path: string; frameWidth: number; frames: number; legend?: boolean; back?: boolean }>;
  };
  const superLegends = [
    ['byeolmuri', 'star_rain', 'starstorm'],
    ['onnuri', 'genesis', 'genesis'],
    ['stella', 'aurora_nova', 'auroranova'],
    ['haerang', 'abyss_surge', 'abyss'],
    ['hwaryun', 'inferno', 'inferno'],
    ['hwiram', 'sky_lance', 'skylance'],
    ['narin', 'moon_charm', 'mooncharm'],
    ['banseok', 'tectonic', 'tectonic'],
    ['cheongyeop', 'world_tree', 'worldtree'],
  ] as const;
  const moveFxSrc = readFileSync('client/src/battle/MoveFx.ts', 'utf8');
  for (const [id, mv, fx] of superLegends) {
    assert(manifest.lumiBig?.[id] && manifest.lumiBig?.[`${id}_back`], `${id} 정면·뒷모습 96px 시트 매니페스트 등록`);
    assert(manifest.lumiHd?.[id]?.legend && manifest.lumiHd?.[`${id}_back`]?.back, `${id} 정면·뒷모습 192px HD 시트 등록`);
    assert(SPECIES[id].learnset.some(([, m]) => m === mv), `${id} 고유기 ${mv} 습득 확인`);
    assert.equal(MOVES[mv]?.fx, fx, `${mv} 전용 연출 ${fx} 연결`);
    assert(moveFxSrc.includes(`fx_${fx}(`), `MoveFx.ts 에 fx_${fx} 구현 존재`);
  }
  // 고유기 연출에는 기술 이름 컷인이 박혀 있으므로 다른 기술이 빌려 쓰면 안 됨 (트릭룸에 '별빛 폭우'가 뜨던 버그)
  for (const m of Object.values(MOVES)) {
    const owner = superLegends.find(([, , fx]) => fx === m.fx);
    assert(!owner || owner[1] === m.id, `${m.name} 이(가) 고유기 연출 ${m.fx} 을(를) 빌려 씀`);
    assert(!m.fx || moveFxSrc.includes(`fx_${m.fx}(`), `${m.name} 연출 ${m.fx} 구현 존재`);
  }
  log('초전설 9종 정면·전용 뒷모습 시트 및 9종 개별 고유기 시네마틱 연출 검증 통과');
}

console.log('\n🎉 모든 최신 컨텐츠 및 보안 시뮬레이션 검증 통과!');
