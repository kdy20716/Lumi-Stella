// 탐험 장비 · 지역 환경 위험 · 필드 소모품 규칙 (로드맵 5~7단계) — 서버(FarmSimulation)가 판정
//  - 장비(item.gear)는 가방(인벤토리)에 있으면 늘 효과
//  - 환경 위험(hazards.json): 맞는 장비가 없으면 그 바이옴에서 허기 · 기력이 더 빨리 닳음
//  - 장애물(skills.json): 배지 대신 altGear(장비) · altTool(도구 등급)로도 직접 치울 수 있음
import { HAZARDS, ITEMS, REGION_MAPS, SHOPS, martFor, type HazardDef, type SkillDef } from '../data';
import type { PlayerState } from '../types';

/** 이 탐험 장비를 가지고 있나 (item.gear 값으로 찾음) */
export function hasGear(p: PlayerState, gear: string): boolean {
  return p.inventory.some((s) => s.itemId && ITEMS[s.itemId]?.gear === gear && s.quantity > 0);
}

/** 가진 도구 중 이 종류의 가장 높은 등급 (없으면 -1) */
export function toolTier(p: PlayerState, tool: string): number {
  let best = -1;
  for (const s of p.inventory) {
    const it = s.itemId ? ITEMS[s.itemId] : undefined;
    if (it?.tool === tool && s.quantity > 0) best = Math.max(best, it.tier ?? 0);
  }
  return best;
}

export interface MapHazard { id: string; def: HazardDef; mul: number; protectedBy: boolean }
/** 이 맵의 환경 위험 (없으면 undefined). protectedBy: 이미 맞는 장비가 있어 효과 없음 */
export function hazardAt(p: PlayerState, map: string): MapHazard | undefined {
  const biome = REGION_MAPS[map]?.biome;
  if (!biome) return undefined;
  for (const [id, def] of Object.entries(HAZARDS)) {
    const mul = def.biomes[biome];
    if (mul) return { id, def, mul, protectedBy: hasGear(p, def.gear) };
  }
  return undefined;
}

/** 허기 · 기력 감소 배율 — 장비가 없을 때만 오름 (dive 같은 혜택형은 배율 1) */
export function vitalsMul(p: PlayerState): { food: number; energy: number } {
  const hz = hazardAt(p, p.map);
  if (!hz || hz.protectedBy || hz.def.rareFishMul) return { food: 1, energy: 1 };
  return { food: hz.def.foodMul, energy: hz.mul };
}

/** 이 비전 기술을 대신 써 줄 파티 루미 (skills.json moves 중 하나를 아는 루미, 기절해도 됨). 없으면 -1 */
export function fieldLumiIndex(p: { party: { moves: string[] }[] }, sk: SkillDef): number {
  if (!sk.moves?.length) return p.party.length ? 0 : -1;
  return p.party.findIndex((c) => c.moves.some((m) => sk.moves!.includes(m)));
}
/** 비전 기술을 루미에게 시킬 수 있나: 배지 + 그 기술을 아는 루미 */
export function canUseField(p: PlayerState, sk: SkillDef): boolean {
  return (p.badges.includes(sk.badge) && fieldLumiIndex(p, sk) >= 0) || !!p.isAdmin;
}

/** 장애물을 직접 치울 수 있나: (배지 + 기술 아는 루미) · 장비 · 도구 등급 중 하나 */
export function canClear(p: PlayerState, sk: SkillDef): { ok: boolean; via: 'badge' | 'gear' | 'tool' | null } {
  if (p.badges.includes(sk.badge) && fieldLumiIndex(p, sk) >= 0) return { ok: true, via: 'badge' };
  if (sk.altGear && hasGear(p, sk.altGear)) return { ok: true, via: 'gear' };
  if (sk.altTool && toolTier(p, sk.altTool.tool) >= sk.altTool.tier) return { ok: true, via: 'tool' };
  return { ok: false, via: null };
}

/** 동굴에서 랜턴이 있으면 조우를 이 확률로 피함 */
export function lanternCut(p: PlayerState): number {
  const def = Object.values(HAZARDS).find((h) => h.encounterCut);
  return def && hasGear(p, def.gear) ? def.encounterCut! : 0;
}

/** 우편 씨앗 주문 목록: 가 본 마을 루미 마트의 씨앗만 · 가게 값 +15% (배송비 20G 별도) */
export const MAIL_FEE = 20;
export function mailSeedCatalog(p: PlayerState): { itemId: string; price: number }[] {
  const out = new Map<string, number>();
  for (const town of p.visited) {
    if (REGION_MAPS[town]?.kind !== 'town') continue;
    for (const e of SHOPS[martFor(town)]?.items ?? []) {
      if (ITEMS[e.itemId]?.type === 'seed' && !out.has(e.itemId)) out.set(e.itemId, Math.round(e.price * 1.15));
    }
  }
  return [...out].map(([itemId, price]) => ({ itemId, price }));
}

/** 바다 · 해변에서 잠수 물안경이 있으면 귀한 물고기 가중치 배율 */
export function rareFishMul(p: PlayerState): number {
  const hz = hazardAt(p, p.map);
  return hz?.def.rareFishMul && hz.protectedBy ? hz.def.rareFishMul : 1;
}
