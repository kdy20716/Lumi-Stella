// 솔라리스 군도 8개 마을 고유 사이드 스토리 (작물·광석·어종 납품 → 성좌 특수 도구·보상 획득)
import sideJson from '../data/solaris_side_stories.json';
import type { MapId } from '../types';

export interface SolarisSideQuest {
  id: string;
  town: MapId;
  townName: string;
  npcId: string;
  npcName: string;
  title: string;
  summary: string;
  req: Record<string, number>;
  intro: string[];
  complete: string[];
  after: string;
  reward: { gold: number; items: Record<string, number> };
}

export const SOLARIS_SIDE_QUESTS: SolarisSideQuest[] = (sideJson as unknown as { quests: SolarisSideQuest[] }).quests;
export const SOLARIS_SIDE_BY_ID: Record<string, SolarisSideQuest> = Object.fromEntries(SOLARIS_SIDE_QUESTS.map((q) => [q.id, q]));
export const SOLARIS_SIDE_BY_NPC: Record<string, SolarisSideQuest> = Object.fromEntries(SOLARIS_SIDE_QUESTS.map((q) => [q.npcId, q]));

export const solarisQuestFlag = (id: string) => `sol_sq_done:${id}`;
export const isSolarisQuestDone = (flags: readonly string[] | undefined, id: string) =>
  !!flags?.includes(solarisQuestFlag(id));

export function solarisSideProgress(flags: readonly string[] | undefined) {
  const done = SOLARIS_SIDE_QUESTS.filter((q) => isSolarisQuestDone(flags, q.id));
  return { done, total: SOLARIS_SIDE_QUESTS.length, allDone: done.length >= SOLARIS_SIDE_QUESTS.length };
}
