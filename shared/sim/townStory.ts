// 마을 스토리 (shared/data/town_stories.json) — 전설 사이드 스토리와 이어진 마을 이야기
//   전설을 잡으면 `town_<마을>_pending` → 마을로 돌아와 환호 연출 + 관장 보상을 받으면 `town_<마을>_done`
//   모든 마을 사이드 스토리(5개 마을)를 완결해야 별의 미궁(star_maze) 및 대성전 전설 루미 도전이 열림
import townJson from '../data/town_stories.json';

export type TownOmen = 'quake' | 'ember' | 'gale' | 'petal' | 'mist' | 'tsunami' | 'redmist' | 'blackout' | 'blizzard' | 'meteor';

export interface TownStory {
  id: string; name: string; title: string; quest: string;
  /** 본편 체육관 배지 획득 시 해결되는 마을 고난이면 해당 배지 ID */
  badge?: string;
  /** 모험 수첩에 표시할 고난 이름 */
  crisis?: string;
  omen: TownOmen; omenLines: string[]; calmLine: string;
  /** [이름, 스프라이트, 대사] */
  cheers: [string, string, string][];
  leader: { name: string; title: string; sprite: string; color: string; lines: string[] };
  reward: { gold: number; outfit?: string };
}
export const TOWN_STORIES: Record<string, TownStory> = Object.fromEntries(
  Object.entries((townJson as unknown as { towns: Record<string, Omit<TownStory, 'id'>> }).towns).map(([id, t]) => [id, { id, ...t }]),
);
export const TOWN_STORY_IDS: string[] = Object.keys(TOWN_STORIES);
/** 전설 사이드 스토리와 연결된 5개 핵심 마을 (별의 미궁 해금 조건) */
export const LEGEND_TOWN_IDS: string[] = Object.values(TOWN_STORIES).filter((t) => !!t.quest).map((t) => t.id);
export const townPendingFlag = (id: string) => `town_${id}_pending`;
export const townDoneFlag = (id: string) => `town_${id}_done`;
/** 이 마을의 징조가 아직 이어지는지 (고난 해결 전) */
export const townOmenActive = (flags: readonly string[], id: string) =>
  !!TOWN_STORIES[id] && !flags.includes(townPendingFlag(id)) && !flags.includes(townDoneFlag(id));

/** 전체 마을 사이드 스토리 완결 현황 (미궁 해금은 전설 5개 마을 기준, 전체 고난 현황도 함께 반환) */
export function townStoryProgress(flags: readonly string[]) {
  const all = Object.values(TOWN_STORIES);
  const legendTowns = all.filter((t) => !!t.quest);
  const done = legendTowns.filter((t) => flags.includes(townDoneFlag(t.id)));
  const remaining = legendTowns.filter((t) => !flags.includes(townDoneFlag(t.id)));
  const crisisDone = all.filter((t) => flags.includes(townDoneFlag(t.id)));
  return { done, remaining, total: legendTowns.length, allDone: remaining.length === 0, allTotal: all.length, allDoneCount: crisisDone.length };
}

export const allTownStoriesDone = (flags: readonly string[]) =>
  LEGEND_TOWN_IDS.every((id) => flags.includes(townDoneFlag(id)));
