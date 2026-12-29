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

/** 공명회(공존파) vs 지배연맹 지지율 계산 (솔라리스 32편 대서사 + 8개 마을 사이드 진행: 15% → 100%) */
export function solarisApprovalRating(flags: readonly string[] | undefined) {
  const f = new Set(flags ?? []);
  if (f.has('sol_ch15_finale')) {
    return { resonancePct: 100, dominionPct: 0, stage: '공명회 압도적 승리 · 공존의 새벽' };
  }
  const mainMilestones: [string, number][] = [
    // 9장 · 산호항 어부 조합 회유 & 음파 교란기 폭로
    ['sol_ch9_arrive', 2],
    ['sol_ch9_persuade', 3],
    ['sol_ch9_vesper', 3],
    ['sol_ch9_bloom', 4],
    // 10장 · 하나비 과수원 이웃 분쟁 & 언론 통제 폭로
    ['sol_ch10_sakura', 1],
    ['sol_ch10_teahouse', 2],
    ['sol_ch10_route', 3],
    ['sol_ch10_maze', 3],
    ['sol_ch10_bloom', 4],
    // 11장 · 자수정 대광장 토론, 광부 파업, 집무실 장부, 아비스항 봉쇄
    ['sol_ch11_crystal', 1],
    ['sol_ch11_forge', 2],
    ['sol_ch11_office_clue', 3],
    ['sol_ch11_sirius', 4],
    ['sol_ch11_abyss_port', 2],
    ['sol_ch11_abyss', 3],
    // 12장 · 태양신전 식수 독점 시위 & 지하 연구실 폭로 → 과반 돌파
    ['sol_ch12_oasis', 1],
    ['sol_ch12_museum', 2],
    ['sol_ch12_draco', 4],
    ['sol_ch12_pyramid', 3],
    ['sol_ch12_sunset', 5],
    // 13장 · 오로라 공포 선동 저지, 베스퍼 전향, 전 군도 진실 생중계
    ['sol_ch13_aurora', 1],
    ['sol_ch13_frost', 4],
    ['sol_ch13_vesper_turn', 4],
    ['sol_ch13_sky', 4],
    ['sol_ch13_tower', 3],
    ['sol_ch13_tower_top', 2],
    // 14~15장 · 아스트랄 성채 결전, 실험체 001 해방, 여덟 마을 연합
    ['sol_ch14_gate', 2],
    ['sol_ch14_noctis', 6],
    ['sol_ch14_seed', 3],
    ['sol_ch14_master', 3],
    ['sol_ch15_eve', 2],
  ];
  let pct = 15;
  for (const [id, add] of mainMilestones) if (f.has(id)) pct += add;
  const sideDone = SOLARIS_SIDE_QUESTS.filter((q) => f.has(solarisQuestFlag(q.id))).length;
  pct += sideDone * 2;
  const resonancePct = Math.min(99, Math.max(15, pct));
  const dominionPct = 100 - resonancePct;
  const stage = resonancePct >= 85
    ? '지배연맹 뒷배 붕괴 · 개표 승리 목전!'
    : resonancePct >= 65
      ? '전 군도 진실 생중계 · 공명회 대세 확정!'
      : resonancePct >= 50
        ? '공명회 과반 돌파 · 민심 역전!'
        : resonancePct >= 30
          ? '마을 갈등 해소 · 주민 신뢰 회복 중'
          : '지배연맹 회유 우세 · 마을 분쟁 해결 필요';
  return { resonancePct, dominionPct, stage };
}

export interface SolarisTownStatus {
  id: MapId;
  name: string;
  conflict: string;
  pct: number;
  resolved: boolean;
  statusLabel: string;
  sideQuestId: string;
}

const TOWN_CONFIG: {
  id: MapId;
  name: string;
  conflict: string;
  sideQuestId: string;
  steps: [string, number, string][];
  resolveFlag: string;
  resolvedLabel: string;
  initialLabel: string;
}[] = [
  {
    id: 'sol_port',
    name: '에메랄드 산호항',
    conflict: '어부 조합 제어 목걸이 회유 & 어획 방해 분쟁',
    sideQuestId: 'sol_side_port',
    initialLabel: '어부 조합 회유 위기',
    steps: [
      ['sol_ch9_arrive', 22, '부두 갈등 목격 · 본부 설득 필요'],
      ['sol_ch9_persuade', 48, '음파 교란 공작 발각!'],
      ['sol_ch9_vesper', 72, '음파 교란기 파괴 완료'],
      ['sol_ch9_bloom', 92, '어부 조합 화해 · 공존 지지 ✅'],
    ],
    resolveFlag: 'sol_ch9_bloom',
    resolvedLabel: '어부 조합 화해 · 공존 지지 ✅',
  },
  {
    id: 'sol_sakura',
    name: '벚빛 하나비 마을',
    conflict: '가짜 전단지·언론 통제로 인한 이웃 불신 분쟁',
    sideQuestId: 'sol_side_sakura',
    initialLabel: '가짜 찌라시 이웃 분쟁',
    steps: [
      ['sol_ch10_sakura', 24, '과수원 갈등 · 찻집 비밀 면담'],
      ['sol_ch10_teahouse', 45, '농장주 협박 증언 확보'],
      ['sol_ch10_route', 66, '조작 방송 테이프 압수'],
      ['sol_ch10_maze', 82, '개화 억제 장치 파괴 완료'],
      ['sol_ch10_bloom', 92, '마을 화해 · 벚꽃 만개 ✅'],
    ],
    resolveFlag: 'sol_ch10_bloom',
    resolvedLabel: '마을 화해 · 공존 지지 ✅',
  },
  {
    id: 'sol_crystal',
    name: '자수정 시티',
    conflict: '대광장 공개 토론 · 광부 파업 & 집무실 비밀 장부',
    sideQuestId: 'sol_side_crystal',
    initialLabel: '발렌 배당금 공약 우세',
    steps: [
      ['sol_ch11_crystal', 28, '대광장 토론 격돌 · 대장간 조사'],
      ['sol_ch11_forge', 46, '광부 파업 · 강제 채굴 증언'],
      ['sol_ch11_office_clue', 68, '집무실 성간단 비밀 장부 입수!'],
      ['sol_ch11_sirius', 88, '광산 밀회 폭로 · 알파제로 격파 ✅'],
    ],
    resolveFlag: 'sol_ch11_sirius',
    resolvedLabel: '광부 노조 연대 · 공존 지지 ✅',
  },
  {
    id: 'sol_abyss',
    name: '아비스 심해항',
    conflict: '항구 통제 봉쇄 & 침몰선 PROJECT 001 기록 은폐',
    sideQuestId: 'sol_side_abyss',
    initialLabel: '지배연맹 항구 통제 봉쇄',
    steps: [
      ['sol_ch11_abyss_port', 55, '단속대 봉쇄 돌파 · 침몰선 조사'],
      ['sol_ch11_abyss', 92, 'PROJECT 001 기록 회수 완료 ✅'],
    ],
    resolveFlag: 'sol_ch11_abyss',
    resolvedLabel: '봉쇄 해제 · 진실 기록 확보 ✅',
  },
  {
    id: 'sol_oasis',
    name: '황금 사원 오아시스',
    conflict: '식수 독점 · 강제 지지 서약서 시위 & 지하 배양실',
    sideQuestId: 'sol_side_oasis',
    initialLabel: '식수 독점 · 강제 서약 시위',
    steps: [
      ['sol_ch12_oasis', 24, '우물 시위 · 박물관 수로 추적'],
      ['sol_ch12_museum', 45, '지하 연구실 발원지 특정!'],
      ['sol_ch12_draco', 70, '지하 배양실 정화 · 바이오닉스 격파'],
      ['sol_ch12_pyramid', 82, '피라미드 이송 추격전 승리'],
      ['sol_ch12_sunset', 92, '서약서 파기 · 과반 역전 ✅'],
    ],
    resolveFlag: 'sol_ch12_sunset',
    resolvedLabel: '식수 정화 · 공존 지지 ✅',
  },
  {
    id: 'sol_aurora',
    name: '오로라 빙하 마을',
    conflict: '발렌 공포 방송 선동 & 빙하 강철 병기 인공 지진',
    sideQuestId: 'sol_side_aurora',
    initialLabel: '거짓 공포 방송 & 빙하 지진',
    steps: [
      ['sol_ch13_aurora', 30, '공포 선동 저지 · 빙하 신전 출격'],
      ['sol_ch13_frost', 88, '크로노메카 정지 · 공포 방송 차단 ✅'],
    ],
    resolveFlag: 'sol_ch13_frost',
    resolvedLabel: '공포 선동 종식 · 공존 지지 ✅',
  },
  {
    id: 'sol_sky',
    name: '천공 관측소 하늘나루',
    conflict: '베스퍼 전향 · 전 군도 진실 생중계 & 천공의 탑 결전',
    sideQuestId: 'sol_side_sky',
    initialLabel: '중계탑 차단 · 하늘 봉쇄',
    steps: [
      ['sol_ch13_vesper_turn', 48, '베스퍼 전향 · 출입 키 입수'],
      ['sol_ch13_sky', 72, '전 8개 마을 진실 생중계 완료!'],
      ['sol_ch13_tower', 88, '닥터 크로노스 3실험체 돌파 ✅'],
    ],
    resolveFlag: 'sol_ch13_tower',
    resolvedLabel: '전 군도 진실 방송 · 공존 지지 ✅',
  },
  {
    id: 'sol_citadel',
    name: '아스트랄 성채',
    conflict: '여덟 마을 연합 · 성간단 제노 & 실험체 001 최종 결전',
    sideQuestId: 'sol_side_citadel',
    initialLabel: '성간단 최종 거점 · 실험체 001',
    steps: [
      ['sol_ch14_gate', 35, '8개 마을 연합 성채 집결!'],
      ['sol_ch14_noctis', 78, '제노 격파 · 실험체 001 해방!'],
      ['sol_ch14_seed', 90, '일곱 번째 별씨앗 개화'],
      ['sol_ch14_master', 95, '그랜드 마스터 기념 결전 승리 ✅'],
    ],
    resolveFlag: 'sol_ch14_noctis',
    resolvedLabel: '성간단 붕괴 · 공존의 승리 ✅',
  },
];

/** 8개 마을별 분쟁·회유·지지율 상세 현황 */
export function solarisTownApprovals(flags: readonly string[] | undefined): SolarisTownStatus[] {
  const f = new Set(flags ?? []);
  const finale = f.has('sol_ch15_finale');
  return TOWN_CONFIG.map((cfg) => {
    const sideDone = f.has(solarisQuestFlag(cfg.sideQuestId));
    if (finale) {
      return {
        id: cfg.id,
        name: cfg.name,
        conflict: cfg.conflict,
        pct: 100,
        resolved: true,
        statusLabel: '100% 공존 지지 확정 ★',
        sideQuestId: cfg.sideQuestId,
      };
    }
    let pct = 14;
    let statusLabel = cfg.initialLabel;
    for (const [flag, p, label] of cfg.steps) {
      if (f.has(flag)) {
        pct = p;
        statusLabel = label;
      }
    }
    const resolved = f.has(cfg.resolveFlag);
    if (sideDone) pct = Math.min(99, pct + 8);
    if (resolved && sideDone) statusLabel = `${cfg.resolvedLabel} (+사이드)`;
    return { id: cfg.id, name: cfg.name, conflict: cfg.conflict, pct, resolved, statusLabel, sideQuestId: cfg.sideQuestId };
  });
}

/** 현재 솔라리스 맵(야외/실내/시련/던전)이 속한 대표 마을 ID 반환 */
export function solarisTownForMap(mapId: string | undefined): MapId | null {
  if (!mapId) return null;
  if (mapId === 'sol_port' || mapId === 'in_sol_hq' || mapId === 'trial_sol_port' || mapId === 'sol_coral_cave' || mapId === 'sol_r1') return 'sol_port';
  if (mapId === 'sol_sakura' || mapId === 'in_sol_teahouse' || mapId === 'trial_sol_sakura' || mapId === 'sol_sakura_maze' || mapId === 'sol_r2') return 'sol_sakura';
  if (mapId === 'sol_crystal' || mapId === 'in_sol_forge' || mapId === 'in_sol_office' || mapId === 'trial_sol_crystal' || mapId.startsWith('sol_crystal_mine') || mapId === 'sol_r3' || mapId === 'sol_r4') return 'sol_crystal';
  if (mapId === 'sol_abyss' || mapId === 'sol_sunken_ship' || mapId === 'sol_r5') return 'sol_abyss';
  if (mapId === 'sol_oasis' || mapId === 'in_sol_museum' || mapId === 'in_sol_lab' || mapId === 'trial_sol_oasis' || mapId === 'sol_sun_pyramid' || mapId.startsWith('sol_solar_ruins') || mapId === 'sol_r6') return 'sol_oasis';
  if (mapId === 'sol_aurora' || mapId === 'trial_sol_aurora' || mapId === 'sol_aurora_shrine' || mapId === 'sol_r7') return 'sol_aurora';
  if (mapId === 'sol_sky' || mapId === 'trial_sol_sky' || mapId.startsWith('sol_sky_tower') || mapId === 'sol_r8') return 'sol_sky';
  if (mapId === 'sol_citadel' || mapId === 'in_sol_citadel' || mapId === 'sol_astral_sanctum' || mapId === 'sol_r9' || mapId === 'sol_r10') return 'sol_citadel';
  return null;
}
