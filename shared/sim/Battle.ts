// 루미 배틀 엔진 (서버 권한). 순수 로직 — Phaser/DOM 의존 없음
// 포켓몬 스타일 6대 능력치(종족치·IV·EV·성격·이로치) · 물리/특수 · 특성 · 지닌 도구 · 노력치/학습장치 지원
import { ENCOUNTERS, ITEMS, MOVES, SPECIES, TRAINERS } from '../data';
import type { BattleLog, BattleUpdate, BattleView, BattleWeather, CreatureInst, CreatureView, LumiType, OmniMode, PlayerState, StatusCondition, TrainerDef } from '../types';
import {
  ABILITIES,
  BASE_SHINY_RATE,
  MAX_LEVEL,
  POWER_ITEM_EV,
  STAT_SHORT,
  addEv,
  calcStats,
  ensureCreatureRpg,
  evYieldOf,
  initCreatureRpg,
  moveDamageClass,
} from './lumiRpg';
export { MAX_LEVEL };
import { lifeDexSummary } from './lifeDex';
import { partyPassiveTotals } from './partyPassives';

export type Rand = () => number;

// ── 능력치 / 생성 ─────────────────────────────────────
export function stats(c: CreatureInst) {
  return calcStats(c);
}
export const expToNext = (level: number) =>
  level <= 100
    ? Math.floor(level * level * 4 + 10)
    : Math.floor(40010 + (level - 100) * (level - 100) * 6 + (level - 100) * 900);

export function movesAt(species: string, level: number) {
  const learned = SPECIES[species].learnset.filter(([lv]) => lv <= level).map(([, m]) => m);
  // 같은 기술이 배우는 표에 여러 번 있어도 한 번만 (마지막으로 배운 자리 기준) — 레벨 업 때와 같은 규칙
  const uniq = learned.filter((m, i) => learned.lastIndexOf(m) === i);
  return uniq.slice(-4);
}
/** 진화 직후: 진화한 모습의 표에서 fromLv ~ 지금 레벨에 배우는 기술을 익힘 (4개 넘으면 가장 오래된 기술을 잊음). 배운 기술 id 목록 */
export function learnOnEvolve(c: CreatureInst, fromLv: number): string[] {
  const got: string[] = [];
  for (const [lv, mv] of SPECIES[c.species].learnset) {
    if (lv < fromLv || lv > c.level || c.moves.includes(mv) || !MOVES[mv]) continue;
    const before = { moves: [...c.moves], pp: c.pp ? [...c.pp] : undefined };
    if (c.moves.length >= 4) c.moves.shift();
    c.moves.push(mv);
    syncPp(c, before);
    got.push(mv);
  }
  return got;
}
let uidSeq = 0;
export function makeCreature(
  species: string,
  level: number,
  rand: Rand = Math.random,
  opts?: { forceShiny?: boolean; allowShiny?: boolean; shinyRate?: number; guaranteedV?: number },
): CreatureInst {
  const c: CreatureInst = {
    uid: `${species}-${Date.now().toString(36)}-${(uidSeq++).toString(36)}`,
    species,
    level,
    exp: 0,
    hp: 0,
    moves: movesAt(species, level),
  };
  initCreatureRpg(c, rand, opts);
  c.hp = stats(c).maxHp;
  restorePp(c);
  return c;
}

// ── PP (기술 사용 횟수) ───────────────────────────────
/** 기술의 최대 PP (moves.json 의 pp, 없으면 위력으로 정함) */
export function maxPp(moveId: string) {
  const m = MOVES[moveId]; if (!m) return 0;
  if (m.pp != null) return m.pp;
  return m.power === 0 ? 20 : m.power >= 80 ? 10 : m.power >= 60 ? 15 : 30;
}
export function ppLeft(c: CreatureInst, i: number) { return c.pp?.[i] ?? maxPp(c.moves[i]); }
/** 기술 목록이 바뀐 뒤 PP 배열 맞추기 (남아 있던 기술은 PP 유지, 새 기술은 가득) */
export function syncPp(c: CreatureInst, before?: { moves: string[]; pp?: number[] }) {
  const old = new Map<string, number>();
  if (before) before.moves.forEach((m, i) => old.set(m, before.pp?.[i] ?? maxPp(m)));
  c.pp = c.moves.map((m) => old.get(m) ?? maxPp(m));
}
export function restorePp(c: CreatureInst) { c.pp = c.moves.map(maxPp); }
export function healAll(party: CreatureInst[]) { for (const c of party) { ensureCreatureRpg(c); c.hp = stats(c).maxHp; restorePp(c); } }
export const alive = (party: CreatureInst[]) => party.filter((c) => c.hp > 0);

export const STATUS_NAME: Record<StatusCondition, string> = {
  brn: '화상',
  par: '마비',
  slp: '수면',
  frz: '빙결',
  psn: '독',
};

/**
 * 옴니 링(별빛 테라스탈 · 별빛 각성) 사용 가능 여부:
 *  - 가능: 최종 진화 단계에 도달했거나 진화체가 없는 일반 루미 (!sp.evolves && !sp.legend)
 *  - 불가: 아직 진화가 남은 미진화 루미 (!!sp.evolves), 초전설·환상·준전설 루미 (!!sp.legend)
 */
export function canUseOmni(speciesId: string): { ok: boolean; reason?: string } {
  const sp = SPECIES[speciesId];
  if (!sp) return { ok: false, reason: '알 수 없는 루미입니다.' };
  if (sp.legend) return { ok: false, reason: '초전설·준전설 루미는 옴니 링을 사용할 수 없어요.' };
  if (sp.evolves) {
    const nextName = SPECIES[sp.evolves.to]?.name ?? '최종 진화';
    return { ok: false, reason: `최종 진화(${nextName} 등) 후 옴니 링 해금!` };
  }
  return { ok: true };
}

export function view(
  c: CreatureInst,
  extra?: {
    status?: StatusCondition | null;
    terastallized?: boolean;
    awakened?: boolean;
    stages?: StageBlock;
    hpOverride?: number;
    maxHpOverride?: number;
    levelOverride?: number;
  },
): CreatureView {
  ensureCreatureRpg(c);
  const s = SPECIES[c.species];
  const ab = c.ability ? ABILITIES[c.ability] : undefined;
  const teraType = c.teraType ?? s.type;
  const activeType = extra?.terastallized ? teraType : s.type;
  const omniCheck = canUseOmni(c.species);
  return {
    uid: c.uid,
    species: c.species,
    name: s.name,
    type: activeType,
    level: extra?.levelOverride ?? c.level,
    hp: extra?.hpOverride ?? c.hp,
    maxHp: extra?.maxHpOverride ?? stats(c).maxHp,
    exp: c.exp,
    expNext: expToNext(c.level),
    shiny: c.shiny,
    ability: c.ability,
    abilityName: ab?.name,
    nature: c.nature,
    heldItem: c.heldItem,
    status: extra?.status ?? null,
    teraType,
    terastallized: extra?.terastallized || undefined,
    awakened: extra?.awakened || undefined,
    canOmni: omniCheck.ok,
    omniBlockReason: omniCheck.ok ? undefined : omniCheck.reason,
    stages: extra?.stages ? { ...extra.stages } : undefined,
    moves: c.moves.map((id, i) => {
      const mv = MOVES[id];
      return {
        id,
        name: mv.name,
        type: mv.type,
        power: mv.power,
        category: mv.category,
        damageClass: moveDamageClass(mv),
        pp: ppLeft(c, i),
        maxPp: maxPp(id),
        priority: mv.priority,
        description: mv.description,
      };
    }),
  };
}
export function effectiveness(atk: LumiType, def: LumiType) { return ENCOUNTERS.typeChart[atk]?.[def] ?? 1; }

/** 기술을 고르기 전에 보여 주는 상성 안내 (초보자용) — 공격 기술은 상대 타입과의 배율, 변화 기술은 무엇을 하는지 */
export type MatchupTone = 'super' | 'normal' | 'weak' | 'none' | 'status';
export function matchupOf(move: { type: LumiType; category: string }, defType: LumiType): { tone: MatchupTone; label: string; eff: number } {
  if (move.category !== 'atk') {
    const label =
      move.category === 'heal' ? '자신 회복' :
      move.category === 'protect' ? '완벽 방어' :
      move.category === 'status' ? '상태이상' :
      move.category === 'weather' ? '날씨 변화' :
      move.category === 'trickRoom' ? '속도 반전' :
      move.category === 'tailwind' ? '아군 가속' :
      move.category.startsWith('buff') ? '자신 강화' : '상대 약화';
    return { tone: 'status', label, eff: 1 };
  }
  const eff = effectiveness(move.type, defType);
  if (eff === 0) return { tone: 'none', label: '효과 없음', eff };
  if (eff > 1) return { tone: 'super', label: '효과가 굉장함', eff };
  if (eff < 1) return { tone: 'weak', label: '효과가 별로임', eff };
  return { tone: 'normal', label: '효과가 있음', eff };
}

// ── 배틀 상태 ─────────────────────────────────────────
type StageBlock = { atk: number; def: number; spAtk: number; spDef: number; spd: number };
const freshStage = (): StageBlock => ({ atk: 0, def: 0, spAtk: 0, spDef: 0, spd: 0 });
/** 배틀 타워 AI 등급 (★0~5): 연승이 쌓일수록 더 똑똑해짐 */
export const towerAiSkill = (floor: number) => (floor >= 30 ? 5 : floor >= 20 ? 4 : floor >= 10 ? 3 : floor >= 6 ? 2 : floor >= 3 ? 1 : 0);
/** 배틀 타워 상대 레벨 보너스 (Lv.50 + α) */
export const towerLevelBonus = (floor: number) => [0, 2, 4, 6, 8, 10][towerAiSkill(floor)];

export interface BattleState {
  kind: 'wild' | 'trainer';
  mode?: 'wild' | 'trainer' | 'tower' | 'raid';
  trainerId?: string;
  tr?: TrainerDef;
  script?: 'rival';
  eventId?: string;
  /** 전설 사이드 스토리의 '길 막은 야생 루미' 싸움 (`퀘스트:단계`) — 이기거나 잡으면 그 단계 완료 */
  lqWild?: string;
  turn: number;
  dark?: boolean;
  bg: string;
  foes: CreatureInst[];
  foeIdx: number;
  myIdx: number;
  stage: { me: StageBlock; foe: StageBlock };
  over: boolean;
  participants: Set<string>;
  /** 내 루미가 쓰러져 다음 루미를 직접 골라야 하는 중 (고를 때까지 다른 행동 불가, 교체는 공짜) */
  mustSwitch?: boolean;
  /** 야생/일반 트레이너 회복 기술 사용 횟수 (사천왕·챔피언 제외 최대 1회 제한) */
  foeHealsUsed?: number;
  /** 이번 턴에 비공격(버프·변화) 기술로 기습(우선도>0) 공격을 피할 수 있는 상태 */
  statusGuard?: { me: boolean; foe: boolean };
  // ── 포켓몬 챔피언스 배틀 상태 ──
  status: { me: Record<string, StatusCondition | null>; foe: Record<string, StatusCondition | null> };
  statusTurns: { me: Record<string, number>; foe: Record<string, number> };
  protecting?: { me: boolean; foe: boolean };
  protectStreak: { me: number; foe: number };
  flinched?: { me: boolean; foe: boolean };
  /** 나와서 보낸 턴 수 (교체로 나온 턴은 세지 않음 → 처음 행동하는 턴이 0) */
  turnsOnField: { me: number; foe: number };
  /** 이번 턴 도중에 나온 쪽 — 턴이 끝나도 등장 턴 수를 올리지 않음 */
  enteredThisTurn?: { me: boolean; foe: boolean };
  weather: BattleWeather | null;
  weatherTurns: number;
  trickRoom: number;
  tailwind: { me: number; foe: number };
  omniUsed: { me: boolean; foe: boolean };
  terastallized: { me: string | null; foe: string | null };
  awakened: { me: string | null; foe: string | null };
  // ── 배틀 타워 & 협동 레이드 전용 ──
  towerFloor?: number;
  level50?: boolean;
  /** 배틀 타워: 등급이 오를수록 상대 루미 레벨 50 + 보너스 */
  foeLevelBonus?: number;
  /** 배틀 타워 AI: 직전에 교체했으면 한 턴 쉼 (교체 무한 반복 방지) */
  foeSwitchedTurn?: number;
  savedPartySnap?: { hp: number; pp?: number[] }[];
  raidId?: string;
  raidMaxHp?: number;
  raidDamageDealt?: number;
  raidTurnLimit?: number;
}
const stageMul = (s: number) => (s >= 0 ? (2 + s) / 2 : 2 / (2 - s));
const heldOf = (c: CreatureInst) => (c.heldItem ? ITEMS[c.heldItem]?.heldEffect : undefined);

export class BattleEngine {
  constructor(private rand: Rand) {}

  private freshChampionsFields() {
    return {
      status: { me: {}, foe: {} } as { me: Record<string, StatusCondition | null>; foe: Record<string, StatusCondition | null> },
      statusTurns: { me: {}, foe: {} } as { me: Record<string, number>; foe: Record<string, number> },
      protectStreak: { me: 0, foe: 0 },
      turnsOnField: { me: 0, foe: 0 },
      weather: null as BattleWeather | null,
      weatherTurns: 0,
      trickRoom: 0,
      tailwind: { me: 0, foe: 0 },
      omniUsed: { me: false, foe: false },
      terastallized: { me: null, foe: null } as { me: string | null; foe: string | null },
      awakened: { me: null, foe: null } as { me: string | null; foe: string | null },
    };
  }

  startWild(p: PlayerState, species: string, level: number, bg: string, opts?: { shinyMul?: number }): { state: BattleState; update: BattleUpdate } {
    // 생활 도감 50%(45종) 이상 달성 시 이로치 확률 소폭 상승 (1/128 → 1/96) · 챌린지 던전 2배 보정
    const baseRate = lifeDexSummary(p).total >= 45 ? 1 / 96 : BASE_SHINY_RATE;
    const compassMul = p.inventory.some((s) => s.itemId === 'astral_compass' && s.quantity > 0) ? 1.5 : 1;
    const shinyRate = Math.min(0.5, baseRate * compassMul * (opts?.shinyMul ?? 1));
    const foe = makeCreature(species, level, this.rand, { allowShiny: true, shinyRate });
    const myIdx = Math.max(0, p.party.findIndex((c) => c.hp > 0));
    ensureCreatureRpg(p.party[myIdx]);
    const st: BattleState = {
      kind: 'wild', mode: 'wild', turn: 0, bg, foes: [foe], foeIdx: 0, myIdx,
      stage: { me: freshStage(), foe: freshStage() }, over: false, participants: new Set([p.party[myIdx].uid]),
      ...this.freshChampionsFields(),
    };
    if (!p.seen.includes(species)) p.seen.push(species);
    const name = SPECIES[species].name;
    const log: BattleLog[] = [
      { t: 'text', text: foe.shiny ? `✨ 반짝반짝! 희귀한 이로치 ${name}이(가) 나타났다!` : `앗! 야생 ${name}이(가) 나타났다!` },
      { t: 'text', text: `가라, ${SPECIES[p.party[myIdx].species].name}!` },
    ];
    this.onEnter(p, st, 'me', log);
    this.onEnter(p, st, 'foe', log);
    return { state: st, update: { view: this.view(p, st), log } };
  }

  startTrainer(p: PlayerState, trainer: string | TrainerDef, script?: 'rival', bg?: string): { state: BattleState; update: BattleUpdate } {
    const tr = typeof trainer === 'string' ? TRAINERS[trainer] : trainer;
    const trainerId = tr.id;
    const foes = tr.team.map(([s, l]) => makeCreature(s, l, this.rand, { allowShiny: false }));
    if (script === 'rival') for (const f of foes) { f.moves = [f.moves[0], 'growl', 'puff_up']; restorePp(f); }
    const myIdx = Math.max(0, p.party.findIndex((c) => c.hp > 0));
    ensureCreatureRpg(p.party[myIdx]);
    const st: BattleState = {
      kind: 'trainer', mode: 'trainer', trainerId, tr, script, turn: 0, bg: bg ?? (tr.map === 'route1' || tr.map === 'farm' ? 'grass' : 'town'),
      foes, foeIdx: 0, myIdx, stage: { me: freshStage(), foe: freshStage() }, over: false, participants: new Set([p.party[myIdx].uid]),
      ...this.freshChampionsFields(),
    };
    for (const f of foes) if (!p.seen.includes(f.species)) p.seen.push(f.species);
    const log: BattleLog[] = [
      { t: 'text', text: `${tr.title} ${tr.name}이(가) 승부를 걸어왔다!` },
      { t: 'text', text: `${tr.name}은(는) ${SPECIES[foes[0].species].name}을(를) 내보냈다!` },
      { t: 'text', text: `가라, ${SPECIES[p.party[myIdx].species].name}!` },
    ];
    this.onEnter(p, st, 'me', log);
    this.onEnter(p, st, 'foe', log);
    return { state: st, update: { view: this.view(p, st), log } };
  }

  /** 배틀 타워 (포켓몬 챔피언스 Lv.50 룰 · 옴니 링 허용 · 연승 보스) */
  startTower(p: PlayerState, floor: number, tr: TrainerDef, foes: CreatureInst[]): { state: BattleState; update: BattleUpdate } {
    const savedPartySnap = p.party.map((c) => ({ hp: c.hp, pp: c.pp ? [...c.pp] : undefined }));
    for (const c of p.party) {
      ensureCreatureRpg(c);
      c.hp = this.maxHpOf(c, true);
      restorePp(c);
    }
    const myIdx = 0;
    const st: BattleState = {
      kind: 'trainer', mode: 'tower', trainerId: tr.id, tr, turn: 0, bg: 'town',
      foes, foeIdx: 0, myIdx, stage: { me: freshStage(), foe: freshStage() }, over: false,
      participants: new Set([p.party[myIdx].uid]),
      towerFloor: floor, level50: true, savedPartySnap, foeLevelBonus: towerLevelBonus(floor),
      ...this.freshChampionsFields(),
    };
    for (const f of foes) f.hp = this.maxHpOf(f, true, st.foeLevelBonus ?? 0);
    const log: BattleLog[] = [
      { t: 'text', text: `🗼 배틀 타워 ${floor}연승전! (챔피언스 Lv.50 룰 · 옴니 링 허용)` },
      ...(towerAiSkill(floor) >= 1 ? [{ t: 'text' as const, text: `🧠 상대 AI 등급 ${'★'.repeat(towerAiSkill(floor))}${'☆'.repeat(5 - towerAiSkill(floor))} · 상대 루미 Lv.${50 + (st.foeLevelBonus ?? 0)}` }] : []),
      { t: 'text', text: `${tr.title} ${tr.name}이(가) 도전자를 맞이했다!` },
      { t: 'text', text: `${tr.name}은(는) ${SPECIES[foes[0].species].name}을(를) 내보냈다!` },
      { t: 'text', text: `가라, ${SPECIES[p.party[myIdx].species].name}!` },
    ];
    this.onEnter(p, st, 'me', log);
    this.onEnter(p, st, 'foe', log);
    return { state: st, update: { view: this.view(p, st), log } };
  }

  /** 협동 레이드 보스 배틀 (서버 공유 HP · 6턴 집중 공략) */
  startRaid(p: PlayerState, raidId: string, species: string, level: number, currentHp: number, maxHp: number): { state: BattleState; update: BattleUpdate } {
    const foe = makeCreature(species, level, this.rand, { allowShiny: false, guaranteedV: 5 });
    foe.hp = Math.max(1, currentHp);
    const myIdx = Math.max(0, p.party.findIndex((c) => c.hp > 0));
    ensureCreatureRpg(p.party[myIdx]);
    const st: BattleState = {
      kind: 'trainer', mode: 'raid', turn: 0, bg: 'cave',
      tr: { id: `raid_${raidId}`, name: `폭주 ${SPECIES[species].name}`, title: '🐉 협동 레이드 보스', sprite: 'leader', map: 'altar', sight: 0, team: [[species, level]], reward: 0, intro: [], defeat: [], after: [] },
      foes: [foe], foeIdx: 0, myIdx, stage: { me: freshStage(), foe: freshStage() }, over: false,
      participants: new Set([p.party[myIdx].uid]),
      raidId, raidMaxHp: maxHp, raidDamageDealt: 0, raidTurnLimit: 6,
      ...this.freshChampionsFields(),
      weather: 'starfield', weatherTurns: 99,
    };
    const log: BattleLog[] = [
      { t: 'text', text: `🐉 협동 레이드 개시! 거대한 폭주 ${SPECIES[species].name}이(가) 포효한다! (공유 HP ${currentHp.toLocaleString()} / ${maxHp.toLocaleString()})` },
      { t: 'text', text: `6턴 동안 최대 화력을 쏟아부어 레이드 기여도를 쌓으세요! (옴니 링 사용 가능)` },
      { t: 'text', text: `가라, ${SPECIES[p.party[myIdx].species].name}!` },
    ];
    this.onEnter(p, st, 'me', log);
    return { state: st, update: { view: this.view(p, st), log } };
  }

  private effStats(c: CreatureInst, st: BattleState, side: 'me' | 'foe') {
    const base = st.level50 ? calcStats({ ...c, level: 50 + (side === 'foe' ? st.foeLevelBonus ?? 0 : 0) }) : stats(c);
    if (st.awakened[side] === c.uid) {
      return {
        maxHp: base.maxHp,
        atk: Math.floor(base.atk * 1.25),
        def: Math.floor(base.def * 1.25),
        spAtk: Math.floor(base.spAtk * 1.25),
        spDef: Math.floor(base.spDef * 1.25),
        spd: Math.floor(base.spd * 1.15),
      };
    }
    return base;
  }

  private maxHpOf(c: CreatureInst, level50 = false, bonus = 0) {
    return level50 ? calcStats({ ...c, level: 50 + bonus }).maxHp : stats(c).maxHp;
  }

  private activeDefType(c: CreatureInst, st: BattleState, side: 'me' | 'foe'): LumiType {
    if (st.terastallized[side] === c.uid) return c.teraType ?? SPECIES[c.species].type;
    return SPECIES[c.species].type;
  }

  view(p: PlayerState, st: BattleState): BattleView {
    const tr = st.tr;
    const meC = p.party[st.myIdx];
    const foeC = st.foes[st.foeIdx];
    return {
      kind: st.kind,
      mode: st.mode ?? st.kind,
      bg: st.bg,
      trainer: tr ? { name: tr.name, title: tr.title, sprite: tr.sprite, left: st.foes.filter((f) => f.hp > 0).length } : undefined,
      me: view(meC, {
        status: st.status.me[meC.uid] ?? null,
        terastallized: st.terastallized.me === meC.uid,
        awakened: st.awakened.me === meC.uid,
        stages: st.stage.me,
        maxHpOverride: this.maxHpOf(meC, !!st.level50),
        levelOverride: st.level50 ? 50 : undefined,
      }),
      foe: view(foeC, {
        status: st.status.foe[foeC.uid] ?? null,
        terastallized: st.terastallized.foe === foeC.uid,
        awakened: st.awakened.foe === foeC.uid,
        stages: st.stage.foe,
        maxHpOverride: st.mode === 'raid' ? (st.raidMaxHp ?? stats(foeC).maxHp) : this.maxHpOf(foeC, !!st.level50, st.foeLevelBonus ?? 0),
        levelOverride: st.level50 ? 50 + (st.foeLevelBonus ?? 0) : undefined,
      }),
      party: p.party.map((c) => ({ uid: c.uid, species: c.species, name: SPECIES[c.species].name, level: st.level50 ? 50 : c.level, hp: c.hp, maxHp: this.maxHpOf(c, !!st.level50), shiny: c.shiny })),
      bag: st.mode === 'tower' ? {} : { ...p.bag },
      mustSwitch: st.mustSwitch || undefined,
      weather: st.weather,
      weatherTurns: st.weatherTurns,
      trickRoom: st.trickRoom,
      tailwind: { ...st.tailwind },
      omniUsed: { ...st.omniUsed },
      towerFloor: st.towerFloor,
      raidHp: st.mode === 'raid' ? foeC.hp : undefined,
      raidMaxHp: st.mode === 'raid' ? st.raidMaxHp : undefined,
    };
  }

  private effectiveSpeed(c: CreatureInst, st: BattleState, side: 'me' | 'foe'): number {
    let spd = this.effStats(c, st, side).spd * stageMul(st.stage[side].spd);
    if (c.ability === 'swift_foot') spd *= 1.2;
    if (heldOf(c) === 'choice_scarf') spd *= 1.4;
    if (st.status[side][c.uid] === 'par') spd *= 0.5; // 마비 시 스피드 50%
    if (st.tailwind[side] > 0) spd *= 2.0;            // 순풍 시 스피드 2배
    return spd;
  }

  /** 등장 시 발동 특성 (예: 위협) */
  private onEnter(p: PlayerState, st: BattleState, side: 'me' | 'foe', log: BattleLog[]) {
    const actor = side === 'me' ? p.party[st.myIdx] : st.foes[st.foeIdx];
    const other = side === 'me' ? 'foe' : 'me';
    const target = other === 'me' ? p.party[st.myIdx] : st.foes[st.foeIdx];
    if (!actor || !target || actor.hp <= 0 || target.hp <= 0) return;
    ensureCreatureRpg(actor);
    if (actor.ability === 'intimidate' && st.stage[other].atk > -4) {
      st.stage[other].atk = Math.max(-4, st.stage[other].atk - 1);
      log.push({ t: 'text', text: `${SPECIES[actor.species].name}의 [위협]! ${SPECIES[target.species].name}의 공격이 떨어졌다!` });
    }
  }

  /** 옴니 링 기믹 발동 (테라스탈 / 별빛 각성 — 최종 진화·단일 일반 루미만 배틀당 1회 가능) */
  private triggerOmni(p: PlayerState, st: BattleState, side: 'me' | 'foe', mode: OmniMode, log: BattleLog[]) {
    if (st.omniUsed[side]) return;
    const c = side === 'me' ? p.party[st.myIdx] : st.foes[st.foeIdx];
    if (!c || c.hp <= 0) return;
    const chk = canUseOmni(c.species);
    if (!chk.ok) {
      if (side === 'me') log.push({ t: 'text', text: `🔒 ${chk.reason}` });
      return;
    }
    st.omniUsed[side] = true;
    const name = SPECIES[c.species].name;
    if (mode === 'tera') {
      const tt = c.teraType ?? SPECIES[c.species].type;
      st.terastallized[side] = c.uid;
      log.push({ t: 'omni', side, mode: 'tera', teraType: tt });
      log.push({ t: 'text', text: `💎 옴니 링 공명! ${name}이(가) [${tt}] 타입으로 별빛 테라스탈했다! (자속 화력 극대화)` });
    } else {
      st.awakened[side] = c.uid;
      log.push({ t: 'omni', side, mode: 'mega' });
      log.push({ t: 'text', text: `⚡ 옴니 링 해방! ${name}이(가) [별빛 각성]하여 모든 능력치가 크게 상승했다!` });
    }
  }

  /** 상태이상 부여 시도 (이미 상태이상이 있거나 면역이면 실패) */
  private applyStatus(st: BattleState, side: 'me' | 'foe', target: CreatureInst, status: StatusCondition, log: BattleLog[], silent = false) {
    if (target.hp <= 0) return;
    if (st.status[side][target.uid]) {
      if (!silent) log.push({ t: 'text', text: '그러나 이미 상태이상에 걸려 있다!' });
      return;
    }
    const tType = this.activeDefType(target, st, side);
    if ((status === 'brn' && tType === '불') || (status === 'par' && tType === '전기') || (status === 'frz' && tType === '얼음') || (status === 'psn' && (tType === '강철' || tType === '독'))) {
      if (!silent) log.push({ t: 'text', text: `${SPECIES[target.species].name}에게는 효과가 없는 듯하다!` });
      return;
    }
    st.status[side][target.uid] = status;
    st.statusTurns[side][target.uid] = 0;
    log.push({ t: 'status', side, status });
    const msg: Record<StatusCondition, string> = {
      brn: '화상을 입었다! (물리 공격 감소 · 매 턴 피해)',
      par: '마비되었다! (스피드 절반 · 가끔 움직일 수 없다)',
      slp: '깊은 잠에 빠져들었다!',
      frz: '꽁꽁 얼어붙었다!',
      psn: '독에 중독되었다! (매 턴 피해)',
    };
    log.push({ t: 'text', text: `${SPECIES[target.species].name}은(는) ${msg[status]}` });
  }

  /** 새 턴 시작: '이번 턴에 나옴' 표시를 지움 */
  private beginTurn(st: BattleState) { st.enteredThisTurn = { me: false, foe: false }; }
  /** 새 루미 등장 처리 (직접 교체 · 기절 뒤 등장 · 타워 AI 교체 공통): 랭크 · 연속 방어 · 등장 턴 초기화 */
  private resetOnEntry(st: BattleState, side: 'me' | 'foe') {
    st.stage[side] = freshStage();
    st.protectStreak[side] = 0;
    st.turnsOnField[side] = 0;
    (st.enteredThisTurn ??= { me: false, foe: false })[side] = true;
  }
  /** 속이다처럼 등장한 첫 턴에만 되는 기술을 지금 쓸 수 있는지 */
  private firstTurnOk(st: BattleState, side: 'me' | 'foe', moveId: string) { return !MOVES[moveId]?.firstTurnOnly || st.turnsOnField[side] === 0; }

  /** 턴 종료 시 발동 효과 (먹다남은음식 · 화상/독 피해 · 날씨/트릭룸/순풍 카운트 · 레이드 턴 제한) */
  private endTurn(p: PlayerState, st: BattleState, log: BattleLog[]) {
    if (st.over) return;
    if (!st.enteredThisTurn?.me) st.turnsOnField.me++;
    if (!st.enteredThisTurn?.foe) st.turnsOnField.foe++;
    for (const side of ['me', 'foe'] as const) {
      const c = side === 'me' ? p.party[st.myIdx] : st.foes[st.foeIdx];
      if (!c || c.hp <= 0) continue;
      const max = side === 'foe' && st.mode === 'raid' ? (st.raidMaxHp ?? this.maxHpOf(c)) : this.maxHpOf(c, !!st.level50, side === 'foe' ? st.foeLevelBonus ?? 0 : 0);
      if (heldOf(c) === 'leftovers' && c.hp < max) {
        const heal = Math.max(1, Math.floor(max / 16));
        c.hp = Math.min(max, c.hp + heal);
        log.push({ t: 'hp', side, hp: c.hp, maxHp: max });
        log.push({ t: 'text', text: `${SPECIES[c.species].name}은(는) 먹다남은음식으로 체력을 조금 회복했다!` });
      }
      const stCond = st.status[side][c.uid];
      if ((stCond === 'brn' || stCond === 'psn') && c.ability !== 'magic_guard') {
        const baseMax = this.maxHpOf(c, !!st.level50, side === 'foe' ? st.foeLevelBonus ?? 0 : 0);
        const dot = Math.max(1, Math.floor(baseMax / (stCond === 'psn' ? 8 : 16)));
        c.hp = Math.max(0, c.hp - dot);
        if (side === 'foe' && st.mode === 'raid') st.raidDamageDealt = (st.raidDamageDealt ?? 0) + dot;
        log.push({ t: 'hp', side, hp: c.hp, maxHp: max });
        log.push({ t: 'text', text: `${SPECIES[c.species].name}은(는) ${stCond === 'brn' ? '화상' : '독'}으로 피해를 입었다!` });
        if (this.checkFaints(p, st, log)) return;
      }
    }
    // 필드 지속 턴 감소 (날씨 · 트릭룸 · 순풍)
    let fieldChanged = false;
    if (st.weather && st.weatherTurns < 50) {
      st.weatherTurns--;
      if (st.weatherTurns <= 0) {
        st.weather = null;
        log.push({ t: 'text', text: '날씨가 원래대로 돌아왔다.' });
        fieldChanged = true;
      }
    }
    if (st.trickRoom > 0) {
      st.trickRoom--;
      if (st.trickRoom === 0) { log.push({ t: 'text', text: '뒤틀렸던 시공(트릭룸)이 원래대로 돌아왔다!' }); fieldChanged = true; }
    }
    for (const side of ['me', 'foe'] as const) {
      if (st.tailwind[side] > 0) {
        st.tailwind[side]--;
        if (st.tailwind[side] === 0) { log.push({ t: 'text', text: `${side === 'me' ? '아군' : '상대'}의 순풍이 멎었다.` }); fieldChanged = true; }
      }
    }
    if (fieldChanged) log.push({ t: 'field', weather: st.weather, trickRoom: st.trickRoom, tailwind: { ...st.tailwind } });
    // 협동 레이드 6턴 종료 처리
    if (st.mode === 'raid' && st.raidTurnLimit && st.turn >= st.raidTurnLimit && !st.over) {
      st.over = true;
      log.push({ t: 'text', text: `⏱️ 레이드 집중 공략 종료! 총 ${(st.raidDamageDealt ?? 0).toLocaleString()} 데미지를 기록했습니다!` });
    }
  }

  // ── 한 턴 ──────────────────────────────────────────
  move(p: PlayerState, st: BattleState, index: number, omni?: OmniMode) {
    if (st.mustSwitch) return this.needSwitch(p, st);
    this.beginTurn(st);
    const me = p.party[st.myIdx], foe = st.foes[st.foeIdx];
    const log: BattleLog[] = [];
    const i = me.moves[index] ? index : 0;
    let myMove = me.moves[i];
    const anyLeft = me.moves.some((_, k) => ppLeft(me, k) > 0);
    if (!anyLeft) myMove = 'struggle';
    else if (ppLeft(me, i) <= 0) { log.push({ t: 'text', text: '기술의 남은 PP가 없다!' }); return { view: this.view(p, st), log }; }
    else { if (!me.pp || me.pp.length !== me.moves.length) syncPp(me); me.pp![i] = ppLeft(me, i) - 1; }
    let foeMove: string | null = this.foeChoice(st, foe);
    if (st.mode === 'tower') {
      const plan = this.towerPlan(p, st);
      if (plan.switchTo != null) { this.foeSwitch(p, st, plan.switchTo, log); foeMove = null; }
      else if (plan.move) foeMove = plan.move;
    }
    // 옴니 링 발동 (배틀당 1회 · 기술 실행 직전 동시 발동)
    if (omni && !st.omniUsed.me) this.triggerOmni(p, st, 'me', omni, log);
    // 배틀 타워 · 사천왕/챔피언 · 레이드 보스도 2턴째부터 옴니 링 사용!
    if (!st.omniUsed.foe && st.turn >= 2 && (st.mode === 'tower' || st.mode === 'raid' || this.isLeagueBoss(st))) {
      this.triggerOmni(p, st, 'foe', st.mode === 'raid' ? 'mega' : (this.rand() < 0.5 ? 'tera' : 'mega'), log);
    }
    const effPri = (mid: string) => {
      const mv = MOVES[mid];
      if (!mv) return 0;
      if (mv.priority !== 0) return mv.priority; // 방어(+4), 속이다(+3), 전광석화(+1), 트릭룸(-7) 등 명시 우선도 존중
      return mv.category !== 'atk' && mv.category !== 'status' ? 2 : 0;
    };
    const mPri = effPri(myMove), fPri = foeMove ? effPri(foeMove) : -99;
    const mySpd = this.effectiveSpeed(me, st, 'me');
    const foeSpd = this.effectiveSpeed(foe, st, 'foe');
    const trActive = st.trickRoom > 0;
    const speedWins = trActive ? (mySpd < foeSpd) : (mySpd > foeSpd);
    const meFirst = mPri !== fPri ? mPri > fPri : speedWins || (mySpd === foeSpd && this.rand() < 0.5);
    st.statusGuard = { me: false, foe: false };
    st.protecting = { me: false, foe: false };
    st.flinched = { me: false, foe: false };
    const order: ['me' | 'foe', string][] = !foeMove ? [['me', myMove]] : meFirst ? [['me', myMove], ['foe', foeMove]] : [['foe', foeMove], ['me', myMove]];
    for (const [side, mv] of order) {
      if (st.over) break;
      const atk = side === 'me' ? p.party[st.myIdx] : st.foes[st.foeIdx];
      if (atk.hp <= 0) continue;
      this.useMove(p, st, side, mv, log);
      if (this.checkFaints(p, st, log)) break;
    }
    st.statusGuard = undefined;
    st.protecting = undefined;
    st.flinched = undefined;
    this.endTurn(p, st, log);
    return this.finish(p, st, log);
  }

  /** 아이템 사용 (루미볼 / 회복약 / 도핑약) — 상대가 공격할 기회를 가짐 */
  item(p: PlayerState, st: BattleState, itemId: string) {
    if (st.mustSwitch) return { ok: true as const, update: this.needSwitch(p, st) };
    this.beginTurn(st);
    const log: BattleLog[] = [];
    const def = ITEMS[itemId];
    if (!def || (p.bag[itemId] ?? 0) <= 0) return { ok: false as const, reason: 'no-item' };
    if (def.catchBonus) {
      if (st.kind === 'trainer') { log.push({ t: 'text', text: '남의 루미는 잡을 수 없어요!' }); return { ok: true as const, update: { view: this.view(p, st), log } }; }
      const foe = st.foes[st.foeIdx], s = stats(foe);
      const sp = SPECIES[foe.species], frac = foe.hp / s.maxHp;
      // 전설 · 환상 · 준전설 1마리 보유 제한: 파티 또는 PC 보관함에 이미 있으면 포획 불가
      if (sp.legend && (p.party.some((c) => c.species === foe.species) || p.box.some((c) => c.species === foe.species))) {
        log.push({ t: 'text', text: '전설·준전설 루미는 1마리만 보유할 수 있어요! (PC에서 내보내기 후 다시 잡을 수 있어요)' });
        return { ok: true as const, update: { view: this.view(p, st), log } };
      }
      if (sp.boss && frac > sp.boss.ballBelow) { log.push({ t: 'text', text: '바람이 강하게 불어 루미볼을 던질 수가 없어!' }); return { ok: true as const, update: { view: this.view(p, st), log } }; }
      p.bag[itemId]--;
      const hpFactor = 1 - frac * 0.7;
      let bonus = def.catchBonus;
      const rule = def.ballRule ?? '';
      if (rule === 'quick') bonus = st.turn === 0 ? 5 : 1;
      else if (rule === 'dark') bonus = st.dark ? 3.5 : 1;
      else if (rule.startsWith('type:')) bonus = sp.type === rule.slice(5) ? 3.5 : 1;
      else if (rule === 'repeat') bonus = p.caught.includes(foe.species) ? 3.5 : 1;
      else if (rule === 'level') bonus = foe.level >= 40 ? 3 : foe.level >= 25 ? 2 : 1;
      const catchPassiveMul = 1 + partyPassiveTotals(p.party).catch / 100;
      const chance = def.catchBonus >= 100 ? 1 : sp.boss ? (frac <= sp.boss.lowBelow ? sp.boss.lowRate : sp.boss.rate) : sp.fixedCatch != null ? sp.fixedCatch : Math.min(0.97, sp.catchRate * bonus * catchPassiveMul * (0.35 + hpFactor * 1.1));
      const success = this.rand() < chance;
      const shakes = success ? 3 : chance > 0.5 ? 2 : chance > 0.2 ? 1 : 0;
      log.push({ t: 'text', text: `${def.name}을(를) 던졌다!` });
      log.push({ t: 'throw', item: itemId, shakes, success });
      if (success) {
        const name = SPECIES[foe.species].name;
        log.push({ t: 'text', text: foe.shiny ? `✨ 신난다! 희귀한 이로치 ${name}을(를) 붙잡았다!` : `신난다! ${name}을(를) 붙잡았다!` });
        if (!p.caught.includes(foe.species)) { p.caught.push(foe.species); log.push({ t: 'text', text: `${name}의 정보가 루미 도감에 새로 등록되었다!` }); }
        foe.uid = `${foe.species}-${Date.now().toString(36)}-${(uidSeq++).toString(36)}`;
        if (p.party.length < 6) {
          p.party.push(foe);
        } else {
          foe.hp = stats(foe).maxHp;
          restorePp(foe);
          p.box.push(foe);
          log.push({ t: 'text', text: `파티가 가득 차서 ${name}은(는) PC 보관함으로 보내졌다! (루미 센터 PC 모니터에서 확인 가능)` });
        }
        // 루미볼 포획 성공 시에도 전투 승리처럼 경험치 획득
        this.giveExp(p, st, foe, log);
        st.over = true;
        return { ok: true as const, update: { view: this.view(p, st), log, ended: 'caught' as const } };
      }
      log.push({ t: 'text', text: ['아깝다! 볼에서 빠져나왔다!', '조금만 더였는데...!', '앗, 볼이 흔들리더니 빠져나왔다!'][shakes] ?? '빠져나왔다!' });
    } else if (def.heal) {
      p.bag[itemId]--;
      const me = p.party[st.myIdx], max = stats(me).maxHp;
      me.hp = Math.min(max, me.hp + def.heal);
      log.push({ t: 'text', text: `${def.name}을(를) 사용했다! ${SPECIES[me.species].name}의 체력이 회복되었다.` });
      log.push({ t: 'hp', side: 'me', hp: me.hp, maxHp: max });
    } else if (def.revive) {
      // 되살림 약: 쓰러진 루미 중 첫 번째를 깨움 (지금 싸우는 루미 제외)
      const idx = p.party.findIndex((c, i) => i !== st.myIdx && c.hp <= 0);
      if (idx < 0) { log.push({ t: 'text', text: '쓰러진 루미가 없어서 쓸 수 없다!' }); return { ok: true as const, update: { view: this.view(p, st), log } }; }
      p.bag[itemId]--;
      const c = p.party[idx], max = stats(c).maxHp;
      c.hp = Math.max(1, Math.floor(max * def.revive));
      log.push({ t: 'text', text: `${def.name}을(를) 사용했다! ${SPECIES[c.species].name}이(가) 다시 일어났다! (${c.hp}/${max})` });
    } else if (def.boost) {
      p.bag[itemId]--;
      const me = p.party[st.myIdx], name = SPECIES[me.species].name;
      log.push({ t: 'text', text: `${def.name}을(를) 사용했다!` });
      for (const [k, v] of Object.entries(def.boost) as ['atk' | 'def' | 'spd', number][]) {
        const before = st.stage.me[k]; st.stage.me[k] = Math.min(6, before + v);
        // 도핑약은 물리·특수 모두 올려 주어 특수형 루미도 혜택을 받도록 (스피드는 하나뿐)
        if (k !== 'spd') {
          const spKey = k === 'atk' ? 'spAtk' : 'spDef';
          st.stage.me[spKey] = Math.min(6, st.stage.me[spKey] + v);
        }
        const stat = k === 'atk' ? ['공격·특공은', '공격·특공이'] : k === 'def' ? ['방어·특방은', '방어·특방이'] : ['스피드는', '스피드가'];
        log.push({ t: 'text', text: st.stage.me[k] === before ? `${name}의 ${stat[0]} 더 오르지 않는다!` : `${name}의 ${stat[1]} 크게 올랐다!` });
      }
    } else return { ok: false as const, reason: 'not-usable' };
    this.foeTurn(p, st, log);
    this.endTurn(p, st, log);
    return { ok: true as const, update: this.finish(p, st, log) };
  }

  switchTo(p: PlayerState, st: BattleState, index: number) {
    const log: BattleLog[] = [];
    const prev = p.party[st.myIdx];
    const c = p.party[index];
    if (!c || c.hp <= 0 || index === st.myIdx) return null;
    ensureCreatureRpg(prev);
    ensureCreatureRpg(c);
    if (st.mustSwitch) {
      st.mustSwitch = false;
      log.push({ t: 'text', text: `가라, ${SPECIES[c.species].name}!` });
      st.myIdx = index; this.resetOnEntry(st, 'me'); st.participants.add(c.uid);
      log.push({ t: 'send', side: 'me', view: view(c, { status: st.status.me[c.uid] ?? null, maxHpOverride: this.maxHpOf(c, !!st.level50), levelOverride: st.level50 ? 50 : undefined }) });
      this.onEnter(p, st, 'me', log);
      return this.finish(p, st, log);
    }
    this.beginTurn(st);
    // 재생력 특성: 교체되어 들어갈 때 최대 HP의 1/4 회복
    if (prev.ability === 'regenerator' && prev.hp > 0) {
      const max = this.maxHpOf(prev, !!st.level50);
      prev.hp = Math.min(max, prev.hp + Math.max(1, Math.floor(max / 4)));
    }
    log.push({ t: 'text', text: `돌아와, ${SPECIES[prev.species].name}!` });
    log.push({ t: 'recall', side: 'me' });
    log.push({ t: 'text', text: `가라, ${SPECIES[c.species].name}!` });
    st.myIdx = index; this.resetOnEntry(st, 'me'); st.participants.add(c.uid);
    log.push({ t: 'send', side: 'me', view: view(c, { status: st.status.me[c.uid] ?? null, maxHpOverride: this.maxHpOf(c, !!st.level50), levelOverride: st.level50 ? 50 : undefined }) });
    this.onEnter(p, st, 'me', log);
    this.foeTurn(p, st, log);
    this.endTurn(p, st, log);
    return this.finish(p, st, log);
  }

  run(p: PlayerState, st: BattleState) {
    if (st.mustSwitch) return this.needSwitch(p, st);
    this.beginTurn(st);
    const log: BattleLog[] = [];
    if (st.kind === 'trainer') {
      const foeMaxLv = Math.max(1, ...st.foes.map((f) => f.level));
      const fee = Math.max(50, foeMaxLv * 30);
      const lost = Math.min(p.gold, fee);
      p.gold -= lost;
      log.push({
        t: 'text',
        text: lost > 0
          ? `승부를 포기했다... (상대 Lv.${foeMaxLv} 기준 ${lost.toLocaleString()}G를 지불했다)`
          : '승부를 포기했다...',
      });
      st.over = true;
      return { view: this.view(p, st), log, ended: 'run' as const };
    }
    const me = p.party[st.myIdx];
    const foe = st.foes[st.foeIdx];
    // 기본 도망 성공(100%), 야생 루미가 내 루미보다 레벨이 높을 때 레벨 차이 1당 실패 확률 +2% (최대 95% 실패)
    const lvDiff = Math.max(0, foe.level - me.level);
    const failChance = Math.min(0.95, lvDiff * 0.02);
    if (this.rand() >= failChance) {
      log.push({ t: 'text', text: '무사히 도망쳤다!' }); st.over = true;
      return { view: this.view(p, st), log, ended: 'run' as const };
    }
    log.push({ t: 'text', text: '도망칠 수 없었다!' });
    this.foeTurn(p, st, log);
    this.endTurn(p, st, log);
    return this.finish(p, st, log);
  }

  // ── 내부 ──────────────────────────────────────────
  private foeTurn(p: PlayerState, st: BattleState, log: BattleLog[]) {
    if (st.over) return;
    const foe = st.foes[st.foeIdx];
    if (foe.hp <= 0) return;
    let mv = this.foeChoice(st, foe);
    if (st.mode === 'tower') {
      const plan = this.towerPlan(p, st);
      if (plan.switchTo != null) { this.foeSwitch(p, st, plan.switchTo, log); return; }
      if (plan.move) mv = plan.move;
    }
    this.useMove(p, st, 'foe', mv, log);
    this.checkFaints(p, st, log);
  }

  // ── 배틀 타워 AI: 등급(★)이 오를수록 사람처럼 ──────────────
  //  ★0 무작위 · ★1 센 기술 위주 · ★2 KO각 계산 · 랭크업 · 상태이상 · ★3 불리하면 교체 · ★4 방어로 간보기 · 교체 예측 · ★5 거의 최적
  private estDamage(st: BattleState, atk: CreatureInst, def: CreatureInst, atkSide: 'me' | 'foe', moveId: string): number {
    const m = MOVES[moveId];
    if (!m || m.category !== 'atk' || !m.power) return 0;
    const defSide = atkSide === 'me' ? 'foe' : 'me';
    const a = this.effStats(atk, st, atkSide), d = this.effStats(def, st, defSide);
    const sa = st.stage[atkSide], sd = st.stage[defSide];
    const A = Math.max(a.atk * stageMul(sa.atk), a.spAtk * stageMul(sa.spAtk));
    const D = Math.max(1, (d.def * stageMul(sd.def) + d.spDef * stageMul(sd.spDef)) / 2);
    const lv = st.level50 ? 50 + (atkSide === 'foe' ? st.foeLevelBonus ?? 0 : 0) : atk.level;
    const atkType = this.activeDefType(atk, st, atkSide);
    const stab = m.type === atkType || m.type === SPECIES[atk.species].type ? 1.5 : 1;
    const eff = effectiveness(m.type, this.activeDefType(def, st, defSide));
    const base = ((2 * lv) / 5 + 2) * m.power * (A / D) / 50 + 2;
    return base * stab * eff * ((m.accuracy ?? 100) / 100);
  }
  private bestMove(st: BattleState, atk: CreatureInst, def: CreatureInst, side: 'me' | 'foe') {
    let best = { id: atk.moves[0], dmg: 0 };
    atk.moves.forEach((id, k) => {
      if (side === 'foe' || ppLeft(atk, k) > 0) { const d = this.estDamage(st, atk, def, side, id); if (d > best.dmg) best = { id, dmg: d }; }
    });
    return best;
  }
  private towerPlan(p: PlayerState, st: BattleState): { move?: string; switchTo?: number } {
    const sk = towerAiSkill(st.towerFloor ?? 1);
    const foe = st.foes[st.foeIdx], me = p.party[st.myIdx];
    if (sk <= 0 || !foe || !me || me.hp <= 0) return {};
    const r = () => this.rand();
    const moves = foe.moves.filter((id) => MOVES[id] && this.firstTurnOk(st, 'foe', id));
    const scored = moves.map((id) => ({ id, dmg: this.estDamage(st, foe, me, 'foe', id), m: MOVES[id] })).sort((x, y) => y.dmg - x.dmg);
    const best = scored[0];
    const threat = this.bestMove(st, me, foe, 'me').dmg;               // 도전자 루미가 이번 턴 줄 수 있는 피해
    const foeHp = foe.hp, meHp = me.hp;
    const foeFaster = this.effectiveSpeed(foe, st, 'foe') > this.effectiveSpeed(me, st, 'me') !== st.trickRoom > 0;
    // ★1: 센 기술 위주 (60%)
    if (sk === 1) return { move: r() < 0.6 && best?.dmg > 0 ? best.id : undefined };
    // ★2+: 확정 KO각이면 바로 (느리면 선공기 우선)
    const koMoves = scored.filter((x) => x.dmg >= meHp * 0.95);
    if (koMoves.length) {
      const prio = koMoves.find((x) => (x.m.priority ?? 0) > 0);
      return { move: (!foeFaster && prio ? prio : koMoves[0]).id };
    }
    // ★3+: 맞으면 쓰러질 상황 + 느림 → 버틸 수 있는 동료로 교체 (사람처럼 · 연속 교체 금지)
    const deadIfHit = threat >= foeHp * 0.9 && !foeFaster;
    // 사람처럼: 맞으면 쓰러지거나, 상성이 나빠(크게 맞고 · 거의 못 때림) 버티기 힘들면 교체
    const myBestRatio = (best?.dmg ?? 0) / Math.max(1, meHp);
    const badMatchup = threat >= foeHp * 0.4 && myBestRatio < 0.3;
    if (sk >= 3 && (deadIfHit || badMatchup) && st.foeSwitchedTurn !== st.turn - 1 && st.foeSwitchedTurn !== st.turn) {
      let pick = -1, pickScore = 0;
      st.foes.forEach((c, j) => {
        if (j === st.foeIdx || c.hp <= 0) return;
        const taken = this.bestMove(st, me, c, 'me').dmg / Math.max(1, c.hp);
        const dealt = this.bestMove(st, c, me, 'foe').dmg / Math.max(1, meHp);
        const score = (1 - Math.min(1, taken)) + dealt * 0.8;
        if (taken < 0.5 && score > pickScore) { pick = j; pickScore = score; }
      });
      const willSwitch = r() < [0, 0, 0, 0.55, 0.75, 0.9][sk];
      if (pick >= 0 && willSwitch) { st.foeSwitchedTurn = st.turn; return { switchTo: pick }; }
    }
    // ★4+: 위험할 때 방어로 간보기 (연속 방어는 안 함)
    const protect = moves.find((id) => MOVES[id].category === 'protect');
    if (sk >= 4 && protect && deadIfHit && (st.protectStreak?.foe ?? 0) === 0 && r() < 0.45) return { move: protect };
    // ★2+: 여유 있을 때 랭크업 · 상태이상 · 순풍 · 트릭룸
    const safe = threat < foeHp * (sk >= 4 ? 0.35 : 0.3);
    if (safe && foeHp > this.maxHpOf(foe, !!st.level50, st.foeLevelBonus ?? 0) * 0.6) {
      const stg = st.stage.foe;
      const setup = moves.find((id) => {
        const c = MOVES[id].category;
        return (c === 'buffAtk' && stg.atk < 2) || (c === 'buffSpAtk' && stg.spAtk < 2) || (c === 'buffAll' && stg.spd < 1) || (c === 'tailwind' && !foeFaster) || (c === 'trickRoom' && !foeFaster && st.trickRoom <= 0);
      });
      if (setup && r() < 0.7) return { move: setup };
      const status = moves.find((id) => MOVES[id].category === 'status');
      if (status && !st.status.me[me.uid] && r() < 0.55) return { move: status };
    }
    // 회복: 체력이 낮고 맞아도 버틸 때
    const heal = moves.find((id) => MOVES[id].category === 'heal');
    if (heal && foeHp < this.maxHpOf(foe, !!st.level50, st.foeLevelBonus ?? 0) * 0.4 && threat < foeHp && r() < 0.6) return { move: heal };
    // 기본: 가장 아픈 기술 (★2 85% · ★5 97%), 가끔 두 번째 기술로 흔들기
    if (!best || best.dmg <= 0) return {};
    const acc = [0, 0.6, 0.85, 0.9, 0.94, 0.97][sk];
    return { move: r() < acc || !scored[1] || scored[1].dmg <= 0 ? best.id : scored[1].id };
  }
  /** 지금 나온 상대 루미를 화면에 등장시킴 (타워는 레벨 보너스까지 반영) */
  private pushFoeSend(st: BattleState, log: BattleLog[]) {
    const c = st.foes[st.foeIdx], bonus = st.foeLevelBonus ?? 0;
    log.push({ t: 'send', side: 'foe', view: view(c, { status: st.status.foe[c.uid] ?? null, maxHpOverride: this.maxHpOf(c, !!st.level50, bonus), levelOverride: st.level50 ? 50 + bonus : undefined }) });
  }
  /** 상대 트레이너의 루미 교체 (배틀 타워 AI) */
  private foeSwitch(p: PlayerState, st: BattleState, j: number, log: BattleLog[]) {
    const out = st.foes[st.foeIdx];
    const name = st.tr?.name ?? '상대';
    log.push({ t: 'text', text: `${name}은(는) ${SPECIES[out.species].name}을(를) 불러들였다!` });
    log.push({ t: 'recall', side: 'foe' });
    st.foeIdx = j;
    this.resetOnEntry(st, 'foe');
    log.push({ t: 'text', text: `${name}은(는) ${SPECIES[st.foes[j].species].name}을(를) 내보냈다!` });
    this.pushFoeSend(st, log);
    this.onEnter(p, st, 'foe', log);
  }

  private isLeagueBoss(st: BattleState): boolean {
    if (st.kind !== 'trainer') return false;
    if (st.trainerId && /^(elite[1-4]|champion|champion_ex)$/.test(st.trainerId)) return true;
    return !!(st.tr && /사천왕|챔피언/.test(st.tr.title));
  }

  private foeChoice(st: BattleState, foe: CreatureInst) {
    st.turn++;
    if (st.script === 'rival') {
      const status = foe.moves.filter((m) => MOVES[m].power === 0);
      const attack = foe.moves.find((m) => MOVES[m].power > 0) ?? foe.moves[0];
      if (st.turn <= 2) return attack;
      return status[st.turn % status.length] ?? attack;
    }
    const maxHp = stats(foe).maxHp;
    const healBlocked = !this.isLeagueBoss(st) && (st.foeHealsUsed ?? 0) >= 1;
    const hpTooHighForHeal = foe.hp >= maxHp * 0.78;
    const pool = foe.moves.filter((m) => {
      if (MOVES[m]?.category === 'heal' && (healBlocked || hpTooHighForHeal)) return false;
      if (!this.firstTurnOk(st, 'foe', m)) return false;   // 실패할 게 뻔한 속이다로 턴을 버리지 않음
      return true;
    });
    const choices = pool.length ? pool : foe.moves;
    return choices[Math.floor(this.rand() * choices.length)];
  }

  private useMove(p: PlayerState, st: BattleState, side: 'me' | 'foe', moveId: string, log: BattleLog[]) {
    const atk = side === 'me' ? p.party[st.myIdx] : st.foes[st.foeIdx];
    const def = side === 'me' ? st.foes[st.foeIdx] : p.party[st.myIdx];
    ensureCreatureRpg(atk);
    ensureCreatureRpg(def);
    const other = side === 'me' ? 'foe' : 'me';
    const m = MOVES[moveId], an = SPECIES[atk.species].name, dn = SPECIES[def.species].name;
    const prefix = side === 'foe' ? (st.kind === 'wild' ? '야생 ' : '상대 ') : '';

    // 1) 풀죽음 (속이다 등) 체크
    if (st.flinched?.[side]) {
      st.protectStreak[side] = 0;
      log.push({ t: 'text', text: `${prefix}${an}은(는) 풀이 죽어 움직이지 못했다!` });
      return;
    }

    // 2) 포켓몬 챔피언스 상태이상 행동 판정 (수면 · 빙결 · 마비)
    const cond = st.status[side][atk.uid];
    if (cond === 'slp') {
      const turns = (st.statusTurns[side][atk.uid] ?? 0) + 1;
      st.statusTurns[side][atk.uid] = turns;
      // 챔피언스 룰: 1턴 수면, 2턴 33% 기상, 3턴 100% 확정 기상
      const woke = turns >= 3 || (turns === 2 && this.rand() < 0.33);
      if (!woke) {
        st.protectStreak[side] = 0;
        log.push({ t: 'text', text: `${prefix}${an}은(는) 쿨쿨 잠들어 있다...` });
        return;
      }
      st.status[side][atk.uid] = null;
      log.push({ t: 'status', side, status: null });
      log.push({ t: 'text', text: `${prefix}${an}은(는) 눈을 떴다!` });
    } else if (cond === 'frz') {
      const turns = (st.statusTurns[side][atk.uid] ?? 0) + 1;
      st.statusTurns[side][atk.uid] = turns;
      // 챔피언스 룰: 매 턴 25% 해동, 3턴 100% 확정 해동, 불꽃 기술 사용 시 즉시 해동
      const thawed = m.type === '불' || turns >= 3 || this.rand() < 0.25;
      if (!thawed) {
        st.protectStreak[side] = 0;
        log.push({ t: 'text', text: `${prefix}${an}은(는) 꽁꽁 얼어서 움직일 수 없다!` });
        return;
      }
      st.status[side][atk.uid] = null;
      log.push({ t: 'status', side, status: null });
      log.push({ t: 'text', text: `${prefix}${an}의 얼음이 녹았다!` });
    } else if (cond === 'par') {
      // 챔피언스 룰: 완전 마비 확률 12.5% (스피드 50% 감소가 핵심)
      if (this.rand() < 0.125) {
        st.protectStreak[side] = 0;
        log.push({ t: 'text', text: `${prefix}${an}은(는) 몸이 저려 움직일 수 없다!` });
        return;
      }
    }

    log.push({ t: 'text', text: `${prefix}${an}의 ${m.name}!` });
    log.push({ t: 'attack', side, move: moveId, type: m.type });

    // 3) 방어(Protect) 처리 — 연속 사용 시 성공률 절반씩 감소
    if (m.category === 'protect') {
      const streak = st.protectStreak[side];
      const chance = 1 / (2 ** streak);
      if (this.rand() < chance) {
        st.protectStreak[side] = streak + 1;
        if (st.protecting) st.protecting[side] = true;
        log.push({ t: 'text', text: `${an}은(는) 완벽한 방어 자세를 취했다!` });
      } else {
        st.protectStreak[side] = 0;
        log.push({ t: 'text', text: '그러나 방어에 실패했다!' });
      }
      return;
    }
    st.protectStreak[side] = 0;

    // 4) 속이다(Fake Out) 첫 턴 전용 체크
    if (!this.firstTurnOk(st, side, moveId)) {
      log.push({ t: 'text', text: '그러나 등장한 첫 턴이 아니라 실패했다!' });
      return;
    }

    // 5) 상대 방어(Protect) 상태이면 공격·디버프·상태이상 차단
    const targetsFoe = m.category === 'atk' || m.category === 'status' || m.category === 'debuffAtk' || m.category === 'debuffDef';
    if (targetsFoe && st.protecting?.[other]) {
      log.push({ t: 'text', text: `${dn}은(는) 방어로 공격을 완벽히 막아냈다!` });
      return;
    }

    // 버프·변화 기술을 먼저 사용한 상대는 같은 턴 기습(우선도 1) 공격을 회피 (단, 속이다 +3은 관통)
    if (m.category === 'atk' && m.priority === 1 && st.statusGuard?.[other]) {
      log.push({ t: 'text', text: `${dn}은(는) 먼저 자세를 가다듬어 기습 공격을 깔끔히 피해 냈다!` });
      return;
    }
    if (this.rand() * 100 > m.accuracy) { log.push({ t: 'text', text: '그러나 빗나갔다!' }); return; }

    // 6) 트릭룸 / 순풍 / 날씨 / 상태이상 전용 기술
    if (m.category === 'trickRoom') {
      st.trickRoom = st.trickRoom > 0 ? 0 : 5;
      log.push({ t: 'field', weather: st.weather, trickRoom: st.trickRoom, tailwind: { ...st.tailwind } });
      log.push({ t: 'text', text: st.trickRoom > 0 ? '🌀 시공간이 뒤틀렸다! 5턴 동안 느린 루미부터 행동한다!' : '뒤틀렸던 시공간이 원래대로 돌아왔다!' });
      return;
    }
    if (m.category === 'tailwind') {
      st.tailwind[side] = 4;
      log.push({ t: 'field', weather: st.weather, trickRoom: st.trickRoom, tailwind: { ...st.tailwind } });
      log.push({ t: 'text', text: `🍃 ${side === 'me' ? '아군' : '상대'} 쪽에 거센 순풍이 불기 시작했다! (4턴 스피드 2배)` });
      return;
    }
    if (m.category === 'weather' && m.weather) {
      st.weather = m.weather;
      st.weatherTurns = 5;
      log.push({ t: 'field', weather: st.weather, trickRoom: st.trickRoom, tailwind: { ...st.tailwind } });
      const wTxt: Record<BattleWeather, string> = { sun: '☀️ 햇살이 강해졌다! (불꽃 1.5배 · 물 0.5배)', rain: '🌧️ 거센 비가 내리기 시작했다! (물 1.5배 · 불꽃 0.5배)', snow: '❄️ 눈이 내리기 시작했다! (얼음 방어 1.5배)', starfield: '✨ 별빛 필드가 펼쳐졌다! (빛·드래곤 1.3배)' };
      log.push({ t: 'text', text: wTxt[m.weather] });
      return;
    }
    if (m.category === 'status' && m.status) {
      this.applyStatus(st, other, def, m.status, log, false);
      return;
    }
    if (m.category === 'heal') {
      if (st.statusGuard) st.statusGuard[side] = true;
      if (side === 'foe') st.foeHealsUsed = (st.foeHealsUsed ?? 0) + 1;
      const max = this.maxHpOf(atk, !!st.level50); atk.hp = Math.min(max, atk.hp + Math.ceil(max / 2));
      log.push({ t: 'hp', side, hp: atk.hp, maxHp: max }); log.push({ t: 'text', text: `${an}의 체력이 회복되었다!` }); return;
    }
    if (m.stageChange || m.category === 'debuffAtk' || m.category === 'debuffDef' || m.category === 'buffDef' || m.category === 'buffAtk' || m.category === 'buffSpAtk' || m.category === 'buffSpd' || m.category === 'buffAll') {
      if (st.statusGuard) st.statusGuard[side] = true;
      const isBuff = m.category.startsWith('buff');
      const target = isBuff ? st.stage[side] : st.stage[other];
      const who = isBuff ? an : dn;
      if (m.stageChange) {
        let changed = false;
        const lbls: Record<keyof StageBlock, string> = { atk: '공격', def: '방어', spAtk: '특수공격', spDef: '특수방어', spd: '스피드' };
        for (const [k, delta] of Object.entries(m.stageChange) as [keyof StageBlock, number][]) {
          const next = Math.max(-6, Math.min(6, target[k] + delta));
          if (next !== target[k]) {
            target[k] = next;
            changed = true;
            log.push({ t: 'text', text: `${who}의 ${lbls[k]}이(가) ${Math.abs(delta) >= 2 ? '크게 ' : ''}${delta > 0 ? '올라갔다' : '떨어졌다'}!` });
          }
        }
        if (!changed) log.push({ t: 'text', text: '그러나 더 이상 변하지 않는다!' });
        return;
      }
      const key: keyof StageBlock =
        m.category === 'debuffAtk' || m.category === 'buffAtk' ? 'atk' :
        m.category === 'buffSpAtk' ? 'spAtk' :
        m.category === 'buffSpd' ? 'spd' : 'def';
      const delta = isBuff ? 1 : -1;
      if (Math.abs(target[key] + delta) > 6) { log.push({ t: 'text', text: '그러나 더 이상 변하지 않는다!' }); return; }
      target[key] += delta;
      if (key === 'def' && Math.abs(target.spDef + delta) <= 6) target.spDef += delta;
      const lbl = key === 'atk' ? '공격' : key === 'spAtk' ? '특수공격' : key === 'spd' ? '스피드' : '방어';
      log.push({ t: 'text', text: `${who}의 ${lbl}이(가) ${delta > 0 ? '올라갔다' : '떨어졌다'}!` });
      return;
    }

    const sa = this.effStats(atk, st, side), sd = this.effStats(def, st, other);
    const dmgClass = moveDamageClass(m);
    const isPhys = dmgClass === 'physical';
    let A = isPhys ? sa.atk * stageMul(st.stage[side].atk) : sa.spAtk * stageMul(st.stage[side].spAtk);
    let D = isPhys ? sd.def * stageMul(st.stage[other].def) : sd.spDef * stageMul(st.stage[other].spDef);
    if (isPhys && st.status[side][atk.uid] === 'brn') A *= 0.5; // 화상 시 물리 공격 50% 감소

    const atkHeld = heldOf(atk);
    const defHeld = heldOf(def);

    // 특성 & 지닌 도구 능력치 보정
    if (isPhys && atk.ability === 'huge_power') A *= 1.3;
    if (isPhys && atkHeld === 'choice_band') A *= 1.4;
    if (!isPhys && atkHeld === 'choice_specs') A *= 1.4;
    if (atk.ability === 'steadfast' && atk.hp <= sa.maxHp / 2) A *= 1.2;
    if (def.ability === 'marvel_scale' && def.hp <= sd.maxHp / 2) D *= 1.25;
    if (defHeld === 'eviolite' && SPECIES[def.species].evolves) D *= 1.35;
    if (st.weather === 'snow' && isPhys && this.activeDefType(def, st, other) === '얼음') D *= 1.5;

    let power = m.power;
    if (atk.ability === 'technician' && power <= 60) power = Math.floor(power * 1.35);
    if (
      (atk.ability === 'overgrow' && m.type === '풀' && atk.hp <= sa.maxHp / 3) ||
      (atk.ability === 'torrent' && m.type === '물' && atk.hp <= sa.maxHp / 3) ||
      (atk.ability === 'blaze' && m.type === '불' && atk.hp <= sa.maxHp / 3) ||
      (atk.ability === 'gale_wing' && m.type === '바람' && atk.hp <= sa.maxHp / 3)
    ) power = Math.floor(power * 1.5);
    if (atk.ability === 'sand_force' && m.type === '땅') power = Math.floor(power * 1.2);
    if (atk.ability === 'starlight' && m.type === '빛') power = Math.floor(power * 1.2);

    // 날씨 / 필드 배율
    let weatherMul = 1;
    if (st.weather === 'sun') weatherMul = m.type === '불' ? 1.5 : m.type === '물' ? 0.5 : 1;
    else if (st.weather === 'rain') weatherMul = m.type === '물' ? 1.5 : m.type === '불' ? 0.5 : 1;
    else if (st.weather === 'starfield') weatherMul = (m.type === '빛' || m.type === '드래곤') ? 1.3 : 1;

    const defType = this.activeDefType(def, st, other);
    const eff = effectiveness(m.type, defType);
    const origType = SPECIES[atk.species].type;
    const teraActive = st.terastallized[side] === atk.uid;
    const teraType = atk.teraType ?? origType;
    // 테라스탈 자속 보정: 원래 타입과 테라 타입이 일치하면 2.0배, 달라도 테라 타입 일치 시 1.5배!
    let stab = 1;
    if (teraActive && m.type === teraType) stab = origType === teraType ? 2.0 : 1.5;
    else if (m.type === origType) stab = atk.ability === 'adaptability' ? 1.5 : 1.25;

    const critChance = def.ability === 'shell_armor' ? 0 : atkHeld === 'scope_lens' ? 0.125 : 0.0625;
    const crit = this.rand() < critChance;
    const critMul = crit ? (atk.ability === 'sniper' ? 2.0 : 1.5) : 1;
    const orbMul = atkHeld === 'life_orb' ? 1.3 : 1;

    const effLevel = st.level50 ? 50 : atk.level;
    const base = (((2 * effLevel) / 5 + 2) * power * (A / Math.max(1, D))) / 40 + 2;
    let dmg = Math.max(1, Math.floor(base * stab * eff * weatherMul * critMul * orbMul * (0.85 + this.rand() * 0.15)));
    if (st.script === 'rival' && side === 'foe') dmg = Math.max(0, Math.min(Math.ceil(dmg * 0.7), def.hp - 1));

    // 일격 기절 방어: 옹골참 특성 / 기합의띠 도구
    let enduredBy: 'sturdy' | 'focus_sash' | null = null;
    if (def.hp === sd.maxHp && dmg >= def.hp && st.mode !== 'raid') {
      if (def.ability === 'sturdy') { dmg = def.hp - 1; enduredBy = 'sturdy'; }
      else if (defHeld === 'focus_sash') { dmg = def.hp - 1; enduredBy = 'focus_sash'; def.heldItem = undefined; }
    }

    const actualDmg = Math.min(def.hp, dmg);
    def.hp = Math.max(0, def.hp - dmg);
    if (other === 'foe' && st.mode === 'raid') st.raidDamageDealt = (st.raidDamageDealt ?? 0) + actualDmg;
    const defMaxHp = other === 'foe' && st.mode === 'raid' ? (st.raidMaxHp ?? sd.maxHp) : sd.maxHp;
    log.push({ t: 'hp', side: other, hp: def.hp, maxHp: defMaxHp, eff, crit });
    if (enduredBy === 'sturdy') log.push({ t: 'text', text: `${dn}은(는) 특성 [옹골참]으로 공격을 버텨냈다!` });
    else if (enduredBy === 'focus_sash') log.push({ t: 'text', text: `${dn}은(는) 지니고 있던 [기합의띠]로 버텨냈다!` });

    // 불꽃 공격에 맞으면 빙결 즉시 해동!
    if (m.type === '불' && st.status[other][def.uid] === 'frz' && def.hp > 0) {
      st.status[other][def.uid] = null;
      log.push({ t: 'status', side: other, status: null });
      log.push({ t: 'text', text: `뜨거운 불꽃으로 ${dn}의 얼음이 녹아내렸다!` });
    }

    // 풀죽음 부가효과 (속이다 100% 등)
    if (def.hp > 0 && m.flinchChance && this.rand() * 100 < m.flinchChance) {
      if (st.flinched) st.flinched[other] = true;
    }

    // 상태이상 부가효과 (명시된 statusChance 또는 고위력 불/전기/얼음 공격 10%)
    if (def.hp > 0 && !st.status[other][def.uid]) {
      const explicitStatus = m.status;
      const explicitChance = m.statusChance ?? 0;
      if (explicitStatus && explicitChance > 0 && this.rand() * 100 < explicitChance) {
        this.applyStatus(st, other, def, explicitStatus, log, true);
      } else if (!explicitStatus && m.power >= 65) {
        const autoStatus: StatusCondition | null = m.type === '불' ? 'brn' : m.type === '전기' ? 'par' : m.type === '얼음' ? 'frz' : m.type === '독' ? 'psn' : null;
        if (autoStatus && this.rand() < 0.1) this.applyStatus(st, other, def, autoStatus, log, true);
      }
    }

    // 반사 · 반동 데미지 (매직가드 특성이면 무효)
    if (atk.ability !== 'magic_guard') {
      if (moveId === 'struggle') {
        atk.hp = Math.max(0, atk.hp - Math.max(1, Math.floor(sa.maxHp / 4)));
        log.push({ t: 'hp', side, hp: atk.hp, maxHp: sa.maxHp });
        log.push({ t: 'text', text: `${an}은(는) 반동으로 데미지를 입었다!` });
      } else if (atkHeld === 'life_orb' && atk.hp > 0) {
        atk.hp = Math.max(0, atk.hp - Math.max(1, Math.floor(sa.maxHp / 10)));
        log.push({ t: 'hp', side, hp: atk.hp, maxHp: sa.maxHp });
        log.push({ t: 'text', text: `${an}은(는) 생명의구슬의 반동으로 체력이 조금 줄었다.` });
      }
      if (isPhys && defHeld === 'rocky_helmet' && atk.hp > 0) {
        atk.hp = Math.max(0, atk.hp - Math.max(1, Math.floor(sa.maxHp / 6)));
        log.push({ t: 'hp', side, hp: atk.hp, maxHp: sa.maxHp });
        log.push({ t: 'text', text: `${an}은(는) ${dn}의 울퉁불퉁멧에 부딪혀 데미지를 입었다!` });
      }
    }
    if (crit) log.push({ t: 'text', text: '급소에 맞았다!' });
    if (eff > 1) log.push({ t: 'text', text: '효과가 굉장했다!' });
    else if (eff < 1) log.push({ t: 'text', text: '효과가 별로인 듯하다...' });
  }

  /** 기절 처리. 배틀이 끝나면 true */
  private checkFaints(p: PlayerState, st: BattleState, log: BattleLog[]): boolean {
    let fainted = false;
    const foe = st.foes[st.foeIdx];
    if (foe.hp <= 0) {
      const fn = SPECIES[foe.species].name;
      log.push({ t: 'faint', side: 'foe' });
      log.push({ t: 'text', text: `${st.kind === 'wild' ? '야생 ' : '상대 '}${fn}은(는) 쓰러졌다!` });
      if (st.mode !== 'tower' && st.mode !== 'raid') this.giveExp(p, st, foe, log);
      const next = st.foes.findIndex((f) => f.hp > 0);
      if (next >= 0) {
        st.foeIdx = next; this.resetOnEntry(st, 'foe');
        st.participants = new Set([p.party[st.myIdx].uid]);
        const tr = st.tr!;
        log.push({ t: 'text', text: `${tr.name}은(는) ${SPECIES[st.foes[next].species].name}을(를) 내보냈다!` });
        this.pushFoeSend(st, log);
        this.onEnter(p, st, 'foe', log);
        fainted = true;
      } else {
        st.over = true;
        return true;
      }
    }
    const me = p.party[st.myIdx];
    if (me.hp <= 0 && !st.mustSwitch) {
      log.push({ t: 'faint', side: 'me' });
      log.push({ t: 'text', text: `${SPECIES[me.species].name}은(는) 쓰러졌다!` });
      if (p.party.some((c) => c.hp > 0)) {
        st.mustSwitch = true;
        log.push({ t: 'text', text: '다음에 내보낼 루미를 골라 주세요!' });
        return true;
      }
      st.over = true;
      return true;
    }
    return fainted;
  }

  private grantMemberExp(p: PlayerState, st: BattleState, c: CreatureInst, gain: number, evInfo: { stat: keyof NonNullable<CreatureInst['evs']>; amount: number }, log: BattleLog[], isShare = false) {
    c.exp += gain;
    // 노력치 획득 + 파워 시리즈 지닌 도구 추가 보너스
    const evGained = addEv(c, evInfo.stat, evInfo.amount);
    const pwr = c.heldItem ? POWER_ITEM_EV[c.heldItem] : undefined;
    const pwrGained = pwr ? addEv(c, pwr.stat, pwr.bonus) : 0;
    const evMsg = evGained || pwrGained
      ? ` (${[evGained ? `${STAT_SHORT[evInfo.stat]} 노력치+${evGained}` : '', pwrGained && pwr ? `${STAT_SHORT[pwr.stat]}+${pwrGained}` : ''].filter(Boolean).join(', ')})`
      : '';
    log.push({ t: 'text', text: `${SPECIES[c.species].name}은(는) ${isShare ? '학습장치로 ' : ''}경험치 ${gain}을(를) 얻었다!${evMsg}` });

    let leveled = false;
    while (c.exp >= expToNext(c.level) && c.level < MAX_LEVEL) {
      c.exp -= expToNext(c.level); const before = stats(c).maxHp; c.level++; leveled = true;
      c.hp = Math.min(stats(c).maxHp, c.hp + (stats(c).maxHp - before));
      log.push({ t: 'text', text: `${SPECIES[c.species].name}의 레벨이 ${c.level}(으)로 올랐다!` });
      const learn = SPECIES[c.species].learnset.filter(([lv]) => lv === c.level).map(([, m]) => m);
      for (const mv of learn) if (!c.moves.includes(mv)) {
        const beforeMv = { moves: [...c.moves], pp: c.pp ? [...c.pp] : undefined };
        if (c.moves.length >= 4) c.moves.shift();
        c.moves.push(mv);
        syncPp(c, beforeMv);
        log.push({ t: 'text', text: `${SPECIES[c.species].name}은(는) 새로 ${MOVES[mv].name}을(를) 배웠다!` });
      }
    }
    if (c === p.party[st.myIdx]) log.push({ t: 'exp', exp: c.exp, expNext: expToNext(c.level), level: c.level, leveled });
    const evo = SPECIES[c.species].evolves;
    if (leveled && evo && c.level >= evo.level && SPECIES[evo.to]) {
      const from = SPECIES[c.species].name, before = stats(c).maxHp;
      c.species = evo.to;
      c.hp = Math.min(stats(c).maxHp, c.hp + (stats(c).maxHp - before));
      if (!p.seen.includes(evo.to)) p.seen.push(evo.to);
      if (!p.caught.includes(evo.to)) p.caught.push(evo.to);
      log.push({ t: 'text', text: `…어라? ${from}의 모습이…!` }, { t: 'text', text: `축하합니다! ${from}은(는) ${SPECIES[evo.to].name}(으)로 진화했다!` });
      // 진화한 모습이 진화 레벨 ~ 지금 레벨에 배우는 기술
      for (const mv of learnOnEvolve(c, evo.level)) log.push({ t: 'text', text: `${SPECIES[c.species].name}은(는) 새로 ${MOVES[mv].name}을(를) 배웠다!` });
      if (canUseOmni(c.species).ok) {
        log.push({ t: 'text', text: `💎 최종 진화 달성! 이제 ${SPECIES[c.species].name}은(는) 배틀에서 [별빛 테라스탈]과 [별빛 각성]을 사용할 수 있다!` });
      }
    }
  }

  /** 빛기둥 레이드 토벌: 배틀 밖에 있는 파티원도 살아있는 루미 모두 경험치 */
  raidExp(p: PlayerState, species: string, level: number): BattleLog[] {
    const log: BattleLog[] = [];
    const foe = makeCreature(species, level, this.rand, { allowShiny: false });
    const alive = p.party.filter((c) => c.hp > 0);
    const st = { kind: 'trainer', myIdx: Math.max(0, p.party.findIndex((c) => c.hp > 0)), participants: new Set(alive.map((c) => c.uid)) } as unknown as BattleState;
    this.giveExp(p, st, foe, log);
    return log;
  }

  private giveExp(p: PlayerState, st: BattleState, foe: CreatureInst, log: BattleLog[]) {
    const expPct = partyPassiveTotals(p.party).exp;
    const lanternBonus = p.map.startsWith('sol_') && p.inventory.some((s) => s.itemId === 'solar_lantern' && s.quantity > 0) ? 0.15 : 0;
    const bonus = 1 + expPct / 100 + lanternBonus;
    const total = Math.floor(((SPECIES[foe.species].expYield * foe.level) / 6) * (st.kind === 'trainer' ? 1.5 : 1) * bonus);
    const evInfo = evYieldOf(foe.species);
    const members = p.party.filter((c) => st.participants.has(c.uid) && c.hp > 0);
    for (const c of members) {
      const gain = Math.max(1, Math.floor(total / Math.max(1, members.length)));
      this.grantMemberExp(p, st, c, gain, evInfo, log, false);
    }
    // 학습장치(held_exp_share) 지닌 비참전 파티원에게 경험치 50% + 노력치 공유
    const sharers = p.party.filter((c) => !st.participants.has(c.uid) && c.hp > 0 && heldOf(c) === 'exp_share');
    for (const c of sharers) {
      const gain = Math.max(1, Math.floor(total * 0.5));
      this.grantMemberExp(p, st, c, gain, evInfo, log, true);
    }
  }

  /** 기절한 루미 대신 내보낼 루미를 아직 안 골랐을 때 */
  private needSwitch(p: PlayerState, st: BattleState): BattleUpdate {
    return { view: this.view(p, st), log: [{ t: 'text', text: '먼저 다음에 내보낼 루미를 골라 주세요!' }] };
  }

  private finish(p: PlayerState, st: BattleState, log: BattleLog[]): BattleUpdate {
    let ended: BattleUpdate['ended'];
    if (st.over) {
      if (st.mode === 'raid') ended = p.party.some((c) => c.hp > 0) ? 'win' : 'lose';
      else ended = st.foes.every((f) => f.hp <= 0) ? 'win' : 'lose';
    }
    return { view: this.view(p, st), log, ended };
  }
}
