// 탐험 장비 · 지역 환경 위험 · 필드 소모품 규칙 (로드맵 5~7단계) — 서버(FarmSimulation)가 판정
//  - 장비(item.gear)는 가방(인벤토리)에 있으면 늘 효과
//  - 환경 위험(hazards.json): 맞는 장비가 없으면 그 바이옴에서 허기 · 기력이 더 빨리 닳음
//  - 장애물(skills.json): 배지 대신 altGear(장비) · altTool(도구 등급)로도 직접 치울 수 있음
import { HAZARDS, ITEMS, REGION_MAPS, SHOPS, SPECIES, martFor, type HazardDef, type SkillDef } from '../data';
import type { PlayerState } from '../types';

// ── 비전 기술 하늘날기 · 택시 · 집 농사 열기 ──
/** 비전머신으로 배우는 하늘날기 기술 id */
export const FLY_MOVE = 'sky_fly';
/** 날 수 있는 루미가 없을 때(기절 · 보관함) 마을로 데려다주는 택시 요금 */
export const TAXI_FARE = 3000;
/** 비전머신 상점 재구매 가격 (관장 클리어 후 해당 마을 상점 해금) */
export const HM_SHOP_PRICE = 5000;
/** 농장 묘목 나무 정의: 심고 growDays 일 자라면 매일 열매 + 나뭇가지 수확 가능 */
export interface SaplingSpec {
  id: string;
  name: string;
  treeType: string;
  fruit: string;
  fruitQty: [number, number];
  twigQty: [number, number];
  growDays: number;
}
export const SAPLING_SPECS: Record<string, SaplingSpec> = {
  sapling_apple: { id: 'sapling_apple', name: '별사과나무', treeType: 'oak_apple', fruit: 'apple_fruit', fruitQty: [2, 3], twigQty: [2, 3], growDays: 2 },
  sapling_peach: { id: 'sapling_peach', name: '꿀복숭아나무', treeType: 'oak_autumn', fruit: 'peach_fruit', fruitQty: [2, 3], twigQty: [2, 3], growDays: 2 },
  sapling_pine:  { id: 'sapling_pine',  name: '솔방울 소나무', treeType: 'pine', fruit: 'pine_nut', fruitQty: [2, 3], twigQty: [3, 4], growDays: 2 },
};
/** 체육관 배지 ↔ 마을 ↔ 비전머신(1회 소모품) 목록 */
export const GYM_HM_UNLOCKS: { badge: string; town: string; items: string[] }[] = [
  { badge: 'badge_wind',  town: 'windvale', items: ['hm_fly', 'hm_cut'] },
  { badge: 'badge_water', town: 'harbor',   items: ['hm_surf'] },
  { badge: 'badge_leaf',  town: 'maple',    items: ['hm_smash'] },
  { badge: 'badge_earth', town: 'forge',    items: ['hm_climb'] },
];
/** 해당 마을 상점에서 관장 클리어 후 해금되는 비전머신 상품 목록 (5,000G) — 백화점 1층은 해금된 모든 비전머신 통합 판매 */
export function townHmCatalog(town: string, badges: readonly string[]): { itemId: string; price: number }[] {
  const out: { itemId: string; price: number }[] = [];
  const allUnlocked = town === 'in_dept_1f' || town === 'all';
  for (const g of GYM_HM_UNLOCKS) {
    if ((allUnlocked || g.town === town) && badges.includes(g.badge)) {
      for (const itemId of g.items) if (ITEMS[itemId]) out.push({ itemId, price: HM_SHOP_PRICE });
    }
  }
  return out;
}
/** 하늘날기를 배울 수 있는 루미: 바람 타입(새 · 구름 · 나비 · 박쥐 · 바람여우), 드래곤, 또는 날개 달린 불새 */
export function canLearnFly(species: string): boolean {
  const sp = SPECIES[species];
  return !!sp && (sp.type === '바람' || sp.type === '드래곤' || /불새|박쥐|용|룡/.test(sp.kind ?? ''));
}
/** 하늘날기를 써 줄 파티 루미 (기운이 남아 있어야 함). 없으면 -1 */
export function flyerIndex(p: { party: { moves: string[]; hp: number }[] }): number {
  return p.party.findIndex((c) => c.moves.includes(FLY_MOVE) && c.hp > 0);
}
/** 파티에 하늘날기를 아는 루미가 있긴 한가 (기절해도) */
export function knowsFly(p: { party: { moves: string[] }[] }): boolean {
  return p.party.some((c) => c.moves.includes(FLY_MOVE));
}
/** 집 농사가 열렸나: 첫 배지 뒤 엄마에게 농사를 배우기 시작하면 (관리자는 언제나) */
export const farmOpen = (p: { flags?: string[]; isAdmin?: boolean }) => !!p.flags?.includes('ch1_home') || !!p.isAdmin;
/** 엄마의 농사 배우기: 깃발 · 안내 문구 */
export const FARM_TUTORIAL: [flag: string, label: string][] = [
  ['tut_till', '괭이로 땅 갈기'],
  ['tut_plant', '씨앗 심기'],
  ['tut_water', '물뿌리개로 물 주기'],
  ['tut_rock', '곡괭이로 바위 깨기'],
  ['tut_tree', '도끼로 나무 베기'],
];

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

/** 동굴에서 랜턴/태양빛 랜턴이 있으면 조우를 이 확률로 피함 */
export function lanternCut(p: PlayerState): number {
  const hasSolar = p.inventory.some((s) => s.itemId === 'solar_lantern' && s.quantity > 0);
  const def = Object.values(HAZARDS).find((h) => h.encounterCut);
  const base = def && hasGear(p, def.gear) ? def.encounterCut! : 0;
  return hasSolar ? Math.max(0.65, base) : base;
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
