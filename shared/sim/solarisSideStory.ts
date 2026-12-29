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

/** 공명회(공존파) vs 지배연맹 지지율 계산 (솔라리스 입항 15% → 메인·사이드 진행 시 100%) */
export function solarisApprovalRating(flags: readonly string[] | undefined) {
  const f = new Set(flags ?? []);
  if (f.has('sol_ch15_finale')) {
    return { resonancePct: 100, dominionPct: 0, stage: '공명회 압도적 승리 · 공존의 새벽' };
  }
  const mainMilestones: [string, number][] = [
    ['sol_ch9_arrive', 3],
    ['sol_ch9_vesper', 4],
    ['sol_ch9_bloom', 6],
    ['sol_ch10_maze', 5],
    ['sol_ch10_bloom', 6],
    ['sol_ch11_sirius', 6],
    ['sol_ch11_abyss', 4],
    ['sol_ch12_draco', 6],
    ['sol_ch12_sunset', 6],
    ['sol_ch13_frost', 6],
    ['sol_ch13_tower', 6],
    ['sol_ch14_noctis', 12],
    ['sol_ch14_seed', 5],
    ['sol_ch14_master', 5],
  ];
  let pct = 15;
  for (const [id, add] of mainMilestones) if (f.has(id)) pct += add;
  const sideDone = SOLARIS_SIDE_QUESTS.filter((q) => f.has(solarisQuestFlag(q.id))).length;
  pct += sideDone * 3;
  const resonancePct = Math.min(99, Math.max(15, pct));
  const dominionPct = 100 - resonancePct;
  const stage = resonancePct >= 80
    ? '지배연맹 뒷배 붕괴 · 승리 목전!'
    : resonancePct >= 50
      ? '공명회 과반 돌파 · 민심 역전!'
      : resonancePct >= 30
        ? '마을 주민 신뢰 회복 중'
        : '지배연맹 우세 · 주민 돕기 필요';
  return { resonancePct, dominionPct, stage };
}
