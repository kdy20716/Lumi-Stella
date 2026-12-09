// 허기(포만감) · 피로도(기력) — 편한 모드 없음
//   - 시간이 흐르면 둘 다 줄어듦 (허기: 20분마다 −1 · 내 집 안에서는 40분마다 / 기력: 10분마다 −1 · 내 집 안에서는 그대로)
//   - 도구 · 배틀도 기력을 씀. 음식(직접 키운 작물 포함) · 외식 · 여관/호텔 숙박 · 내 침대에서 자기로 회복
//   - 어느 하나가 0이 되면 이동 · 행동이 느려지고(달리기 불가), 0인 채로 1시간이 지나면 쓰러짐
//     → 가장 가까운(가 본) 마을의 여관/호텔에서 눈을 뜨고 숙박비가 자동으로 빠져나감
import { REGION_MAPS } from '../data';
import { isHomeMap, type ItemDef, type PlayerState } from '../types';
import { vitalsMul } from './adventure';

export const MAX_FOOD = 100;
/** 쓰러지기까지 0인 채로 버틸 수 있는 게임 시간(분) */
export const COLLAPSE_AFTER_MIN = 60;

const clampFood = (v: number | undefined) => Math.max(0, Math.min(MAX_FOOD, Math.round(Number.isFinite(v) ? (v as number) : 80)));
export const energyPct = (p: { energy: number; maxEnergy: number }) => Math.max(0, Math.min(100, Math.round((p.energy / Math.max(1, p.maxEnergy)) * 100)));

export interface VitalStatus {
  food: number;
  energy: number;          // 0~100 %
  /** 허기 또는 기력이 바닥: 이동 · 행동이 느려짐 */
  slow: boolean;
  canRun: boolean;
  wellFed: boolean;
  label: string;
}
export function vitalStatus(p: { food?: number; energy: number; maxEnergy: number }): VitalStatus {
  const food = clampFood(p.food), energy = energyPct(p);
  const slow = food <= 0 || energy <= 0;
  const canRun = food >= 10 && energy >= 10;
  const wellFed = food >= 70;
  const label = slow ? (food <= 0 && energy <= 0 ? '탈진 (허기 · 피로)' : food <= 0 ? '굶주림 — 느려짐' : '녹초 — 느려짐')
    : !canRun ? (food < 10 ? '배고픔 (달리기 불가)' : '피곤함 (달리기 불가)')
    : food < 30 ? '출출함' : wellFed ? '든든함' : '보통';
  return { food, energy, slow, canRun, wellFed, label };
}

/** 느려졌을 때 이동 · 행동 속도 배율 */
export const SLOW_FACTOR = 0.55;

export interface VitalTick { changed: boolean; hungry?: boolean; tired?: boolean; empty?: 'food' | 'energy'; collapse?: 'food' | 'energy' }

/** 게임 시간 10분마다 */
export function stepVitals(p: PlayerState, minutes: number): VitalTick {
  if (p.jailed || p.sleeping) return { changed: false };
  const home = isHomeMap(p.map);
  const f0 = clampFood(p.food), e0 = energyPct(p);
  const out: VitalTick = { changed: false };
  // 열기 · 추위 지역에서 맞는 탐험 장비(방열 망토 · 아이젠)가 없으면 더 빨리 닳음 (hazards.json)
  const env = home ? { food: 1, energy: 1 } : vitalsMul(p);
  if (minutes % (home ? 40 : 20) === 0 && f0 > 0) { p.food = Math.max(0, f0 - Math.max(1, Math.round(env.food))); out.changed = true; }
  if (!home && p.energy > 0) { p.energy = Math.max(0, p.energy - Math.round(Math.max(1, Math.round(p.maxEnergy / 270)) * env.energy)); out.changed = true; }
  const f1 = clampFood(p.food), e1 = energyPct(p);
  if (f0 >= 30 && f1 < 30) out.hungry = true;
  if (e0 >= 20 && e1 < 20) out.tired = true;
  if (f0 > 0 && f1 <= 0) out.empty = 'food';
  else if (e0 > 0 && e1 <= 0) out.empty = 'energy';
  if (f1 <= 0 || e1 <= 0) {
    p.exhaustMin = (p.exhaustMin ?? 0) + 10;
    if (p.exhaustMin >= COLLAPSE_AFTER_MIN) out.collapse = f1 <= 0 ? 'food' : 'energy';
  } else p.exhaustMin = 0;
  return out;
}

/** 도구 · 배틀 등 행동으로 기력 소모 (막지는 않음 — 바닥나면 느려지고 결국 쓰러짐) */
export function spendEnergy(p: PlayerState, cost: number) {
  if (cost <= 0) return;
  p.energy = Math.max(0, p.energy - cost);
}

/** 음식 · 작물 먹기: 포만감 + 기력 */
export function eatGains(item: ItemDef): { food: number; energy: number } {
  const food = Math.max(4, Math.round(item.food ?? (item.type === 'crop' ? Math.min(25, 6 + item.sellPrice * 0.12) : (item.energy ?? 30) * 0.45)));
  const energy = Math.max(5, Math.round(item.energy ?? food * 1.4));
  return { food, energy };
}

/** 여관(마을) · 호텔(도시) — 루미 센터 안 숙박 카운터 */
export function lodgingOf(town: string): { name: string; kind: '여관' | '호텔'; fee: number; meal: number } {
  const m = REGION_MAPS[town];
  const tier = m?.tier ?? 1;
  const city = m?.biome === 'city' || town === 'forge';
  const kind = city ? '호텔' : '여관';
  const fee = Math.round((60 + tier * 40) * (city ? 1.6 : 1) / 10) * 10;
  const meal = Math.round((30 + tier * 15) * (city ? 1.4 : 1) / 5) * 5;
  return { name: `${(m?.name ?? '마을').split(' · ')[0]} ${kind}`, kind, fee, meal };
}
