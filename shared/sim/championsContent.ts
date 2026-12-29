// 포켓몬 챔피언스 기반 6대 엔드게임 · 소셜 시스템 공용 규칙
//  1. 협동 레이드 보스  2. 배틀 타워 & BP 교환소  3. 루미 교배(부화장) & 알 부화
//  4. 일일 의뢰 게시판 & 길드 공동 미션  5. 시즌제 축제  6. 집·농장 하우징 & 좋아요 랭킹
import { MOVES, SPECIES } from '../data';
import BREEDING from '../data/breeding.json';
import type {
  CreatureInst,
  DailyQuestItem,
  DailyQuestState,
  EggInst,
  GuildMission,
  LumiType,
  NatureId,
  PlayerState,
  Season,
  StatBlock,
  StatKey,
  TrainerDef,
} from '../types';
import { MAX_LEVEL, makeCreature, restorePp } from './Battle';
import { ensureCreatureRpg } from './lumiRpg';

// ── 날짜 / 주차 / 시간 키 ────────────────────────────────
export function todayKey(now = Date.now()): string {
  const d = new Date(now + 9 * 3600_000); // KST
  return d.toISOString().slice(0, 10);
}
export function weekKey(now = Date.now()): string {
  const d = new Date(now + 9 * 3600_000);
  const jan1 = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const wk = Math.ceil(((d.getTime() - jan1.getTime()) / 86400_000 + jan1.getUTCDay() + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(wk).padStart(2, '0')}`;
}
export function hourRaidKey(now = Date.now()): string {
  const d = new Date(now + 9 * 3600_000);
  return `${d.toISOString().slice(0, 13)}`; // 매시 정각 갱신 (YYYY-MM-DDTHH)
}

// ── 1. 협동 레이드 보스 ──────────────────────────────────
export const RAID_BOSS_POOL: { species: string; level: number; maxHp: number; title: string }[] = [
  { species: 'hwaryun', level: 60, maxHp: 9000, title: '🔥 폭주 화륜 (불꽃의 화신)' },
  { species: 'haerang', level: 60, maxHp: 9000, title: '🌊 폭주 해랑 (심해의 수호신)' },
  { species: 'banseok', level: 60, maxHp: 9500, title: '⛰️ 폭주 반석 (대지의 거신)' },
  { species: 'hwiram', level: 60, maxHp: 8500, title: '🌪️ 폭주 휘람 (질풍의 지배자)' },
  { species: 'byeolmuri', level: 65, maxHp: 11000, title: '✨ 폭주 별무리 (성좌의 군주)' },
  { species: 'stella', level: 68, maxHp: 12000, title: '🌟 폭주 스텔라 (별빛의 여신)' },
  { species: 'coralia', level: 100, maxHp: 18000, title: '🌊 폭주 코랄리아 (솔라리스 심해 여왕 · Lv.100)' },
  { species: 'eclipsa', level: 130, maxHp: 26000, title: '🌑 폭주 이클립사 (월식의 흑룡 · Lv.130)' },
  { species: 'solarion', level: 145, maxHp: 35000, title: '☀️ 폭주 솔라리온 (태양 성좌의 화신 · Lv.145)' },
];

export function raidSpecForHour(key = hourRaidKey()) {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  const pick = RAID_BOSS_POOL[h % RAID_BOSS_POOL.length];
  const sp = SPECIES[pick.species] ?? Object.values(SPECIES)[0];
  return { ...pick, species: sp.id, name: sp.name, type: sp.type };
}

export function raidRewardsFor(damage: number, defeated: boolean, isTop: boolean): { gold: number; bp: number; items: Record<string, number> } {
  if (damage <= 0) return { gold: 0, bp: 0, items: {} };
  const baseGold = defeated ? 4500 : 1800;
  const baseBp = defeated ? 70 : 30;
  const dmgBonus = Math.min(4000, Math.floor(damage * 1.5));
  const items: Record<string, number> = defeated
    ? { star_ball: isTop ? 3 : 2, max_potion: 2 }
    : { hyper_ball: 2 };
  if (defeated && (isTop || damage >= 600)) items.shiny_lumi_ball = 1;
  return {
    gold: baseGold + dmgBonus + (isTop ? 2000 : 0),
    bp: baseBp + (isTop ? 50 : 0),
    items,
  };
}

// ── 2. 배틀 타워 (포켓몬 챔피언스 Lv.50 룰 & BP 교환소) ───
export const TOWER_TIERS: { min: number; name: string; badge: string; color: string }[] = [
  { min: 50, name: '✨ 성좌급', badge: 'ASTRAL', color: '#38bdf8' },
  { min: 30, name: '👑 챔피언급', badge: 'CHAMPION', color: '#eab308' },
  { min: 20, name: '🟣 마스터볼급', badge: 'MASTER', color: '#9333ea' },
  { min: 10, name: '🟡 하이퍼볼급', badge: 'HYPER', color: '#ca8a04' },
  { min: 6, name: '🔵 슈퍼볼급', badge: 'SUPER', color: '#2563eb' },
  { min: 3, name: '🔴 루미볼급', badge: 'LUMI', color: '#dc2626' },
  { min: 0, name: '⚪ 비기너급', badge: 'BEGINNER', color: '#64748b' },
];

export function tierForStreak(streak: number) {
  return TOWER_TIERS.find((t) => streak >= t.min) ?? TOWER_TIERS[TOWER_TIERS.length - 1];
}

export function towerBpReward(floor: number): { bp: number; gold: number; isBoss: boolean } {
  const isBoss = floor > 0 && floor % 10 === 0;
  const bp = isBoss ? 40 + floor * 2 : 10 + Math.min(30, Math.floor(floor * 1.5));
  const gold = isBoss ? 3000 + floor * 100 : 500 + floor * 60;
  return { bp, gold, isBoss };
}

const CHAMP_TAC_MOVES = ['protect', 'fake_out', 'swords_dance', 'nasty_plot', 'dragon_dance', 'will_o_wisp', 'thunder_wave', 'tailwind', 'trick_room', 'ice_beam_c'];

/** 배틀 타워 Lv.50 상대 트레이너 + 파티 생성 (10/20/30/50연승 타워 타이쿤 보스 포함) */
export function makeTowerEncounter(floor: number, rand: () => number): { tr: TrainerDef; foes: CreatureInst[] } {
  const isBoss = floor % 10 === 0;
  const allSp = Object.values(SPECIES).filter((s) => !s.boss && (isBoss || !s.legend));
  const strongSp = allSp.filter((s) => !s.evolves); // 최종 진화체 위주
  const pool = strongSp.length >= 6 ? strongSp : allSp;
  const count = isBoss ? 3 : floor >= 6 ? 3 : 2;
  const foes: CreatureInst[] = [];
  for (let i = 0; i < count; i++) {
    const sp = pool[Math.floor(rand() * pool.length)];
    const c = makeCreature(sp.id, 50, rand, { allowShiny: false, guaranteedV: isBoss ? 5 : Math.min(4, 1 + Math.floor(floor / 5)) });
    // 챔피언스 전술 기술 1~2개 부여
    const tac = CHAMP_TAC_MOVES[Math.floor(rand() * CHAMP_TAC_MOVES.length)];
    if (MOVES[tac] && !c.moves.includes(tac)) {
      if (c.moves.length >= 4) c.moves[c.moves.length - 1] = tac;
      else c.moves.push(tac);
      restorePp(c);
    }
    foes.push(c);
  }
  const names = isBoss
    ? ['타워 타이쿤 레온', '챔피언 시로', '전설의 승부사 카이', '성좌 마스터 아리아']
    : ['에이스 트레이너 민수', '전략가 서연', '베테랑 도윤', '엘리트 유진', '스피드스터 재민', '챔피언 지망생 하은'];
  const name = names[(floor - 1) % names.length];
  const tr: TrainerDef = {
    id: `tower_f${floor}`,
    name,
    title: isBoss ? `👑 배틀 타워 ${floor}연승 보스` : `🗼 배틀 타워 ${floor}연승 도전자`,
    sprite: isBoss ? 'leader' : 'juni',
    map: 'tower',
    sight: 0,
    team: foes.map((f) => [f.species, 50]),
    reward: towerBpReward(floor).gold,
    intro: [],
    defeat: [],
    after: [],
  };
  return { tr, foes };
}

export interface BpShopItem {
  id: string;
  name: string;
  cost: number;
  kind: 'item' | 'tm';
  itemId?: string;
  moveId?: string;
  desc: string;
}

export const BP_SHOP: BpShopItem[] = [
  { id: 'tm_protect', name: '📀 기술머신 [방어]', cost: 25, kind: 'tm', moveId: 'protect', desc: '선두 루미에게 우선도 +4 완벽 방어 기술 [방어]를 가르칩니다.' },
  { id: 'tm_fake_out', name: '📀 기술머신 [속이다]', cost: 30, kind: 'tm', moveId: 'fake_out', desc: '선두 루미에게 첫 턴 100% 풀죽음 초선공기 [속이다]를 가르칩니다.' },
  { id: 'tm_trick_room', name: '📀 기술머신 [트릭룸]', cost: 35, kind: 'tm', moveId: 'trick_room', desc: '선두 루미에게 5턴 속도 반전 기술 [트릭룸]을 가르칩니다.' },
  { id: 'tm_tailwind', name: '📀 기술머신 [순풍]', cost: 30, kind: 'tm', moveId: 'tailwind', desc: '선두 루미에게 4턴 스피드 2배 기술 [순풍]을 가르칩니다.' },
  { id: 'tm_swords_dance', name: '📀 기술머신 [칼춤]', cost: 30, kind: 'tm', moveId: 'swords_dance', desc: '선두 루미에게 공격 2단계 상승 [칼춤]을 가르칩니다.' },
  { id: 'tm_nasty_plot', name: '📀 기술머신 [나쁜음모]', cost: 30, kind: 'tm', moveId: 'nasty_plot', desc: '선두 루미에게 특공 2단계 상승 [나쁜음모]를 가르칩니다.' },
  { id: 'tm_dragon_dance', name: '📀 기술머신 [용의춤]', cost: 40, kind: 'tm', moveId: 'dragon_dance', desc: '선두 루미에게 공격·스피드 동시 상승 [용의춤]을 가르칩니다.' },
  { id: 'tm_will_o_wisp', name: '📀 기술머신 [도깨비불]', cost: 25, kind: 'tm', moveId: 'will_o_wisp', desc: '선두 루미에게 화상 유발기 [도깨비불]을 가르칩니다.' },
  { id: 'tm_thunder_wave', name: '📀 기술머신 [전기자석파]', cost: 25, kind: 'tm', moveId: 'thunder_wave', desc: '선두 루미에게 마비 유발기 [전기자석파]를 가르칩니다.' },
  { id: 'tm_sleep_spore', name: '📀 기술머신 [버섯포자]', cost: 35, kind: 'tm', moveId: 'sleep_spore', desc: '선두 루미에게 수면 유발기 [버섯포자]를 가르칩니다.' },
  { id: 'tm_ice_beam_c', name: '📀 기술머신 [냉동빔]', cost: 35, kind: 'tm', moveId: 'ice_beam_c', desc: '선두 루미에게 빙결 15% 특수기 [냉동빔]을 가르칩니다.' },
  { id: 'bp_silver_cap', name: '🪙 은왕관 (IV 31 특훈)', cost: 30, kind: 'item', itemId: 'silver_cap', desc: '원하는 능력치 1개의 개체치를 31(V)로 끌어올립니다.' },
  { id: 'bp_gold_cap', name: '👑 금왕관 (올 6V 특훈)', cost: 90, kind: 'item', itemId: 'gold_cap', desc: '모든 능력치의 개체치를 한 번에 31(6V)로 완성합니다.' },
  { id: 'bp_ability_cap', name: '💊 특성 캡슐', cost: 25, kind: 'item', itemId: 'ability_capsule', desc: '루미의 특성을 다른 고유 특성으로 변경합니다.' },
  { id: 'bp_life_orb', name: '🔮 생명의구슬', cost: 35, kind: 'item', itemId: 'held_life_orb', desc: '지닌 루미의 기술 위력 +30%.' },
  { id: 'bp_choice_scarf', name: '🧣 구애스카프', cost: 35, kind: 'item', itemId: 'held_choice_scarf', desc: '지닌 루미의 스피드 +40%.' },
  { id: 'bp_shiny_ball', name: '✨ 랜덤 이로치 루미 볼', cost: 140, kind: 'item', itemId: 'shiny_lumi_ball', desc: '가방에서 열면 Lv.10 확정 이로치 루미 1마리 획득!' },
];

// ── 3. 루미 교배(부화장) & 알 부화 ───────────────────────
const STAT_KEYS: StatKey[] = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'spd'];

/** 진화 전 기본 종 찾기 (진화체를 교배해도 아기 루미 종으로 태어남) */
export function baseSpeciesOf(speciesId: string): string {
  let cur = speciesId;
  for (let depth = 0; depth < 4; depth++) {
    const pre = Object.values(SPECIES).find((s) => s.evolves?.to === cur);
    if (!pre) break;
    cur = pre.id;
  }
  return cur;
}

/** 교배 문서(shared/data/breeding.json): 종의 알 그룹 (주 타입 기준, 개별 지정 우선) */
export function eggGroupsOf(speciesId: string): string[] {
  const sp = SPECIES[speciesId];
  if (!sp) return [];
  const ov = (BREEDING.groupOverride as Record<string, string[]>)[speciesId] ?? (BREEDING.groupOverride as Record<string, string[]>)[baseSpeciesOf(speciesId)];
  if (ov) return ov;
  const types = String(sp.type).replace(/\(.*\)/, '').split('/');
  return Object.entries(BREEDING.groups).filter(([, g]) => g.types.some((t) => types.includes(t))).map(([k]) => k);
}
/** 교배 가능 여부 + 안 되는 이유 */
export function breedCheck(a: string, b: string): { ok: true } | { ok: false; reason: string } {
  const spA = SPECIES[a], spB = SPECIES[b];
  if (!spA || !spB) return { ok: false, reason: 'invalid-species' };
  if (BREEDING.banLegend.includes(spA.legend ?? '') || BREEDING.banLegend.includes(spB.legend ?? '')) return { ok: false, reason: 'no-legend-breed' };
  if ((BREEDING.noBreed as string[]).includes(baseSpeciesOf(a)) || (BREEDING.noBreed as string[]).includes(baseSpeciesOf(b))) return { ok: false, reason: 'no-breed-species' };
  if (baseSpeciesOf(a) === baseSpeciesOf(b)) return { ok: true };
  const gb = eggGroupsOf(b);
  return eggGroupsOf(a).some((g) => gb.includes(g)) ? { ok: true } : { ok: false, reason: 'egg-group' };
}

export function createBreedingEgg(parentA: CreatureInst, parentB: CreatureInst, rand: () => number): { ok: true; egg: EggInst } | { ok: false; reason: string } {
  const chk = breedCheck(parentA.species, parentB.species);
  if (!chk.ok) return chk;
  ensureCreatureRpg(parentA);
  ensureCreatureRpg(parentB);
  const babySp = baseSpeciesOf(parentA.species);
  // 4개 능력치 IV를 부모에게서 직접 유전! (고개체 육성 핵심)
  const ivs: StatBlock = {
    hp: Math.floor(rand() * 32), atk: Math.floor(rand() * 32), def: Math.floor(rand() * 32),
    spAtk: Math.floor(rand() * 32), spDef: Math.floor(rand() * 32), spd: Math.floor(rand() * 32),
  };
  const shuffled = [...STAT_KEYS].sort(() => rand() - 0.5);
  for (let i = 0; i < 4; i++) {
    const k = shuffled[i];
    const fromA = rand() < 0.5;
    ivs[k] = (fromA ? parentA.ivs?.[k] : parentB.ivs?.[k]) ?? ivs[k];
  }
  const nature: NatureId = (rand() < 0.5 ? parentA.nature : parentB.nature) ?? 'hardy';
  // 이로치 확률: 기본 2배(1/64), 부모 중 이로치가 있으면 4배(1/32)!
  const shinyChance = parentA.shiny || parentB.shiny ? 1 / 32 : 1 / 64;
  const shiny = rand() < shinyChance;
  // 유전기: 부모가 챔피언스 전술 기술을 알고 있으면 아기에게 물려줌
  const eggMove = [...parentA.moves, ...parentB.moves].find((m) => CHAMP_TAC_MOVES.includes(m));
  const egg: EggInst = {
    id: `egg_${Date.now().toString(36)}_${Math.floor(rand() * 9999).toString(36)}`,
    species: babySp,
    steps: 0,
    needSteps: 80,
    ivs,
    nature,
    shiny,
    eggMove,
    parents: [SPECIES[parentA.species].name, SPECIES[parentB.species].name],
  };
  return { ok: true, egg };
}

export function hatchEggToCreature(egg: EggInst, rand: () => number): CreatureInst {
  const c = makeCreature(egg.species, 1, rand, { forceShiny: egg.shiny });
  c.ivs = { ...egg.ivs };
  c.nature = egg.nature;
  c.shiny = egg.shiny;
  if (egg.eggMove && MOVES[egg.eggMove] && !c.moves.includes(egg.eggMove)) {
    if (c.moves.length >= 4) c.moves[0] = egg.eggMove;
    else c.moves.push(egg.eggMove);
  }
  restorePp(c);
  return c;
}

// ── 4. 일일 의뢰 게시판 & 길드 주간 공동 미션 ────────────
const DAILY_POOL: Omit<DailyQuestItem, 'progress' | 'claimed'>[] = [
  { id: 'dq_catch_3', kind: 'catch', title: '야생 루미 3마리 포획하기', goal: 3, gold: 1200, bp: 15, item: 'hyper_ball', itemQty: 2 },
  { id: 'dq_battle_3', kind: 'battle', title: '루미 배틀 3회 승리하기', goal: 3, gold: 1000, bp: 15, item: 'super_potion', itemQty: 2 },
  { id: 'dq_harvest_5', kind: 'harvest', title: '농장 · 마을 작물 5개 수확하기', goal: 5, gold: 900, bp: 10, item: 'energy_drink', itemQty: 3 },
  { id: 'dq_mine_5', kind: 'mine', title: '바위 · 광맥 5회 채광하기', goal: 5, gold: 1000, bp: 10, item: 'star_ball', itemQty: 1 },
  { id: 'dq_fish_3', kind: 'fish', title: '물가에서 낚시 3회 성공하기', goal: 3, gold: 1100, bp: 15, item: 'max_potion', itemQty: 1 },
  { id: 'dq_tower_2', kind: 'tower', title: '배틀 타워 2승 달성하기', goal: 2, gold: 1500, bp: 25, item: 'silver_cap', itemQty: 1 },
];

export function ensureDailyQuests(p: PlayerState, now = Date.now()): DailyQuestState {
  const dk = todayKey(now);
  if (p.dailyQuests && p.dailyQuests.dateKey === dk && p.dailyQuests.items.length >= 4) return p.dailyQuests;
  let h = 0;
  for (let i = 0; i < dk.length; i++) h = (h * 33 + dk.charCodeAt(i)) >>> 0;
  const picked: DailyQuestItem[] = [];
  for (let k = 0; k < 4; k++) {
    const base = DAILY_POOL[(h + k) % DAILY_POOL.length];
    picked.push({ ...base, progress: 0, claimed: false });
  }
  p.dailyQuests = { dateKey: dk, items: picked };
  return p.dailyQuests;
}

export function bumpDailyQuest(p: PlayerState, kind: DailyQuestItem['kind'], amount = 1) {
  const dq = ensureDailyQuests(p);
  for (const it of dq.items) {
    if (it.accepted && it.kind === kind && it.progress < it.goal) it.progress = Math.min(it.goal, it.progress + amount);
  }
}

export function freshGuildMissions(): GuildMission[] {
  return [
    { id: 'gm_catch', kind: 'catch', title: '길드 합산 야생 루미 25마리 포획', goal: 25, progress: 0, gold: 3000, bp: 45 },
    { id: 'gm_battle', kind: 'battle', title: '길드 합산 배틀 20회 승리', goal: 20, progress: 0, gold: 3500, bp: 50 },
    { id: 'gm_harvest', kind: 'harvest', title: '길드 합산 작물 35개 수확', goal: 35, progress: 0, gold: 2500, bp: 35 },
    { id: 'gm_raid', kind: 'raid', title: '길드 합산 협동 레이드 3,000 데미지', goal: 3000, progress: 0, gold: 5000, bp: 80 },
  ];
}

// ── 5. 시즌제 축제 (봄 · 여름 · 가을 · 겨울) ─────────────
export interface FestivalTask {
  id: string;
  title: string;
  desc: string;
  gold: number;
  bp: number;
  item: string;
  itemQty: number;
  check: (p: PlayerState) => { cur: number; goal: number };
}
export interface FestivalDef {
  season: Season;
  name: string;
  emoji: string;
  banner: string;
  themeColor: string;
  tasks: FestivalTask[];
}

export const SEASONAL_FESTIVALS: Record<Season, FestivalDef> = {
  spring: {
    season: 'spring', name: '별빛 꽃축제', emoji: '🌸', themeColor: '#ec4899',
    banner: '따스한 봄바람과 함께 꽃잎이 흩날리는 별빛 꽃축제! 도감과 농사를 채워 시즌 보상을 받으세요.',
    tasks: [
      { id: 'fest_spring_1', title: '🌸 봄꽃 농부 인증', desc: '루미 도감에 5종 이상 포획 등록', gold: 2000, bp: 25, item: 'star_ball', itemQty: 2, check: (p) => ({ cur: p.caught.length, goal: 5 }) },
      { id: 'fest_spring_2', title: '💐 봄날의 파트너 교감', desc: '알 1개 이상 부화시키거나 배지 1개 획득', gold: 3500, bp: 45, item: 'max_potion', itemQty: 3, check: (p) => ({ cur: p.badges.length, goal: 1 }) },
    ],
  },
  summer: {
    season: 'summer', name: '한여름 대어 낚시대회', emoji: '🎣', themeColor: '#0ea5e9',
    banner: '푸른 파도와 시원한 바닷바람! 낚시와 배틀로 여름 축제 챔피언 트로피에 도전하세요.',
    tasks: [
      { id: 'fest_summer_1', title: '🐟 강태공 출격', desc: '생활 도감 낚시 3종 이상 기록', gold: 2500, bp: 30, item: 'tide_ball', itemQty: 3, check: (p) => ({ cur: Object.keys(p.lifeDex?.fish ?? {}).length, goal: 3 }) },
      { id: 'fest_summer_2', title: '🌊 한여름 배틀 마니아', desc: '배틀 타워 또는 트레이너 3승 이상', gold: 4000, bp: 50, item: 'star_ball', itemQty: 2, check: (p) => ({ cur: p.defeated.length + (p.tower?.wins ?? 0), goal: 3 }) },
    ],
  },
  fall: {
    season: 'fall', name: '풍년 대수확제', emoji: '🎃', themeColor: '#ea580c',
    banner: '황금빛 들녘의 풍성한 수확을 축하하는 가을 대수확제! 농사·채광 도감 보상을 챙기세요.',
    tasks: [
      { id: 'fest_fall_1', title: '🌾 황금빛 수확', desc: '생활 도감 농사 3종 이상 기록', gold: 2500, bp: 30, item: 'hyper_ball', itemQty: 3, check: (p) => ({ cur: Object.keys(p.lifeDex?.farm ?? {}).length, goal: 3 }) },
      { id: 'fest_fall_2', title: '⛏️ 대지의 광부', desc: '생활 도감 채광 3종 이상 기록', gold: 4000, bp: 55, item: 'silver_cap', itemQty: 1, check: (p) => ({ cur: Object.keys(p.lifeDex?.mine ?? {}).length, goal: 3 }) },
    ],
  },
  winter: {
    season: 'winter', name: '눈꽃 재즈 페스티벌', emoji: '❄️', themeColor: '#3b82f6',
    banner: '🎷 겨울 재즈 BGM과 함께 즐기는 로맨틱 눈꽃 페스티벌! 특별 보상과 별빛 루미볼을 받아가세요!',
    tasks: [
      { id: 'fest_winter_1', title: '🎷 눈꽃 재즈 감상객', desc: '루미 1마리 이상과 함께 겨울 페스티벌 참가', gold: 2500, bp: 35, item: 'energy_drink', itemQty: 5, check: (p) => ({ cur: p.party.length, goal: 1 }) },
      { id: 'fest_winter_2', title: '❄️ 별빛 겨울 챔피언', desc: '배지 2개 이상 또는 배틀 타워 2승 달성', gold: 5000, bp: 75, item: 'star_ball', itemQty: 3, check: (p) => ({ cur: p.badges.length + (p.tower?.wins ?? 0), goal: 2 }) },
    ],
  },
};

/** 서리 마을 눈꽃 축제: 마을 사이드 퀘스트 [눈꽃 축제 준비]를 깨면 열림 */
export const FROST_FESTIVAL_FLAG = 'side_frost_festival';
export const FROST_FESTIVAL_FIBER = 10;

// ── 6. 집 · 농장 하우징 확장 카탈로그 ────────────────────
export interface HousingCatalogItem {
  id: string;
  kind: 'wall' | 'floor' | 'furniture';
  name: string;
  price: number;
  emoji: string;
  color: string;
  desc: string;
}

export const HOUSING_CATALOG: HousingCatalogItem[] = [
  { id: 'wall_starlight', kind: 'wall', name: '🌌 별빛 은하수 벽지', price: 1800, emoji: '🌌', color: '#1e2a56', desc: '내 집 벽을 밤하늘 은하수 패턴으로 꾸밉니다.' },
  { id: 'wall_winter', kind: 'wall', name: '❄️ 겨울 눈꽃 통나무 벽지', price: 1800, emoji: '❄️', color: '#2c4868', desc: '따스한 겨울 산장 분위기의 눈꽃 벽지입니다.' },
  { id: 'wall_sakura', kind: 'wall', name: '🌸 봄꽃 파스텔 벽지', price: 1500, emoji: '🌸', color: '#f4c8dc', desc: '화사한 분홍빛 벚꽃 감성 벽지입니다.' },
  { id: 'wall_royal', kind: 'wall', name: '👑 챔피언 로열 골드 벽지', price: 3200, emoji: '👑', color: '#4c265e', desc: '금빛 문양이 수놓인 최고급 벨벳 벽지입니다.' },
  { id: 'floor_marble', kind: 'floor', name: '🏛️ 로열 대리석 바닥', price: 2000, emoji: '🏛️', color: '#e6e0d4', desc: '광택이 흐르는 고급 대리석 타일 바닥입니다.' },
  { id: 'floor_snow', kind: 'floor', name: '💎 크리스탈 눈꽃 바닥', price: 2200, emoji: '💎', color: '#cce8f8', desc: '겨울 시즌 한정 얼음 결정 무늬 바닥입니다.' },
  { id: 'floor_oak', kind: 'floor', name: '🪵 고급 헤링본 원목 바닥', price: 1500, emoji: '🪵', color: '#9c6838', desc: '포근하고 세련된 원목 마루 바닥입니다.' },
  { id: 'furn_lumi_plush', kind: 'furniture', name: '🧸 스타팅 루미 봉제인형 세트', price: 1200, emoji: '🧸', color: '#ff8a65', desc: '새록·찰랑·모락 대형 인형 컬렉션! 하우징 점수 +10.' },
  { id: 'furn_trophy', kind: 'furniture', name: '🏆 황금 챔피언 트로피', price: 2500, emoji: '🏆', color: '#facc15', desc: '루미 리그와 배틀 타워의 영광을 기념하는 순금 트로피!' },
  { id: 'furn_tree', kind: 'furniture', name: '🎄 겨울 별빛 크리스마스 트리', price: 2000, emoji: '🎄', color: '#16a34a', desc: '반짝이는 별 장식이 달린 겨울 시즌 대형 트리!' },
  { id: 'furn_fountain', kind: 'furniture', name: '⛲ 정원 별빛 분수대', price: 2800, emoji: '⛲', color: '#38bdf8', desc: '맑은 물줄기가 솟아오르는 고급 정원 분수대!' },
  { id: 'furn_piano', kind: 'furniture', name: '🎹 화이트 그랜드 피아노', price: 3500, emoji: '🎹', color: '#f8fafc', desc: '겨울 재즈 선율이 어울리는 우아한 그랜드 피아노!' },
];

export const ALL_TERA_TYPES: LumiType[] = ['노말', '풀', '물', '불', '땅', '바람', '빛', '요정', '격투', '암흑', '드래곤', '얼음', '전기', '강철', '에스퍼', '독'];

// ── 1-b. 도로 맥스 레이드 둥지 (빛기둥) ─────────────────────
//   - 매시 정각마다 도로 몇 곳에 빛기둥이 솟고, 40분 동안만 열림 (시간 안에 도전해야 함)
//   - 보스 = 그 도로에 사는 루미의 최종 진화형, 레벨 = 그 도로 최고 레벨 + 8
//   - 최대 4명 파티: HP 0 → 모두 경험치 · 파티장은 루미볼로 포획 · 포획 성공 시 나머지는 레벨대 골드
export const RAID_DEN_OPEN_MS = 40 * 60_000;
export const RAID_DEN_MAX_MEMBERS = 4;

export interface RaidDenSpec {
  key: string; map: string; cellX: number; cellY: number;
  species: string; name: string; type: LumiType; level: number; maxHp: number;
  opensAt: number; closesAt: number;
}

const hashStr = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h; };
const finalFormOf = (id: string) => { let cur = id; for (let i = 0; i < 4; i++) { const nx = SPECIES[cur]?.evolves?.to; if (!nx || !SPECIES[nx]) break; cur = nx; } return cur; };

/** 이 도로에 지금 빛기둥이 있으면 그 정보 (서버 · 화면 모두 같은 결과가 나오도록 순수 함수) */
export function raidDenFor(
  map: string,
  objects: { type: string; properties?: { name: string; value: unknown }[] }[],
  grass: { day: [string, number, number, number][]; night: [string, number, number, number][] } | undefined,
  now = Date.now(),
): RaidDenSpec | null {
  if (!grass || !grass.day.length) return null;
  const hk = hourRaidKey(now);
  const h = hashStr(`${map}|${hk}`);
  if (h % 3 === 0) return null;   // 매시 도로 3곳 중 2곳꼴로 빛기둥
  const d = new Date(now + 9 * 3600_000);
  const opensAt = now - (d.getUTCMinutes() * 60_000 + d.getUTCSeconds() * 1000 + d.getUTCMilliseconds());
  const closesAt = opensAt + RAID_DEN_OPEN_MS;
  if (now >= closesAt) return null;
  const P = (o: { properties?: { name: string; value: unknown }[] }, n: string) => Number(o.properties?.find((q) => q.name === n)?.value);
  const spots = objects.filter((o) => o.type === 'tallgrass' || o.type === 'tuft')
    .map((o) => [P(o, 'cellX'), P(o, 'cellY')] as [number, number])
    .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
    .sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  if (!spots.length) return null;
  const [cellX, cellY] = spots[(h >>> 3) % spots.length];
  const rows = [...grass.day, ...grass.night].filter((r) => SPECIES[r[0]] && !SPECIES[r[0]].legend);
  if (!rows.length) return null;
  const pick = rows[(h >>> 7) % rows.length];
  const topLv = Math.max(...rows.map((r) => r[2]));
  const species = finalFormOf(pick[0]);
  const level = Math.min(MAX_LEVEL, topLv + 8);
  const sp = SPECIES[species];
  return { key: `${map}:${hk}`, map, cellX, cellY, species, name: sp.name, type: sp.type, level, maxHp: Math.round(400 + level * level * 2.2), opensAt, closesAt };
}

/** 포획 성공률 (파티장 루미볼 던지기) */
export const RAID_BALL_RATE: Record<string, number> = { lumi_ball: 0.35, super_ball: 0.5, hyper_ball: 0.65, star_ball: 0.85, astral_ball: 0.92, quick_ball: 0.5, moon_ball: 0.5, tide_ball: 0.5, leaf_ball: 0.5, ember_ball: 0.5, repeat_ball: 0.5, heavy_ball: 0.55, origin_ball: 1 };
/** 파티장이 잡았을 때 나머지 파티원이 받는 골드 */
export const raidHelperGold = (level: number) => 500 + level * 120;
