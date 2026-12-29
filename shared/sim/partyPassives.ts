// 파티 6마리 전체 패시브 시스템 (PC 보관함 제외 · 루미별 고유 패시브 · 레벨 비례 수치 증가)
import { SPECIES } from '../data';
import type { CreatureInst } from '../types';

import { MAX_LEVEL } from './lumiRpg';

export type PassiveKind = 'farm' | 'mine' | 'fish' | 'forage' | 'exp' | 'gold' | 'catch' | 'vital';

export interface PassiveMeta {
  kind: PassiveKind;
  icon: string;
  name: string;
  desc: (pct: number) => string;
  cap: number; // 파티 6마리 합산 상한(%)
}

export const PASSIVE_META: Record<PassiveKind, PassiveMeta> = {
  farm:   { kind: 'farm',   icon: '🌱', name: '풍요의 손길', desc: (p) => `아침 물주기 · 작물 추가 수확 +${p}%`, cap: 90 },
  mine:   { kind: 'mine',   icon: '⛏️', name: '보석 감별사', desc: (p) => `채광 추가 광석·별가루 확률 +${p}%`, cap: 90 },
  fish:   { kind: 'fish',   icon: '🎣', name: '강태공 감각', desc: (p) => `낚시 입질 단축 · 희귀 어종 +${p}%`, cap: 90 },
  forage: { kind: 'forage', icon: '🍓', name: '채집의 달인', desc: (p) => `열매·채집물 추가 획득 확률 +${p}%`, cap: 90 },
  exp:    { kind: 'exp',    icon: '✨', name: '별빛 수련',   desc: (p) => `배틀 획득 경험치 +${p}%`, cap: 80 },
  gold:   { kind: 'gold',   icon: '💰', name: '황금의 행운', desc: (p) => `상금·판매·출하 골드 +${p}%`, cap: 80 },
  catch:  { kind: 'catch',  icon: '🎯', name: '교감의 마법', desc: (p) => `야생 루미 포획률 +${p}%`, cap: 45 },
  vital:  { kind: 'vital',  icon: '⚡', name: '활력의 축복', desc: (p) => `도구·채집 기력 절약 확률 +${p}%`, cap: 55 },
};

const ALL_KINDS: PassiveKind[] = ['farm', 'mine', 'fish', 'forage', 'exp', 'gold', 'catch', 'vital'];

/** 진화 계열의 루트 종 ID를 찾아 같은 진화 라인은 일관된 고유 특기를 유지 */
function rootSpeciesId(speciesId: string): string {
  let cur = speciesId;
  const seen = new Set<string>();
  while (!seen.has(cur)) {
    seen.add(cur);
    const prev = Object.values(SPECIES).find((s) => s.evolves?.to === cur);
    if (!prev) break;
    cur = prev.id;
  }
  return cur;
}

function hashId(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * 루미 종별 고유 패시브 종류 결정:
 * - 같은 속성이라도 루미마다 서로 다른 패시브를 가지도록 (종족치 성향 + 고유 ID 해시 조합)
 * - 같은 진화 라인은 일관된 특기를 이어받아 성장 시 수치가 더 높아짐
 */
export function passiveKindOf(speciesId: string): PassiveKind {
  const root = rootSpeciesId(speciesId);
  const sp = SPECIES[root] ?? SPECIES[speciesId];
  if (!sp) return 'exp';
  // 속성별로 어울리는 4~5개 후보 풀을 두고 루미 고유 ID로 분배 → 같은 속성 루미도 각기 다른 패시브 보유
  const byType: Record<string, PassiveKind[]> = {
    풀:     ['farm', 'forage', 'vital', 'catch', 'exp'],
    물:     ['fish', 'farm', 'vital', 'catch', 'gold'],
    불:     ['mine', 'exp', 'gold', 'vital', 'forage'],
    땅:     ['mine', 'farm', 'gold', 'vital', 'forage'],
    바람:   ['forage', 'vital', 'catch', 'fish', 'exp'],
    빛:     ['exp', 'gold', 'catch', 'vital', 'farm'],
    노말:   ['forage', 'gold', 'vital', 'catch', 'farm'],
    전기:   ['vital', 'exp', 'gold', 'mine', 'catch'],
    얼음:   ['fish', 'catch', 'exp', 'mine', 'vital'],
    요정:   ['catch', 'farm', 'gold', 'exp', 'forage'],
    격투:   ['mine', 'vital', 'exp', 'gold', 'forage'],
    암흑:   ['gold', 'catch', 'exp', 'mine', 'forage'],
    드래곤: ['exp', 'gold', 'mine', 'catch', 'vital'],
    강철:   ['mine', 'gold', 'vital', 'catch', 'exp'],
    에스퍼: ['exp', 'catch', 'gold', 'vital', 'forage'],
    독:     ['forage', 'catch', 'mine', 'gold', 'exp'],
  };
  const pool = byType[sp.type] ?? ALL_KINDS;
  const h = hashId(root);
  return pool[h % pool.length];
}

/** 개별 루미 1마리의 패시브 정보 (레벨이 높을수록 수치가 크게 상승, 전설·준전설은 추가 보너스) */
export interface LumiPassiveInfo {
  kind: PassiveKind;
  icon: string;
  name: string;
  pct: number;
  text: string;
}

export function lumiPassive(speciesId: string, level = 1): LumiPassiveInfo {
  const kind = passiveKindOf(speciesId);
  const meta = PASSIVE_META[kind];
  const sp = SPECIES[speciesId];
  const lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level || 1)));
  // 기본 5% + 레벨당 증가(Lv.1=5%, Lv.50=18%, Lv.100=30%, Lv.150=42%), 전설/환상/준전설 보너스
  const legendMul = sp?.legend === 'myth' ? 1.35 : sp?.legend === 'semi' ? 1.15 : sp?.legend ? 1.25 : 1;
  const raw = (5 + (lv - 1) * 0.25) * legendMul;
  const pct = Math.max(3, Math.min(meta.cap, Math.round(raw)));
  return { kind, icon: meta.icon, name: meta.name, pct, text: `${meta.icon} ${meta.name}: ${meta.desc(pct)}` };
}

/**
 * 현재 파티(최대 6마리, PC 보관함 제외)의 모든 패시브를 합산!
 */
export function partyPassiveTotals(party: Pick<CreatureInst, 'species' | 'level'>[]): Record<PassiveKind, number> {
  const totals: Record<PassiveKind, number> = {
    farm: 0, mine: 0, fish: 0, forage: 0, exp: 0, gold: 0, catch: 0, vital: 0,
  };
  for (const c of party.slice(0, 6)) {
    if (!c?.species) continue;
    const p = lumiPassive(c.species, c.level);
    totals[p.kind] = Math.min(PASSIVE_META[p.kind].cap, totals[p.kind] + p.pct);
  }
  return totals;
}

/** 파티 요약 뱃지 목록 (0% 초과인 활성 패시브만) */
export function activePartyPassives(party: Pick<CreatureInst, 'species' | 'level'>[]): { kind: PassiveKind; icon: string; name: string; pct: number; desc: string }[] {
  const totals = partyPassiveTotals(party);
  return ALL_KINDS
    .filter((k) => totals[k] > 0)
    .map((k) => ({ kind: k, icon: PASSIVE_META[k].icon, name: PASSIVE_META[k].name, pct: totals[k], desc: PASSIVE_META[k].desc(totals[k]) }));
}
