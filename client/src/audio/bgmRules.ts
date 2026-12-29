// 배경음악 배정 규칙 (화면 · 오디오와 무관한 순수 함수) — 게임과 관리자 BGM 표가 같은 규칙을 씀
//  표 자체는 bgm.json (마을별 곡 · 지역별 야생 배틀 · 상대별 배틀 · 조우 스팅)
import BGM from './bgm.json';

export interface PlaceInfo { id: string; kind: string; biome: string; tier: number; interior?: boolean }
export type WildZone = keyof typeof BGM.wild;
export interface BattleMusic { track: string; sting?: string; rule: string }

export const BGM_TABLE = BGM;

/** 장소 → 곡 + 이유 (관리자 표에 그대로 보여 줌) */
export function pickMapTrack(p: PlaceInfo): { track: string; why: string } {
  const id = p.id;
  // 큰 도시의 구역 맵(lumina_2 = 빛누리 시티-2)은 본 도시 곡을 이어서
  const fixed = (BGM.maps as Record<string, string>)[id] ?? (/_\d$/.test(id) ? (BGM.maps as Record<string, string>)[id.replace(/_\d$/, '')] : undefined);
  if (fixed) return { track: fixed, why: /_\d$/.test(id) ? '본 도시 곡 (구역 맵)' : '마을 전용 곡' };
  if (id === 'in_center') return { track: 'center', why: '루미 센터' };
  if (id === 'in_casino') return { track: 'city', why: '카지노' };
  if (id === 'in_sol_office') return { track: 'sol_office', why: '지배연맹 대표 집무실' };
  if (id === 'in_sol_lab') return { track: 'sol_lab', why: '성간단 지하 비밀 연구실' };
  if (id === 'sol_crystal') return { track: 'sol_plaza', why: '자수정 시티 · 솔라리스 중앙 대광장' };
  if (id === 'league' || id === 'sol_citadel' || id === 'in_sol_citadel') return { track: 'league', why: '루미 리그 · 아스트랄 성채' };
  if (id.startsWith('gym') || id.startsWith('trial_sol_') || id === 'in_gym' || id === 'tower') return { track: 'gym', why: '도장 · 성좌 시련장 · 도전의 탑' };
  if (id === 'origin' || id === 'chateau' || id === 'altar' || id === 'distortion' || id === 'sol_astral_sanctum' || id === 'sol_eclipse_tower') return { track: 'legend', why: '전설 장소' };
  if (id === 'home' || id === 'home_2f' || id.startsWith('in_house')) return { track: 'inn', why: '집 안' };
  if (p.interior || p.kind === 'room') return { track: 'lab', why: '건물 안' };
  if (id.startsWith('victory')) return { track: 'challenge', why: '승리의 길' };
  if (p.kind === 'cave') return { track: 'cave', why: '동굴' };
  if (p.kind === 'town') return { track: p.biome === 'city' || p.biome === 'golden' ? 'city' : p.biome === 'snow' || p.biome === 'aurora' ? 'snow' : p.biome === 'beach' || p.biome === 'coral' ? 'harbor' : p.biome === 'amethyst' ? 'mystic' : 'town', why: `마을 (${p.biome})` };
  if (p.kind === 'area') {
    if (id.endsWith('_lake') || p.biome === 'forest' || p.biome === 'swamp' || p.biome === 'snow' || p.biome === 'amethyst' || p.biome === 'aurora') return { track: 'mystic', why: '호수 · 신비한 숲' };
    return { track: p.biome === 'beach' || p.biome === 'coral' ? 'harbor' : 'route2', why: `야외 지역 (${p.biome})` };
  }
  if (p.kind === 'route') {
    if (p.biome === 'forest' || p.biome === 'swamp' || p.biome === 'sakura') return { track: 'route_forest', why: '숲 · 벚꽃 · 습지 도로' };
    if (p.biome === 'beach' || p.biome === 'coral') return { track: 'route_beach', why: '해안 · 산호 도로' };
    if (p.biome === 'snow' || p.biome === 'aurora') return { track: 'route_snow', why: '눈길 · 극광 도로' };
    if (p.biome === 'desert' || p.biome === 'volcano' || p.biome === 'golden') return { track: 'route_desert', why: '사막 · 화산 · 황금 도로' };
    return p.tier >= 4 || p.biome === 'rocky' || p.biome === 'amethyst' ? { track: 'route2', why: '먼 도로 (4단계 이상 · 바위/자수정 지대)' } : { track: 'route', why: '초반 도로' };
  }
  return { track: 'route', why: '기본' };
}
export const trackFor = (p: PlaceInfo) => pickMapTrack(p).track;

/** 상대 칭호 → 규칙 (재대결 표시는 떼고 비교) */
export function trainerRule(title = '') {
  const t = title.replace(/\s*·\s*재대결$/, '');
  return BGM.trainers.find((r) => new RegExp(r.match).test(t));
}

/** 배틀 상대 · 장소 → 곡 + 조우 스팅 */
export function battleMusic(o: { kind: 'wild' | 'trainer'; title?: string; legend?: string; zone?: WildZone }): BattleMusic {
  if (o.legend === 'myth') return { track: BGM.myth.track, sting: BGM.myth.sting, rule: BGM.myth.label };
  if (o.legend) return { track: BGM.legend.track, sting: BGM.legend.sting, rule: BGM.legend.label };
  if (o.kind === 'wild') {
    const z = BGM.wild[o.zone ?? 'grass'] ?? BGM.wild.grass;
    return { track: z.track, sting: BGM.wildSting, rule: `야생 · ${z.label}` };
  }
  const r = trainerRule(o.title);
  if (r) return { track: r.track, sting: r.sting, rule: r.label };
  return { track: BGM.trainerDefault.track, sting: BGM.trainerDefault.sting, rule: BGM.trainerDefault.label };
}

/** 예전 호출용: 칭호만으로 곡 */
export const battleTrack = (kind: 'wild' | 'trainer', title = '') => battleMusic({ kind, title }).track;
