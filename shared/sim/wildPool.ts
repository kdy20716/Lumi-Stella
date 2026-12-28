// 이야기 진행 · 루미 레벨에 따라 넓어지는 야생 루미 풀
//   - 각 루미의 "첫 등장 단계(debut)" = 원래 출현표(풀숲 · 낚시)에 처음 나오는 지역 단계. 출현표에 없는 진화형은 앞 단계 + 2
//   - 플레이어가 연 단계 = max(배지 수 + 1, 가장 센 루미 레벨 ÷ 7 + 1) — 배지를 딸 때마다 · 루미가 클 때마다 새 루미가 풀숲에 섞여 나옴
//   - 맵 원래 표는 그대로 두고, 일정 확률로 이 풀에서 뽑음 (맵의 속성과 같은 루미 · 아직 못 잡은 루미 · 막 열린 루미일수록 잘 나옴)
import { ENCOUNTERS, REGION_MAPS, SPECIES } from '../data';
import type { LumiType } from '../types';

type Range = [string, number, number, number];

/** 진화 전 종 → 진화 레벨 (b · c 형태가 야생에 나오려면 그 레벨 이상이어야 함) */
const PREV: Record<string, { from: string; level: number }> = {};
for (const sp of Object.values(SPECIES)) if (sp.evolves) PREV[sp.evolves.to] = { from: sp.id, level: sp.evolves.level };

const EXCLUDE = new Set([...ENCOUNTERS.starters]);
const usable = (id: string) => { const s = SPECIES[id]; return !!s && !s.legend && !s.boss && !EXCLUDE.has(id); };

/** 종별 첫 등장 단계 */
export const DEBUT: Record<string, number> = (() => {
  const d: Record<string, number> = {};
  const see = (sp: string, map: string) => { const t = REGION_MAPS[map]?.tier; if (t == null) return; d[sp] = Math.min(d[sp] ?? 99, t); };
  for (const [map, t] of Object.entries(ENCOUNTERS.grass)) for (const r of [...t.day, ...t.night]) see(r[0], map);
  for (const [map, t] of Object.entries(ENCOUNTERS.fish)) for (const r of t.lumi ?? []) see(r[0], map);
  // 출현표에 없는 종: 진화 전 단계 + 2 (사슬을 따라 반복)
  for (let pass = 0; pass < 3; pass++) for (const [to, { from }] of Object.entries(PREV)) if (d[to] == null && d[from] != null) d[to] = Math.min(18, d[from] + 2);
  return d;
})();

/** 이 플레이어가 연 단계 (1~18: 본토 1~9, 솔라리스 신대륙 10~18) */
export function unlockedTier(p: { badges: string[]; party: { level: number }[] }): number {
  const top = Math.max(1, ...p.party.map((c) => c.level));
  return Math.max(1, Math.min(18, Math.max(p.badges.length + 1, Math.floor(top / 7) + 1)));
}

/** 진행도 풀에서 뽑을 확률 — 연 단계가 맵 단계보다 높을수록 조금 더 자주 */
export function poolChance(tier: number, mapTier: number) { return Math.min(0.35, 0.18 + Math.max(0, tier - mapTier) * 0.03); }

/** 맵 출현표 + 진행도로 고른 후보 (맵 속성 위주). [종, Lv 하한, Lv 상한, 가중치] */
export function progressionPool(
  p: { badges: string[]; party: { level: number }[]; caught?: string[] },
  table: Range[],
): Range[] {
  if (!table.length) return [];
  const tier = unlockedTier(p);
  const lo = Math.min(...table.map((r) => r[1])), hi = Math.max(...table.map((r) => r[2]));
  const mapTypes = new Set<LumiType>(table.map((r) => SPECIES[r[0]]?.type).filter(Boolean) as LumiType[]);
  const inTable = new Set(table.map((r) => r[0]));
  const out: Range[] = [];
  for (const [id, debut] of Object.entries(DEBUT)) {
    if (!usable(id) || inTable.has(id) || debut > tier) continue;
    const sp = SPECIES[id];
    // 드래곤 타입은 초반(1~3단계)에 출현하지 않도록 중반(4단계+)부터 해금
    if (sp.type === '드래곤' && tier < 4) continue;
    let l0 = lo, l1 = hi;
    const prev = PREV[id];
    if (prev) { if (hi < prev.level) continue; l0 = Math.max(lo, prev.level); l1 = Math.max(l0, hi); }
    let w = mapTypes.has(sp.type) ? 6 : 1.5;
    if (debut >= tier - 1) w *= 2;               // 막 열린 루미
    if (!p.caught?.includes(id)) w *= 1.5;       // 아직 도감에 없는 루미
    if (prev) w *= 0.5;                          // 진화형은 드물게
    out.push([id, l0, l1, w]);
  }
  return out;
}
