// 루미 배틀 엔진 (서버 권한). 순수 로직 — Phaser/DOM 의존 없음
// 포켓몬 스타일 6대 능력치(종족치·IV·EV·성격·이로치) · 물리/특수 · 특성 · 지닌 도구 · 노력치/학습장치 지원
import { ENCOUNTERS, ITEMS, MOVES, SPECIES, TRAINERS } from '../data';
import type { BattleLog, BattleUpdate, BattleView, CreatureInst, CreatureView, LumiType, PlayerState, TrainerDef } from '../types';
import {
  ABILITIES,
  BASE_SHINY_RATE,
  POWER_ITEM_EV,
  STAT_SHORT,
  addEv,
  calcStats,
  ensureCreatureRpg,
  evYieldOf,
  initCreatureRpg,
  moveDamageClass,
} from './lumiRpg';
import { lifeDexSummary } from './lifeDex';
import { partyPassiveTotals } from './partyPassives';

export type Rand = () => number;

// ── 능력치 / 생성 ─────────────────────────────────────
export function stats(c: CreatureInst) {
  return calcStats(c);
}
export const expToNext = (level: number) => Math.floor(level * level * 4 + 10);
/** 만렙 */
export const MAX_LEVEL = 100;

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

export function view(c: CreatureInst): CreatureView {
  ensureCreatureRpg(c);
  const s = SPECIES[c.species];
  const ab = c.ability ? ABILITIES[c.ability] : undefined;
  return {
    uid: c.uid, species: c.species, name: s.name, type: s.type, level: c.level, hp: c.hp, maxHp: stats(c).maxHp, exp: c.exp, expNext: expToNext(c.level),
    shiny: c.shiny, ability: c.ability, abilityName: ab?.name, nature: c.nature, heldItem: c.heldItem,
    moves: c.moves.map((id, i) => {
      const mv = MOVES[id];
      return { id, name: mv.name, type: mv.type, power: mv.power, category: mv.category, damageClass: moveDamageClass(mv), pp: ppLeft(c, i), maxPp: maxPp(id) };
    }),
  };
}
export function effectiveness(atk: LumiType, def: LumiType) { return ENCOUNTERS.typeChart[atk]?.[def] ?? 1; }

/** 기술을 고르기 전에 보여 주는 상성 안내 (초보자용) — 공격 기술은 상대 타입과의 배율, 변화 기술은 무엇을 하는지 */
export type MatchupTone = 'super' | 'normal' | 'weak' | 'none' | 'status';
export function matchupOf(move: { type: LumiType; category: string }, defType: LumiType): { tone: MatchupTone; label: string; eff: number } {
  if (move.category !== 'atk') {
    const label = move.category === 'heal' ? '자신 회복' : move.category.startsWith('buff') ? '자신 강화' : '상대 약화';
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

export interface BattleState {
  kind: 'wild' | 'trainer';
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
}
const stageMul = (s: number) => (s >= 0 ? (2 + s) / 2 : 2 / (2 - s));
const heldOf = (c: CreatureInst) => (c.heldItem ? ITEMS[c.heldItem]?.heldEffect : undefined);

export class BattleEngine {
  constructor(private rand: Rand) {}

  startWild(p: PlayerState, species: string, level: number, bg: string, opts?: { shinyMul?: number }): { state: BattleState; update: BattleUpdate } {
    // 생활 도감 50%(45종) 이상 달성 시 이로치 확률 소폭 상승 (1/128 → 1/96) · 챌린지 던전 2배 보정
    const baseRate = lifeDexSummary(p).total >= 45 ? 1 / 96 : BASE_SHINY_RATE;
    const shinyRate = Math.min(0.5, baseRate * (opts?.shinyMul ?? 1));
    const foe = makeCreature(species, level, this.rand, { allowShiny: true, shinyRate });
    const myIdx = Math.max(0, p.party.findIndex((c) => c.hp > 0));
    ensureCreatureRpg(p.party[myIdx]);
    const st: BattleState = { kind: 'wild', turn: 0, bg, foes: [foe], foeIdx: 0, myIdx, stage: { me: freshStage(), foe: freshStage() }, over: false, participants: new Set([p.party[myIdx].uid]) };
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
    const st: BattleState = { kind: 'trainer', trainerId, tr, script, turn: 0, bg: bg ?? (tr.map === 'route1' || tr.map === 'farm' ? 'grass' : 'town'), foes, foeIdx: 0, myIdx, stage: { me: freshStage(), foe: freshStage() }, over: false, participants: new Set([p.party[myIdx].uid]) };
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

  view(p: PlayerState, st: BattleState): BattleView {
    const tr = st.tr;
    return {
      kind: st.kind, bg: st.bg,
      trainer: tr ? { name: tr.name, title: tr.title, sprite: tr.sprite, left: st.foes.filter((f) => f.hp > 0).length } : undefined,
      me: view(p.party[st.myIdx]), foe: view(st.foes[st.foeIdx]),
      party: p.party.map((c) => ({ uid: c.uid, species: c.species, name: SPECIES[c.species].name, level: c.level, hp: c.hp, maxHp: stats(c).maxHp, shiny: c.shiny })),
      bag: { ...p.bag },
      mustSwitch: st.mustSwitch || undefined,
    };
  }

  private effectiveSpeed(c: CreatureInst, stg: StageBlock): number {
    let spd = stats(c).spd * stageMul(stg.spd);
    if (c.ability === 'swift_foot') spd *= 1.2;
    if (heldOf(c) === 'choice_scarf') spd *= 1.4;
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

  /** 턴 종료 시 발동 효과 (먹다남은음식 등) */
  private endTurn(p: PlayerState, st: BattleState, log: BattleLog[]) {
    if (st.over) return;
    for (const side of ['me', 'foe'] as const) {
      const c = side === 'me' ? p.party[st.myIdx] : st.foes[st.foeIdx];
      if (!c || c.hp <= 0) continue;
      const max = stats(c).maxHp;
      if (heldOf(c) === 'leftovers' && c.hp < max) {
        const heal = Math.max(1, Math.floor(max / 16));
        c.hp = Math.min(max, c.hp + heal);
        log.push({ t: 'hp', side, hp: c.hp, maxHp: max });
        log.push({ t: 'text', text: `${SPECIES[c.species].name}은(는) 먹다남은음식으로 체력을 조금 회복했다!` });
      }
    }
  }

  // ── 한 턴 ──────────────────────────────────────────
  move(p: PlayerState, st: BattleState, index: number) {
    if (st.mustSwitch) return this.needSwitch(p, st);
    const me = p.party[st.myIdx], foe = st.foes[st.foeIdx];
    const log: BattleLog[] = [];
    const i = me.moves[index] ? index : 0;
    let myMove = me.moves[i];
    const anyLeft = me.moves.some((_, k) => ppLeft(me, k) > 0);
    if (!anyLeft) myMove = 'struggle';
    else if (ppLeft(me, i) <= 0) { log.push({ t: 'text', text: '기술의 남은 PP가 없다!' }); return { view: this.view(p, st), log }; }
    else { if (!me.pp || me.pp.length !== me.moves.length) syncPp(me); me.pp![i] = ppLeft(me, i) - 1; }
    const foeMove = this.foeChoice(st, foe);
    // 비공격(버프·디버프·회복) 기술은 스피드 무관 우선 선공 (우선도 +3) → 기습(+1)보다도 먼저 발동
    const effPri = (mid: string) => {
      const mv = MOVES[mid];
      if (!mv) return 0;
      return mv.category !== 'atk' ? Math.max(mv.priority, 3) : mv.priority;
    };
    const mPri = effPri(myMove), fPri = effPri(foeMove);
    const mySpd = this.effectiveSpeed(me, st.stage.me);
    const foeSpd = this.effectiveSpeed(foe, st.stage.foe);
    const meFirst = mPri !== fPri ? mPri > fPri : mySpd > foeSpd || (mySpd === foeSpd && this.rand() < 0.5);
    st.statusGuard = { me: false, foe: false };
    const order: ['me' | 'foe', string][] = meFirst ? [['me', myMove], ['foe', foeMove]] : [['foe', foeMove], ['me', myMove]];
    for (const [side, mv] of order) {
      if (st.over) break;
      const atk = side === 'me' ? p.party[st.myIdx] : st.foes[st.foeIdx];
      if (atk.hp <= 0) continue;
      this.useMove(p, st, side, mv, log);
      if (this.checkFaints(p, st, log)) break;
    }
    st.statusGuard = undefined;
    this.endTurn(p, st, log);
    return this.finish(p, st, log);
  }

  /** 아이템 사용 (루미볼 / 회복약 / 도핑약) — 상대가 공격할 기회를 가짐 */
  item(p: PlayerState, st: BattleState, itemId: string) {
    if (st.mustSwitch) return { ok: true as const, update: this.needSwitch(p, st) };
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
      st.myIdx = index; st.stage.me = freshStage(); st.participants.add(c.uid);
      log.push({ t: 'send', side: 'me', view: view(c) });
      this.onEnter(p, st, 'me', log);
      return this.finish(p, st, log);
    }
    // 재생력 특성: 교체되어 들어갈 때 최대 HP의 1/4 회복
    if (prev.ability === 'regenerator' && prev.hp > 0) {
      const max = stats(prev).maxHp;
      prev.hp = Math.min(max, prev.hp + Math.max(1, Math.floor(max / 4)));
    }
    log.push({ t: 'text', text: `돌아와, ${SPECIES[prev.species].name}!` });
    log.push({ t: 'recall', side: 'me' });
    log.push({ t: 'text', text: `가라, ${SPECIES[c.species].name}!` });
    st.myIdx = index; st.stage.me = freshStage(); st.participants.add(c.uid);
    log.push({ t: 'send', side: 'me', view: view(c) });
    this.onEnter(p, st, 'me', log);
    this.foeTurn(p, st, log);
    this.endTurn(p, st, log);
    return this.finish(p, st, log);
  }

  run(p: PlayerState, st: BattleState) {
    if (st.mustSwitch) return this.needSwitch(p, st);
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
    this.useMove(p, st, 'foe', this.foeChoice(st, foe), log);
    this.checkFaints(p, st, log);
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
    log.push({ t: 'text', text: `${prefix}${an}의 ${m.name}!` });
    log.push({ t: 'attack', side, move: moveId, type: m.type });
    // 버프·변화 기술을 먼저 사용한 상대는 같은 턴 기습(우선도>0) 공격을 회피
    if (m.category === 'atk' && m.priority > 0 && st.statusGuard?.[other]) {
      log.push({ t: 'text', text: `${dn}은(는) 먼저 자세를 가다듬어 기습 공격을 깔끔히 피해 냈다!` });
      return;
    }
    if (this.rand() * 100 > m.accuracy) { log.push({ t: 'text', text: '그러나 빗나갔다!' }); return; }
    if (m.category === 'heal') {
      if (st.statusGuard) st.statusGuard[side] = true;
      if (side === 'foe') st.foeHealsUsed = (st.foeHealsUsed ?? 0) + 1;
      const max = stats(atk).maxHp; atk.hp = Math.min(max, atk.hp + Math.ceil(max / 2));
      log.push({ t: 'hp', side, hp: atk.hp, maxHp: max }); log.push({ t: 'text', text: `${an}의 체력이 회복되었다!` }); return;
    }
    if (m.category === 'debuffAtk' || m.category === 'debuffDef' || m.category === 'buffDef' || m.category === 'buffAtk' || m.category === 'buffSpAtk' || m.category === 'buffSpd') {
      if (st.statusGuard) st.statusGuard[side] = true;
      const isBuff = m.category.startsWith('buff');
      const target = isBuff ? st.stage[side] : st.stage[other];
      const key: keyof StageBlock =
        m.category === 'debuffAtk' || m.category === 'buffAtk' ? 'atk' :
        m.category === 'buffSpAtk' ? 'spAtk' :
        m.category === 'buffSpd' ? 'spd' : 'def';
      const delta = isBuff ? 1 : -1;
      if (Math.abs(target[key] + delta) > 4) { log.push({ t: 'text', text: '그러나 더 이상 변하지 않는다!' }); return; }
      target[key] += delta;
      if (key === 'def' && Math.abs(target.spDef + delta) <= 4) target.spDef += delta;
      const who = isBuff ? an : dn;
      const lbl = key === 'atk' ? '공격' : key === 'spAtk' ? '특수공격' : key === 'spd' ? '스피드' : '방어';
      log.push({ t: 'text', text: `${who}의 ${lbl}이(가) ${delta > 0 ? '올라갔다' : '떨어졌다'}!` });
      return;
    }

    const sa = stats(atk), sd = stats(def);
    const dmgClass = moveDamageClass(m);
    const isPhys = dmgClass === 'physical';
    let A = isPhys ? sa.atk * stageMul(st.stage[side].atk) : sa.spAtk * stageMul(st.stage[side].spAtk);
    let D = isPhys ? sd.def * stageMul(st.stage[other].def) : sd.spDef * stageMul(st.stage[other].spDef);

    const atkHeld = heldOf(atk);
    const defHeld = heldOf(def);

    // 특성 & 지닌 도구 능력치 보정
    if (isPhys && atk.ability === 'huge_power') A *= 1.3;
    if (isPhys && atkHeld === 'choice_band') A *= 1.4;
    if (!isPhys && atkHeld === 'choice_specs') A *= 1.4;
    if (atk.ability === 'steadfast' && atk.hp <= sa.maxHp / 2) A *= 1.2;
    if (def.ability === 'marvel_scale' && def.hp <= sd.maxHp / 2) D *= 1.25;
    if (defHeld === 'eviolite' && SPECIES[def.species].evolves) D *= 1.35;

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

    const eff = effectiveness(m.type, SPECIES[def.species].type);
    const sameType = m.type === SPECIES[atk.species].type;
    const stab = sameType ? (atk.ability === 'adaptability' ? 1.5 : 1.25) : 1;
    const critChance = def.ability === 'shell_armor' ? 0 : atkHeld === 'scope_lens' ? 0.125 : 0.0625;
    const crit = this.rand() < critChance;
    const critMul = crit ? (atk.ability === 'sniper' ? 2.0 : 1.5) : 1;
    const orbMul = atkHeld === 'life_orb' ? 1.3 : 1;

    const base = (((2 * atk.level) / 5 + 2) * power * (A / Math.max(1, D))) / 40 + 2;
    let dmg = Math.max(1, Math.floor(base * stab * eff * critMul * orbMul * (0.85 + this.rand() * 0.15)));
    if (st.script === 'rival' && side === 'foe') dmg = Math.max(0, Math.min(Math.ceil(dmg * 0.7), def.hp - 1));

    // 일격 기절 방어: 옹골참 특성 / 기합의띠 도구
    let enduredBy: 'sturdy' | 'focus_sash' | null = null;
    if (def.hp === sd.maxHp && dmg >= def.hp) {
      if (def.ability === 'sturdy') { dmg = def.hp - 1; enduredBy = 'sturdy'; }
      else if (defHeld === 'focus_sash') { dmg = def.hp - 1; enduredBy = 'focus_sash'; def.heldItem = undefined; }
    }

    def.hp = Math.max(0, def.hp - dmg);
    log.push({ t: 'hp', side: other, hp: def.hp, maxHp: sd.maxHp, eff, crit });
    if (enduredBy === 'sturdy') log.push({ t: 'text', text: `${dn}은(는) 특성 [옹골참]으로 공격을 버텨냈다!` });
    else if (enduredBy === 'focus_sash') log.push({ t: 'text', text: `${dn}은(는) 지니고 있던 [기합의띠]로 버텨냈다!` });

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
      this.giveExp(p, st, foe, log);
      const next = st.foes.findIndex((f) => f.hp > 0);
      if (next >= 0) {
        st.foeIdx = next; st.stage.foe = freshStage();
        st.participants = new Set([p.party[st.myIdx].uid]);
        const tr = st.tr!;
        log.push({ t: 'text', text: `${tr.name}은(는) ${SPECIES[st.foes[next].species].name}을(를) 내보냈다!` });
        log.push({ t: 'send', side: 'foe', view: view(st.foes[next]) });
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
    }
  }

  private giveExp(p: PlayerState, st: BattleState, foe: CreatureInst, log: BattleLog[]) {
    const expPct = partyPassiveTotals(p.party).exp;
    const bonus = 1 + expPct / 100;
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
    if (st.over) ended = st.foes.every((f) => f.hp <= 0) ? 'win' : 'lose';
    return { view: this.view(p, st), log, ended };
  }
}
