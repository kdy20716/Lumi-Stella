// 전설 루미 사이드 스토리 (shared/data/legend_quests.json) — 서버 · 클라이언트 공용 규칙
//   진행도: p.flags 의 `lq_<퀘스트>_<단계>` (앞에서부터 연속으로 깬 단계 수)
//   자리: 맵 너비·높이 비율(at)에 가장 가까운, 시작점에서 걸어서 닿는 빈 칸 (맵을 다시 만들어도 자동으로 따라감)
import questsJson from '../data/legend_quests.json';
import type { LumiType } from '../types';
import type { MapInfo } from './MapInfo';

/** wild = 길을 막은 야생 루미와 싸우기 · skill = 비전 기술(배지 · 아이템 조건)로 장애물 치우기 */
export type LQKind = 'talk' | 'visit' | 'offer' | 'party' | 'riddle' | 'order' | 'guardian' | 'legend' | 'wild' | 'skill';
export type LQTime = 'night' | 'day' | 'morning';
export interface LQTrainer { name: string; title: string; sprite: string; reward: number; team: [string, number][]; intro: string[]; defeat: string[] }
export interface LQStep {
  kind: LQKind; map: string; name: string; hint: string;
  at?: [number, number]; spots?: [number, number][]; names?: string[]; order?: number[];
  look?: string; sprite?: string; lines?: string[]; wait?: string; fail?: string;
  items?: Record<string, number>; type?: LumiType; minLv?: number;
  q?: string; choices?: string[]; answer?: number; time?: LQTime; trainer?: LQTrainer;
  /** wild: [종, 레벨] · give: 단계를 깨면 받는 물건 · skill/badge/needItem: 비전 기술 조건 */
  foe?: [string, number]; give?: Record<string, number>; skill?: string; badge?: string; needItem?: string;
}
export interface LegendQuest {
  id: string; species: string; level: number; bg: string; color: string; icon: string; title: string;
  /** 이 전설과 이어진 마을 스토리 (town_stories.json) */
  town?: string;
  need: { badges: number; level: number }; steps: LQStep[];
}

export const LEGEND_QUESTS: Record<string, LegendQuest> = Object.fromEntries(
  Object.entries((questsJson as unknown as { quests: Record<string, Omit<LegendQuest, 'id'>> }).quests).map(([id, q]) => [id, { id, ...q }]),
);
/** 전설 종 → 퀘스트 id */
export const LEGEND_QUEST_OF: Record<string, string> = Object.fromEntries(Object.values(LEGEND_QUESTS).map((q) => [q.species, q.id]));

type FlagHolder = { flags: string[] };
type PartyHolder = FlagHolder & { badges: string[]; party: { species: string; level: number }[] };

export const lqFlag = (id: string, step: number) => `lq_${id}_${step}`;
/** 앞에서부터 연속으로 끝낸 단계 수 (= 지금 할 단계 번호) */
export function lqProgress(p: FlagHolder, id: string): number {
  const q = LEGEND_QUESTS[id]; if (!q) return 0;
  let n = 0; while (n < q.steps.length && p.flags.includes(lqFlag(id, n))) n++;
  return n;
}
export const lqDone = (p: FlagHolder, id: string) => lqProgress(p, id) >= (LEGEND_QUESTS[id]?.steps.length ?? 0);
/** 시작 조건: 배지 개수 + 파티 최고 레벨 (이미 시작했으면 계속 가능) */
export function lqUnlocked(p: PartyHolder, id: string): boolean {
  const q = LEGEND_QUESTS[id]; if (!q) return false;
  if (lqProgress(p, id) > 0) return true;
  const top = p.party.reduce((m, c) => Math.max(m, c.level), 0);
  return p.badges.length >= q.need.badges && top >= q.need.level;
}
export const lqNeedText = (q: LegendQuest) => `배지 ${q.need.badges}개 이상 · 파티 최고 Lv.${q.need.level} 이상`;
/** 시간 조건 (분 단위 게임 시각) */
export function lqTimeOk(time: LQTime | undefined, minutes: number): boolean {
  const m = ((minutes % 1440) + 1440) % 1440;
  if (time === 'night') return m >= 19 * 60 || m < 6 * 60 + 30;
  if (time === 'day') return m >= 6 * 60 + 30 && m < 19 * 60;
  if (time === 'morning') return m >= 6 * 60 && m < 10 * 60;
  return true;
}
export const LQ_TIME_LABEL: Record<LQTime, string> = { night: '밤 19:00~06:30', day: '낮 06:30~19:00', morning: '아침 06:00~10:00' };
/** 파티 조건: type 루미가 minLv 이상 */
export const lqPartyOk = (p: PartyHolder, s: LQStep, typeOf: (sp: string) => string | undefined) =>
  p.party.some((c) => typeOf(c.species) === s.type && c.level >= (s.minLv ?? 1));

// ── 맵 위 자리 ───────────────────────────────────────────
export interface LQSpot { quest: string; step: number; sub: number; x: number; y: number }
const spotCache = new WeakMap<MapInfo, LQSpot[]>();

/** 이 맵에 놓이는 모든 사이드 스토리 자리 (칸 좌표). 같은 맵 · 같은 at 은 같은 자리(같은 인물) */
export function lqSpotsFor(mapId: string, m: MapInfo): LQSpot[] {
  const hit = spotCache.get(m); if (hit) return hit;
  const out: LQSpot[] = [];
  const wants: { quest: string; step: number; sub: number; at: [number, number] }[] = [];
  for (const q of Object.values(LEGEND_QUESTS)) q.steps.forEach((s, i) => {
    if (s.map !== mapId) return;
    if (s.kind === 'order') (s.spots ?? []).forEach((at, k) => wants.push({ quest: q.id, step: i, sub: k, at }));
    else if (s.at) wants.push({ quest: q.id, step: i, sub: 0, at: s.at });
  });
  if (wants.length) {
    const reach = reachable(m);
    const chosen = new Map<string, [number, number]>();
    const taken: [number, number][] = [];
    for (const w of wants) {
      const key = `${w.at[0]},${w.at[1]}`;
      let c = chosen.get(key);
      if (!c) {
        c = pickCell(m, reach, w.at, taken);
        chosen.set(key, c); taken.push(c);
      }
      out.push({ quest: w.quest, step: w.step, sub: w.sub, x: c[0], y: c[1] });
    }
  }
  spotCache.set(m, out);
  return out;
}
/** 한 단계의 자리 (order 는 sub 번째 화로 · 기둥) */
export function lqSpot(mapId: string, m: MapInfo, quest: string, step: number, sub = 0): LQSpot | undefined {
  return lqSpotsFor(mapId, m).find((s) => s.quest === quest && s.step === step && s.sub === sub);
}

/** 걸을 수 있는 땅 (물 · 다리 · 턱 · 계단 · 얼음 · 물건 칸 제외) */
function ground(m: MapInfo, x: number, y: number) {
  return m.inBounds(x, y) && !m.isBlocked(x, y) && m.terrainAt(x, y) !== '2' && !m.hasBridge(x, y);
}
/** 시작점에서 걸어서 닿는 칸 */
export function reachable(m: MapInfo): Uint8Array {
  const W = m.width, H = m.height, seen = new Uint8Array(W * H), T = m.tile;
  const sp = m.spawns.get('player') ?? m.spawnList[0] ?? { x: (W * T) / 2, y: (H * T) / 2 };
  let sx = Math.floor(sp.x / T), sy = Math.floor((sp.y - 1) / T);
  if (!ground(m, sx, sy)) {
    let best: [number, number] | null = null, bd = Infinity;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (ground(m, x, y)) { const d = (x - sx) ** 2 + (y - sy) ** 2; if (d < bd) { bd = d; best = [x, y]; } }
    if (!best) return seen;
    [sx, sy] = best;
  }
  // 비전 기술 장애물(덩굴 · 금 간 바위 · 바위벽)은 치우고 지나갈 수 있으니 길로 침
  const skillCells = new Set<number>();
  for (const o of m.objects) {
    if (!o.properties?.some((p) => p.name === 'skill')) continue;
    const cx = Number(o.properties.find((p) => p.name === 'cellX')?.value), cy = Number(o.properties.find((p) => p.name === 'cellY')?.value);
    if (Number.isFinite(cx) && Number.isFinite(cy)) skillCells.add(cy * W + cx);
  }
  const qx = [sx], qy = [sy]; seen[sy * W + sx] = 1;
  for (let h = 0; h < qx.length; h++) {
    const x = qx[h], y = qy[h];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx, ny = y + dy;
      if (!m.inBounds(nx, ny) || seen[ny * W + nx]) continue;
      // 다리 · 물 위 다리도 길로 이어 줌 (멀리 있는 섬 · 건너편으로 갈 수 있게), 자리는 땅에만
      const walk = skillCells.has(ny * W + nx) || (!m.isBlocked(nx, ny) && (m.terrainAt(nx, ny) !== '2' || m.hasBridge(nx, ny)));
      if (!walk || !m.canCrossEdge(x, y, nx, ny)) continue;
      seen[ny * W + nx] = 1; qx.push(nx); qy.push(ny);
    }
  }
  return seen;
}
export function pickCell(m: MapInfo, reach: Uint8Array, at: [number, number], taken: [number, number][]): [number, number] {
  const W = m.width, H = m.height, tx = at[0] * W, ty = at[1] * H;
  const objCells = new Set<number>();
  for (const o of m.objects) {
    const cx = Number(o.properties?.find((p) => p.name === 'cellX')?.value), cy = Number(o.properties?.find((p) => p.name === 'cellY')?.value);
    if (Number.isFinite(cx) && Number.isFinite(cy)) objCells.add(cy * W + cx);
  }
  const inWarp = (x: number, y: number) => m.warps.some((w) => x * m.tile + 8 >= w.x - 24 && x * m.tile + 8 < w.x + w.w + 24 && y * m.tile + 8 >= w.y - 24 && y * m.tile + 8 < w.y + w.h + 24);
  const good = (x: number, y: number, strict: boolean) => {
    if (!reach[y * W + x] || !ground(m, x, y) || objCells.has(y * W + x) || inWarp(x, y)) return false;
    if (m.isLedge(x, y) || m.isStairs(x, y) || m.isIce(x, y)) return false;
    if (taken.some(([a, b]) => Math.abs(a - x) + Math.abs(b - y) < 3)) return false;
    if (!strict) return true;
    // 둘레 8칸도 걸을 수 있어야 (좁은 통로를 막지 않게, 앞에 설 자리 확보)
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && (!ground(m, x + dx, y + dy) || objCells.has((y + dy) * W + x + dx))) return false;
    return true;
  };
  for (const strict of [true, false]) {
    let best: [number, number] | null = null, bd = Infinity;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      if (!good(x, y, strict)) continue;
      const d = (x + 0.5 - tx) ** 2 + (y + 0.5 - ty) ** 2;
      if (d < bd) { bd = d; best = [x, y]; }
    }
    if (best) return best;
  }
  return [Math.floor(tx), Math.floor(ty)];
}
