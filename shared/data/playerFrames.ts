/**
 * 유저 초상화/대화창 구매용 테두리(프레임) 디자인 카탈로그.
 * - 상점 구매·장착 로직은 별도 상점 시스템에서 이 목록의 `id` 와 `cssClass` 를 연결해 사용합니다.
 * - 모든 프레임은 흰 바탕(#FFFFFF) + 개성 있는 테두리 장식으로 구성됩니다 (client/src/style.css `.pf-frame.pf-*`).
 */
export type PlayerFrameRarity = 'common' | 'rare' | 'epic' | 'legendary';

export type PlayerFrameId =
  | 'wood'
  | 'forest'
  | 'ocean'
  | 'sakura'
  | 'frost'
  | 'volcano'
  | 'neon'
  | 'royal'
  | 'starlight'
  | 'eclipse'
  | 'aurora'
  | 'champion';

export interface PlayerFrameDef {
  id: PlayerFrameId;
  name: string;
  rarity: PlayerFrameRarity;
  rarityLabel: string;
  badge: string;
  desc: string;
  cssClass: string;
  /** 상점 연동 참고용 권장 가격 */
  suggestedPrice: number;
  colors: { primary: string; secondary: string; glow: string };
}

export const PLAYER_FRAMES: PlayerFrameDef[] = [
  {
    id: 'wood',
    name: '수제 원목 프레임',
    rarity: 'common',
    rarityLabel: '일반',
    badge: '🪵',
    desc: '따뜻한 단풍나무 원목에 황동 못을 박은 별빛 농장 감성 테두리.',
    cssClass: 'pf-frame pf-wood',
    suggestedPrice: 1200,
    colors: { primary: '#9c6234', secondary: '#e4b878', glow: 'rgba(156, 98, 52, 0.35)' },
  },
  {
    id: 'forest',
    name: '요정 숲 덩굴 프레임',
    rarity: 'common',
    rarityLabel: '일반',
    badge: '🌿',
    desc: '싱그러운 에메랄드 잎사귀와 황금 줄기가 감싼 숲의 테두리.',
    cssClass: 'pf-frame pf-forest',
    suggestedPrice: 1500,
    colors: { primary: '#2f8a52', secondary: '#a4e68a', glow: 'rgba(47, 138, 82, 0.38)' },
  },
  {
    id: 'ocean',
    name: '심해 물결 프레임',
    rarity: 'common',
    rarityLabel: '일반',
    badge: '🌊',
    desc: '물결항의 청량한 파도와 진주빛 광택이 흐르는 바다 테두리.',
    cssClass: 'pf-frame pf-ocean',
    suggestedPrice: 1500,
    colors: { primary: '#1e7ab8', secondary: '#80e4f8', glow: 'rgba(30, 122, 184, 0.4)' },
  },
  {
    id: 'sakura',
    name: '벚꽃 화관 프레임',
    rarity: 'rare',
    rarityLabel: '희귀',
    badge: '🌸',
    desc: '봄바람에 흩날리는 연분홍 꽃잎과 리본이 어우러진 화사한 테두리.',
    cssClass: 'pf-frame pf-sakura',
    suggestedPrice: 2200,
    colors: { primary: '#eb74a4', secondary: '#ffd4e6', glow: 'rgba(235, 116, 164, 0.45)' },
  },
  {
    id: 'frost',
    name: '서리 결정 프레임',
    rarity: 'rare',
    rarityLabel: '희귀',
    badge: '❄️',
    desc: '서리 마을의 투명한 빙정과 차가운 다이아몬드 광채를 담은 테두리.',
    cssClass: 'pf-frame pf-frost',
    suggestedPrice: 2200,
    colors: { primary: '#4aa8e0', secondary: '#d6f4ff', glow: 'rgba(92, 196, 255, 0.48)' },
  },
  {
    id: 'volcano',
    name: '화산 불꽃 프레임',
    rarity: 'rare',
    rarityLabel: '희귀',
    badge: '🔥',
    desc: '흑요석 테두리 위로 붉은 용암 불꽃이 타오르는 강렬한 테두리.',
    cssClass: 'pf-frame pf-volcano',
    suggestedPrice: 2500,
    colors: { primary: '#e84420', secondary: '#ffb444', glow: 'rgba(248, 84, 46, 0.5)' },
  },
  {
    id: 'neon',
    name: '네온 사이버 프레임',
    rarity: 'epic',
    rarityLabel: '영웅',
    badge: '⚡',
    desc: '빛누리 시티의 시안·마젠타 네온 광선이 교차하는 미래형 테두리.',
    cssClass: 'pf-frame pf-neon',
    suggestedPrice: 3200,
    colors: { primary: '#00d4ff', secondary: '#ff42b8', glow: 'rgba(0, 212, 255, 0.5)' },
  },
  {
    id: 'royal',
    name: '왕관 벨벳 프레임',
    rarity: 'epic',
    rarityLabel: '영웅',
    badge: '👑',
    desc: '왕관 시티 귀족 문장과 짙은 보라·순금 장식이 돋보이는 격식 테두리.',
    cssClass: 'pf-frame pf-royal',
    suggestedPrice: 3500,
    colors: { primary: '#6c34a8', secondary: '#f8d25a', glow: 'rgba(138, 72, 212, 0.48)' },
  },
  {
    id: 'starlight',
    name: '별빛 황금 프레임',
    rarity: 'epic',
    rarityLabel: '영웅',
    badge: '✨',
    desc: '별빛의 씨앗 전설을 기리는 2중 순금 조각과 은은한 별광 테두리.',
    cssClass: 'pf-frame pf-starlight',
    suggestedPrice: 3500,
    colors: { primary: '#d89a22', secondary: '#fff09a', glow: 'rgba(240, 194, 64, 0.52)' },
  },
  {
    id: 'eclipse',
    name: '일식 성운 프레임',
    rarity: 'legendary',
    rarityLabel: '전설',
    badge: '🌙',
    desc: '깊은 밤하늘 성운과 금빛 초승달이 감싸는 신비로운 우주 테두리.',
    cssClass: 'pf-frame pf-eclipse',
    suggestedPrice: 4500,
    colors: { primary: '#2d2468', secondary: '#f8cc58', glow: 'rgba(116, 84, 232, 0.55)' },
  },
  {
    id: 'aurora',
    name: '오로라 프리즘 프레임',
    rarity: 'legendary',
    rarityLabel: '전설',
    badge: '🌈',
    desc: '무지갯빛 오로라가 테두리를 따라 부드럽게 순환하는 프리즘 프레임.',
    cssClass: 'pf-frame pf-aurora',
    suggestedPrice: 4900,
    colors: { primary: '#3ce0c4', secondary: '#c06cff', glow: 'rgba(120, 220, 255, 0.55)' },
  },
  {
    id: 'champion',
    name: '루미 마스터 왕관 프레임',
    rarity: 'legendary',
    rarityLabel: '전설',
    badge: '🏆',
    desc: '루미나 지방 최고의 트레이너에게 어울리는 백금·황금 광휘 명예 테두리.',
    cssClass: 'pf-frame pf-champion',
    suggestedPrice: 5500,
    colors: { primary: '#f4c030', secondary: '#ffffff', glow: 'rgba(255, 216, 86, 0.62)' },
  },
];

const FRAME_MAP = new Map<string, PlayerFrameDef>(PLAYER_FRAMES.map((f) => [f.id, f]));

export function getPlayerFrame(id?: string): PlayerFrameDef | undefined {
  return id ? FRAME_MAP.get(id) : undefined;
}

export function playerFrameClass(id?: string): string {
  return getPlayerFrame(id)?.cssClass ?? '';
}
