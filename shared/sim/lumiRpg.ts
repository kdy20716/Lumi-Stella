// 루미 RPG 핵심 엔진 (포켓몬 스타일 6대 능력치 · 종족치 · 개체치 IV · 노력치 EV · 성격 25종 · 특성 · 물리/특수 · 이로치 보너스)
import { MOVES, SPECIES } from '../data';
import type { CreatureInst, DamageClass, LumiType, MoveDef, NatureId, StatBlock, StatKey } from '../types';

export const STAT_KEYS: StatKey[] = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'spd'];
export const STAT_LABELS: Record<StatKey, string> = {
  hp: '체력',
  atk: '공격',
  def: '방어',
  spAtk: '특수공격',
  spDef: '특수방어',
  spd: '스피드',
};
export const STAT_SHORT: Record<StatKey, string> = {
  hp: 'HP',
  atk: '공격',
  def: '방어',
  spAtk: '특공',
  spDef: '특방',
  spd: '스피드',
};

export const MAX_LEVEL = 150;
export const MAX_IV = 31;
export const MAX_EV_PER_STAT = 252;
export const MAX_EV_TOTAL = 510;
/** 이로치(Shiny) 루미의 종족치 미세 보너스 (6개 능력치 각각 +4 → 총합 +24, 일반보다 아주 살짝 강함) */
export const SHINY_BASE_BONUS = 4;
/** 야생 루미 기본 이로치 등장 확률 (1/128) */
export const BASE_SHINY_RATE = 1 / 128;

export interface NatureDef {
  id: NatureId;
  name: string;
  up?: Exclude<StatKey, 'hp'>;
  down?: Exclude<StatKey, 'hp'>;
}

/** 포켓몬 표준 25종 성격표 (5종 무보정 + 20종 +10% / -10%) */
export const NATURES: Record<NatureId, NatureDef> = {
  hardy:   { id: 'hardy',   name: '노력' },
  lonely:  { id: 'lonely',  name: '외로움', up: 'atk',   down: 'def' },
  brave:   { id: 'brave',   name: '용감',   up: 'atk',   down: 'spd' },
  adamant: { id: 'adamant', name: '고집',   up: 'atk',   down: 'spAtk' },
  naughty: { id: 'naughty', name: '개구쟁이', up: 'atk', down: 'spDef' },
  bold:    { id: 'bold',    name: '대담',   up: 'def',   down: 'atk' },
  docile:  { id: 'docile',  name: '온순' },
  relaxed: { id: 'relaxed', name: '무사태평', up: 'def', down: 'spd' },
  impish:  { id: 'impish',  name: '장난꾸러기', up: 'def', down: 'spAtk' },
  lax:     { id: 'lax',     name: '촐랑',   up: 'def',   down: 'spDef' },
  timid:   { id: 'timid',   name: '겁쟁이', up: 'spd',   down: 'atk' },
  hasty:   { id: 'hasty',   name: '성급',   up: 'spd',   down: 'def' },
  serious: { id: 'serious', name: '성실' },
  jolly:   { id: 'jolly',   name: '명랑',   up: 'spd',   down: 'spAtk' },
  naive:   { id: 'naive',   name: '천진난만', up: 'spd', down: 'spDef' },
  modest:  { id: 'modest',  name: '조심',   up: 'spAtk', down: 'atk' },
  mild:    { id: 'mild',    name: '의젓',   up: 'spAtk', down: 'def' },
  quiet:   { id: 'quiet',   name: '냉정',   up: 'spAtk', down: 'spd' },
  bashful: { id: 'bashful', name: '수줍음' },
  rash:    { id: 'rash',    name: '덜렁',   up: 'spAtk', down: 'spDef' },
  calm:    { id: 'calm',    name: '차분',   up: 'spDef', down: 'atk' },
  gentle:  { id: 'gentle',  name: '얌전',   up: 'spDef', down: 'def' },
  sassy:   { id: 'sassy',   name: '건방',   up: 'spDef', down: 'spd' },
  careful: { id: 'careful', name: '신중',   up: 'spDef', down: 'spAtk' },
  quirky:  { id: 'quirky',  name: '변덕' },
};
export const NATURE_IDS = Object.keys(NATURES) as NatureId[];

export interface AbilityDef {
  id: string;
  name: string;
  description: string;
}

/** 루미 특성 18종 (배틀 엔진에서 실제 효과 발동) */
export const ABILITIES: Record<string, AbilityDef> = {
  overgrow:    { id: 'overgrow',    name: '심록',     description: 'HP가 1/3 이하일 때 풀 타입 기술의 위력이 1.5배가 된다.' },
  torrent:     { id: 'torrent',     name: '급류',     description: 'HP가 1/3 이하일 때 물 타입 기술의 위력이 1.5배가 된다.' },
  blaze:       { id: 'blaze',       name: '맹화',     description: 'HP가 1/3 이하일 때 불 타입 기술의 위력이 1.5배가 된다.' },
  gale_wing:   { id: 'gale_wing',   name: '질풍날개', description: 'HP가 1/3 이하일 때 바람 타입 기술의 위력이 1.5배가 된다.' },
  sand_force:  { id: 'sand_force',  name: '모래의힘', description: '땅 타입 기술의 위력이 항상 1.2배가 된다.' },
  starlight:   { id: 'starlight',   name: '성광',     description: '빛 타입 기술의 위력이 항상 1.2배가 된다.' },
  adaptability:{ id: 'adaptability',name: '적응력',   description: '자신과 같은 타입 기술의 자속 보정이 1.25배에서 1.5배로 오른다.' },
  intimidate:  { id: 'intimidate',  name: '위협',     description: '배틀에 등장할 때 상대를 위축시켜 공격을 1단계 낮춘다.' },
  sturdy:      { id: 'sturdy',      name: '옹골참',   description: 'HP가 가득할 때 일격에 쓰러질 공격을 받아도 HP 1로 버틴다.' },
  huge_power:  { id: 'huge_power',  name: '천하장사', description: '물리 공격의 최종 위력이 1.3배 올라간다.' },
  magic_guard: { id: 'magic_guard', name: '매직가드', description: '생명의구슬·발버둥 등의 반동 데미지를 입지 않는다.' },
  sniper:      { id: 'sniper',      name: '스나이퍼', description: '급소에 맞혔을 때 데미지가 1.5배에서 2.0배로 증가한다.' },
  regenerator: { id: 'regenerator', name: '재생력',   description: '배틀에서 다른 루미와 교체해 들어갈 때 최대 HP의 1/4을 회복한다.' },
  shell_armor: { id: 'shell_armor', name: '조가비갑옷', description: '단단한 껍질로 상대의 급소 공격을 완전히 막아낸다.' },
  swift_foot:  { id: 'swift_foot',  name: '속보',     description: '민첩한 발놀림으로 배틀 중 스피드가 1.2배가 된다.' },
  technician:  { id: 'technician',  name: '테크니션', description: '위력 60 이하인 기술의 위력을 1.35배로 끌어올린다.' },
  steadfast:   { id: 'steadfast',   name: '불굴의마음', description: 'HP가 절반 이하일 때 공격과 특수공격 위력이 1.2배가 된다.' },
  marvel_scale:{ id: 'marvel_scale',name: '신비의비늘', description: 'HP가 절반 이하일 때 방어와 특수방어가 1.25배가 된다.' },
};

const TYPE_ABILITY_POOL: Record<LumiType, [string, string, string]> = {
  '풀':   ['overgrow', 'regenerator', 'technician'],
  '물':   ['torrent', 'shell_armor', 'marvel_scale'],
  '불':   ['blaze', 'intimidate', 'sniper'],
  '바람': ['gale_wing', 'swift_foot', 'sniper'],
  '땅':   ['sand_force', 'sturdy', 'huge_power'],
  '빛':   ['starlight', 'magic_guard', 'adaptability'],
  '노말': ['adaptability', 'technician', 'steadfast'],
  '요정': ['magic_guard', 'regenerator', 'marvel_scale'],
  '격투': ['huge_power', 'steadfast', 'intimidate'],
  '암흑': ['intimidate', 'sniper', 'technician'],
  '드래곤': ['marvel_scale', 'intimidate', 'adaptability'],
  '얼음': ['marvel_scale', 'magic_guard', 'sniper'],
  '전기': ['swift_foot', 'starlight', 'technician'],
  '강철': ['sturdy', 'shell_armor', 'steadfast'],
  '에스퍼': ['magic_guard', 'starlight', 'adaptability'],
  '독': ['intimidate', 'regenerator', 'sniper'],
};

/** 안정적인 문자열 해시 (구버전 세이브의 루미가 접속할 때마다 능력치가 바뀌지 않게 고정) */
function stableHash(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function seededRand(seed: number): () => number {
  let s = seed || 1337;
  return () => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

/** 종족의 특성 후보 목록 반환 (2~3종) */
export function speciesAbilities(speciesId: string): string[] {
  const sp = SPECIES[speciesId];
  if (!sp) return ['adaptability', 'technician'];
  if (sp.abilities?.length) return sp.abilities;
  const pool = TYPE_ABILITY_POOL[sp.type] ?? TYPE_ABILITY_POOL['노말'];
  if (sp.legend) return [pool[0], 'magic_guard', 'adaptability'];
  return [...pool];
}

/** 종족치 6대 능력치 계산 (기존 4스탯 데이터에서 spAtk/spDef 자동 파생 + 이로치 미세 보너스 +4) */
export function baseStatsOf(speciesId: string, shiny = false): StatBlock {
  const sp = SPECIES[speciesId];
  const b = sp?.base ?? { hp: 50, atk: 50, def: 50, spd: 50 };
  // 타입 성향에 따라 spAtk / spDef 를 자연스럽게 분화
  const specialBias = sp?.type === '빛' || sp?.type === '불' || sp?.type === '물' || sp?.type === '풀' || sp?.type === '바람' || sp?.type === '요정' || sp?.type === '전기' || sp?.type === '얼음' || sp?.type === '에스퍼' || sp?.type === '독';
  const spAtk = b.spAtk ?? Math.max(25, Math.min(180, Math.round(b.atk * (specialBias ? 1.06 : 0.88) + (b.spd - b.def) * 0.08)));
  const spDef = b.spDef ?? Math.max(25, Math.min(180, Math.round(b.def * (specialBias ? 1.04 : 0.92) + (b.hp - b.atk) * 0.06)));
  const bonus = shiny ? SHINY_BASE_BONUS : 0;
  return {
    hp: b.hp + bonus,
    atk: b.atk + bonus,
    def: b.def + bonus,
    spAtk: spAtk + bonus,
    spDef: spDef + bonus,
    spd: b.spd + bonus,
  };
}

/** 종족치 총합 (BST) */
export function baseStatTotal(speciesId: string, shiny = false): number {
  const b = baseStatsOf(speciesId, shiny);
  return b.hp + b.atk + b.def + b.spAtk + b.spDef + b.spd;
}

/** 성격 배율 (1.1 / 0.9 / 1.0) */
export function natureMultiplier(nature: NatureId | undefined, stat: Exclude<StatKey, 'hp'>): number {
  const n = nature ? NATURES[nature] : undefined;
  if (!n) return 1;
  if (n.up === stat) return 1.1;
  if (n.down === stat) return 0.9;
  return 1;
}

export function emptyStats(): StatBlock {
  return { hp: 0, atk: 0, def: 0, spAtk: 0, spDef: 0, spd: 0 };
}

export function evTotalOf(evs?: Partial<StatBlock>): number {
  if (!evs) return 0;
  return STAT_KEYS.reduce((sum, k) => sum + Math.max(0, Math.floor(evs[k] ?? 0)), 0);
}

/** 개체치 등급 판정 (포켓몬 저지 스타일) */
export function ivGrade(v: number): { rank: 'S' | 'A' | 'B' | 'C' | 'D'; label: string; color: string } {
  if (v >= 31) return { rank: 'S', label: '최고(V)', color: '#d97706' };
  if (v >= 26) return { rank: 'A', label: '훌륭함', color: '#16a34a' };
  if (v >= 16) return { rank: 'B', label: '꽤 좋음', color: '#2563eb' };
  if (v >= 6)  return { rank: 'C', label: '보통', color: '#6b7280' };
  return { rank: 'D', label: '아쉬움', color: '#9ca3af' };
}

/** 신규 루미 개체치·성격·특성·이로치 초기화 */
export function initCreatureRpg(
  c: CreatureInst,
  rand: () => number = Math.random,
  opts?: { forceShiny?: boolean; allowShiny?: boolean; shinyRate?: number; guaranteedV?: number },
): CreatureInst {
  const sp = SPECIES[c.species];
  const isShiny = opts?.forceShiny ?? (opts?.allowShiny ? rand() < (opts.shinyRate ?? BASE_SHINY_RATE) : !!c.shiny);
  c.shiny = isShiny || undefined;

  const ivs: StatBlock = {
    hp: Math.floor(rand() * (MAX_IV + 1)),
    atk: Math.floor(rand() * (MAX_IV + 1)),
    def: Math.floor(rand() * (MAX_IV + 1)),
    spAtk: Math.floor(rand() * (MAX_IV + 1)),
    spDef: Math.floor(rand() * (MAX_IV + 1)),
    spd: Math.floor(rand() * (MAX_IV + 1)),
  };
  // 전설/환상 또는 이로치는 최소 3V 보장 (사냥·포획 보람 강화)
  const vCount = opts?.guaranteedV ?? (sp?.legend || isShiny ? 3 : 0);
  if (vCount > 0) {
    const pool = [...STAT_KEYS];
    for (let i = 0; i < Math.min(vCount, pool.length); i++) {
      const idx = Math.floor(rand() * pool.length);
      const [pick] = pool.splice(idx, 1);
      ivs[pick] = MAX_IV;
    }
  }
  c.ivs = ivs;
  c.evs = emptyStats();
  c.nature = NATURE_IDS[Math.floor(rand() * NATURE_IDS.length)];
  const abs = speciesAbilities(c.species);
  // 앞의 2개는 일반 특성, 3번째는 드물게(15%) 숨겨진 특성
  c.ability = abs.length >= 3 && rand() < 0.15 ? abs[2] : abs[Math.floor(rand() * Math.min(2, abs.length))];
  return c;
}

/** 구버전 세이브 호환: RPG 필드가 누락된 루미에 UID 기반 고정값으로 안전하게 보완 */
export function ensureCreatureRpg(c: CreatureInst): CreatureInst {
  if (c.ivs && c.evs && c.nature && c.ability) return c;
  const r = seededRand(stableHash(`${c.uid}:${c.species}`));
  if (!c.ivs) {
    const sp = SPECIES[c.species];
    c.ivs = {
      hp: Math.floor(r() * (MAX_IV + 1)),
      atk: Math.floor(r() * (MAX_IV + 1)),
      def: Math.floor(r() * (MAX_IV + 1)),
      spAtk: Math.floor(r() * (MAX_IV + 1)),
      spDef: Math.floor(r() * (MAX_IV + 1)),
      spd: Math.floor(r() * (MAX_IV + 1)),
    };
    if (sp?.legend || c.shiny) {
      c.ivs.hp = MAX_IV; c.ivs.atk = MAX_IV; c.ivs.spd = MAX_IV;
    }
  }
  if (!c.evs) c.evs = emptyStats();
  if (!c.nature || !NATURES[c.nature]) c.nature = NATURE_IDS[Math.floor(r() * NATURE_IDS.length)];
  if (!c.ability || !ABILITIES[c.ability]) {
    const abs = speciesAbilities(c.species);
    c.ability = abs[Math.floor(r() * Math.min(2, abs.length))];
  }
  return c;
}

/** 기존 세이브/멀티플레이 루미 능력치·노력치·개체치·레벨·회복 기술 정상화 */
export function normalizeCreature(c: CreatureInst): boolean {
  let changed = false;
  ensureCreatureRpg(c);
  const clampedLv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(c.level) || 1)));
  if (c.level !== clampedLv) { c.level = clampedLv; changed = true; }
  // IV(0..31) 정상화
  for (const k of STAT_KEYS) {
    const v = Math.max(0, Math.min(MAX_IV, Math.floor(Number(c.ivs![k]) || 0)));
    if (c.ivs![k] !== v) { c.ivs![k] = v; changed = true; }
  }
  // EV(개별 0..252, 총합 510 상한) 정상화
  for (const k of STAT_KEYS) {
    const v = Math.max(0, Math.min(MAX_EV_PER_STAT, Math.floor(Number(c.evs![k]) || 0)));
    if (c.evs![k] !== v) { c.evs![k] = v; changed = true; }
  }
  const evSum = evTotalOf(c.evs);
  if (evSum > MAX_EV_TOTAL) {
    const ratio = MAX_EV_TOTAL / evSum;
    let acc = 0;
    for (const k of STAT_KEYS) {
      const scaled = Math.min(MAX_EV_PER_STAT, Math.floor(c.evs![k] * ratio));
      c.evs![k] = scaled;
      acc += scaled;
    }
    if (acc > MAX_EV_TOTAL) {
      for (const k of STAT_KEYS) {
        if (acc <= MAX_EV_TOTAL) break;
        const cut = Math.min(c.evs![k], acc - MAX_EV_TOTAL);
        c.evs![k] -= cut;
        acc -= cut;
      }
    }
    changed = true;
  }
  // 종족치 정상화 후 최대 HP를 초과한 현재 HP 보정
  const maxHp = calcStats(c).maxHp;
  const clampedHp = Math.max(0, Math.min(maxHp, Math.floor(Number(c.hp) || 0)));
  if (c.hp !== clampedHp) { c.hp = clampedHp; changed = true; }
  // 회복 스킬이 제거된 종의 기존 보유 루미 기술 교체
  const sp = SPECIES[c.species];
  if (sp && Array.isArray(c.moves)) {
    const speciesLearnsHeal = sp.learnset.some(([, mv]) => MOVES[mv]?.category === 'heal');
    const learnPool = sp.learnset.filter(([lv, mv]) => lv <= c.level && MOVES[mv] && MOVES[mv].category !== 'heal').map(([, mv]) => mv);
    const fallbackPool = sp.learnset.filter(([, mv]) => MOVES[mv] && MOVES[mv].category !== 'heal').map(([, mv]) => mv);
    const nextMoves = c.moves.map((mv) => {
      if (!MOVES[mv] || (!speciesLearnsHeal && MOVES[mv].category === 'heal')) {
        changed = true;
        const pick = [...learnPool].reverse().find((cand) => !c.moves.includes(cand))
          ?? fallbackPool.find((cand) => !c.moves.includes(cand))
          ?? 'tackle';
        return pick;
      }
      return mv;
    });
    // 중복 제거
    const dedup = nextMoves.filter((m, i) => nextMoves.indexOf(m) === i);
    if (dedup.length === 0) dedup.push('tackle');
    if (changed) {
      c.moves = dedup.slice(0, 4);
      c.pp = c.moves.map((m) => MOVES[m]?.pp ?? 15);
    }
  }
  return changed;
}

/** 포켓몬 표준 6대 실수치 공식 (종족치 + 개체치 + 노력치/4 + 성격 + 이로치 보너스) */
export function calcStats(c: CreatureInst): { maxHp: number; atk: number; def: number; spAtk: number; spDef: number; spd: number } {
  ensureCreatureRpg(c);
  const b = baseStatsOf(c.species, !!c.shiny);
  const iv = c.ivs!;
  const ev = c.evs!;
  const L = Math.max(1, c.level);
  const maxHp = Math.floor(((2 * b.hp + iv.hp + Math.floor(ev.hp / 4)) * L) / 100) + L + 10;
  const calcOther = (k: Exclude<StatKey, 'hp'>) => {
    const raw = Math.floor(((2 * b[k] + iv[k] + Math.floor(ev[k] / 4)) * L) / 100) + 5;
    return Math.max(1, Math.floor(raw * natureMultiplier(c.nature, k)));
  };
  return {
    maxHp,
    atk: calcOther('atk'),
    def: calcOther('def'),
    spAtk: calcOther('spAtk'),
    spDef: calcOther('spDef'),
    spd: calcOther('spd'),
  };
}

/** 기술 물리/특수/변화 자동 판정 */
const PHYSICAL_MOVE_IDS = new Set([
  'tackle', 'scratch', 'quick_attack', 'rollout', 'vine_whip', 'bite', 'peck', 'slam',
  'rock_throw', 'quake', 'earthquake', 'dig', 'wing_attack', 'slash', 'crunch', 'body_slam',
  'headbutt', 'iron_tail', 'leaf_blade', 'aqua_jet', 'flame_charge', 'aerial_ace', 'struggle',
  'coral_crush', 'petal_slash', 'amethyst_hammer', 'titan_fist', 'eclipse_fang', 'sky_dive',
  'astral_blade', 'thunder_spear', 'glacier_crash',
]);
export function moveDamageClass(m: MoveDef): DamageClass {
  if (m.damageClass) return m.damageClass;
  if (m.category !== 'atk' || m.power <= 0) return 'status';
  if (PHYSICAL_MOVE_IDS.has(m.id)) return 'physical';
  if (m.type === '노말' || m.type === '땅' || m.type === '격투' || m.type === '강철') return 'physical';
  return 'special';
}

/** 쓰러뜨린 루미가 주는 노력치 종류와 양 (가장 높은 종족치 기준 +1~3) */
export function evYieldOf(speciesId: string): { stat: StatKey; amount: number } {
  const b = baseStatsOf(speciesId, false);
  let best: StatKey = 'hp';
  let bestVal = -1;
  for (const k of STAT_KEYS) {
    if (b[k] > bestVal) { bestVal = b[k]; best = k; }
  }
  const bst = baseStatTotal(speciesId, false);
  const amount = bst >= 540 ? 3 : bst >= 400 ? 2 : 1;
  return { stat: best, amount };
}

/** 노력치(능력포인트) 안전 가산 (개별 252, 총합 510 상한 준수) */
export function addEv(c: CreatureInst, stat: StatKey, delta: number): number {
  ensureCreatureRpg(c);
  const ev = c.evs!;
  if (delta > 0) {
    const remTotal = Math.max(0, MAX_EV_TOTAL - evTotalOf(ev));
    const remStat = Math.max(0, MAX_EV_PER_STAT - ev[stat]);
    const gain = Math.min(delta, remTotal, remStat);
    if (gain <= 0) return 0;
    const beforeHp = calcStats(c).maxHp;
    ev[stat] += gain;
    if (stat === 'hp') {
      const afterHp = calcStats(c).maxHp;
      if (afterHp > beforeHp) c.hp = Math.min(afterHp, c.hp + (afterHp - beforeHp));
    }
    return gain;
  }
  if (delta < 0) {
    const drop = Math.min(ev[stat], Math.abs(delta));
    if (drop <= 0) return 0;
    ev[stat] -= drop;
    if (stat === 'hp') c.hp = Math.min(calcStats(c).maxHp, c.hp);
    return -drop;
  }
  return 0;
}

/** 파워 시리즈 지닌 도구가 주는 추가 노력치 매핑 */
export const POWER_ITEM_EV: Record<string, { stat: StatKey; bonus: number }> = {
  held_power_weight: { stat: 'hp', bonus: 4 },
  held_power_bracer: { stat: 'atk', bonus: 4 },
  held_power_lens:   { stat: 'spAtk', bonus: 4 },
  held_power_anklet: { stat: 'spd', bonus: 4 },
};

/** 해당 루미가 현재 레벨 이하로 떠올릴 수 있는 모든 기술 목록 */
export function learnableMovesOf(c: CreatureInst): string[] {
  const sp = SPECIES[c.species];
  if (!sp) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const [lv, mid] of sp.learnset) {
    if (lv <= c.level && MOVES[mid] && !seen.has(mid)) {
      seen.add(mid);
      out.push(mid);
    }
  }
  return out;
}
