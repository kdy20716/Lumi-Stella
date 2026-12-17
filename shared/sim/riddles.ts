// 수수께끼 마을 단풍골 (shared/data/riddles.json): 서버 · 클라이언트가 같은 규칙을 씀
//   마을 사람 8명 수수께끼 → 오래된 우물(숨은 입구) → 정문 없는 도장 · 관원은 수수께끼를 맞히면 지나감
import riddlesJson from '../data/riddles.json';
import type { MapInfo } from './MapInfo';
import { pickCell, reachable } from './legendQuest';

export interface Riddle { id: string; name: string; sprite?: string; look?: string; at: [number, number]; intro?: string[]; locked?: string[]; q: string; choices: string[]; answer: number; hint: string; solved: string[] }
export interface GymQuiz { q: string; choices: string[]; answer: number; explain: string }
export interface RiddleData {
  town: string; gym: string; secretFlag: string;
  villagers: Riddle[]; door: Riddle;
  gymQuiz: Record<string, GymQuiz>;
  trainers: Record<string, { name?: string; title?: string; intro?: string[]; defeat?: string[]; after?: string[] }>;
}
export const RIDDLES = riddlesJson as unknown as RiddleData;
type Flags = { flags?: string[] };

/** 단풍골 도장 해금에 필요한 주민 인정 수 (퀴즈 또는 배틀 중 아무거나 3명 해결 시 개방) */
export const RIDDLE_NEED = 3;

export const riddleFlag = (id: string) => `riddle:${id}`;
export const riddleSolved = (p: Flags, id: string) => !!p.flags?.includes(riddleFlag(id));
export const villagerSolvedCount = (p: Flags) => RIDDLES.villagers.filter((v) => riddleSolved(p, v.id)).length;
/** 숨은 입구 · 도장 문이 열렸는지 (주민 3명 인정, 기존 secretFlag, 또는 단풍 배지 보유 시) */
export const secretOpen = (p: Flags & { badges?: string[] }) =>
  !!p.flags?.includes(RIDDLES.secretFlag) || villagerSolvedCount(p) >= RIDDLE_NEED || !!p.badges?.includes('badge_leaf');

export interface RiddleSpot { r: Riddle; door: boolean; x: number; y: number }
const cache = new WeakMap<MapInfo, RiddleSpot[]>();
/** 마을 맵 위 수수께끼 인물 · 우물 자리 (걸어서 닿는 빈 칸) */
export function riddleSpots(mapId: string, m: MapInfo): RiddleSpot[] {
  if (mapId !== RIDDLES.town) return [];
  const hit = cache.get(m); if (hit) return hit;
  const reach = reachable(m), taken: [number, number][] = [];
  const out = [...RIDDLES.villagers.map((r) => ({ r, door: false })), { r: RIDDLES.door, door: true }].map(({ r, door }) => {
    const [x, y] = pickCell(m, reach, r.at, taken); taken.push([x, y]);
    return { r, door, x, y };
  });
  cache.set(m, out);
  return out;
}
