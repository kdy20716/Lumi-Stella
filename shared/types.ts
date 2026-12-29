// 클라이언트/서버 공용 타입
import REGION from './data/region.json';
export type Dir = 'down' | 'left' | 'right' | 'up';
export const DIR_VEC: Record<Dir, [number, number]> = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] };

export type ItemType = 'tool' | 'seed' | 'crop' | 'material' | 'food' | 'battle' | 'placeable' | 'key' | 'held' | 'train';
/** 맵 목록·이름·지도 좌표는 맵 생성기(tools/map/generate-map.mjs)가 만든 region.json 에서 */
export interface MapMeta { name: string; kind: 'farm' | 'town' | 'route' | 'cave' | 'area' | 'room'; biome: string; x: number; y: number; tier: number; interior?: boolean; parent?: string; region?: 'lumina' | 'solaris' }
export type MapId = string;
export const MAP_IDS: MapId[] = REGION.ids;
export const MAP_META = REGION.maps as unknown as Record<MapId, MapMeta>;
export const MAP_NAMES: Record<MapId, string> = Object.fromEntries(Object.entries(MAP_META).map(([id, m]) => [id, m.name]));
const INTERIOR_SET = new Set<string>(REGION.interior);
/** 바깥 건물(오브젝트 타입) → 실내 맵 */
export const INTERIOR_OF: Record<string, MapId> = { house: 'home', store: 'in_store', cafe: 'in_cafe', hall: 'in_lab', smithy: 'in_smithy', casino: 'in_casino', house_a: 'in_house_a', house_b: 'in_house_b', house_c: 'in_house_c', center: 'in_center', shop_w: 'in_shop_w', gym: 'in_gym', windmill: 'in_windmill', boutique: 'in_boutique', dept: 'in_dept_1f', tower: 'in_tower_1f', apart: 'in_apart_1f' };
export const isInterior = (m: MapId) => INTERIOR_SET.has(m);
/** 별빛 카지노 영업 시간: 밤(18:00 ~ 02:00 / 06:00 미만) */
export const isCasinoOpen = (minutes: number) => minutes >= 18 * 60 || minutes < 6 * 60;
/** 배지가 있어야 들어갈 수 있는 곳 */
export const BADGE_GATES: Record<string, number> = { league: 8, origin: 8, distortion: 8 };
/** 주인별로 따로 존재하는 공간 (초대받은 친구만 함께 보임) */
export interface MailGift {
  id: string;
  orderId: string;
  productId: string;
  category: 'theme' | 'outfit' | 'lumi' | 'bubble' | 'item' | 'style';
  name: string;
  boughtAt: number;
  claimed: boolean;
  provider?: string;
}

/** 휴대폰 메시지(알림 · 벌금 고지서 · 관리자 제재 통지) */
export interface PlayerNotice {
  id: string;
  kind: 'fine' | 'punish' | 'system';
  title: string;
  body: string;
  at: number;
  read?: boolean;
  prevGold?: number;
  prevCash?: number;
}

export const isHomeMap = (m: MapId) => m === 'home' || m === 'home_2f';
export const PRISON_MAPS = ['in_prison', 'in_prison_b4', 'in_prison_b3', 'in_prison_b2', 'in_prison_b1', 'in_prison_1f', 'in_prison_yard'] as const;
export const isPrisonMap = (m: MapId) => (PRISON_MAPS as readonly string[]).includes(m);
export const PRISON_NEXT_FLOOR: Record<string, MapId> = {
  in_prison: 'in_prison_b4',
  in_prison_b4: 'in_prison_b3',
  in_prison_b3: 'in_prison_b2',
  in_prison_b2: 'in_prison_b1',
  in_prison_b1: 'in_prison_1f',
};
export const PRISON_FLOOR_LABEL: Record<string, string> = {
  in_prison: '지하 5층 (B5)',
  in_prison_b4: '지하 4층 (B4)',
  in_prison_b3: '지하 3층 (B3)',
  in_prison_b2: '지하 2층 (B2)',
  in_prison_b1: '지하 1층 (B1)',
  in_prison_1f: '지상 1층 (1F · 최종 외벽)',
  in_prison_yard: '노역 채광장',
};
export const isPrivateMap = (m: MapId) => m === 'farm' || isHomeMap(m);
/** 같은 방(room)에 있는 플레이어끼리만 서로 보인다: 공개 맵은 맵 이름, 개인 공간은 맵@주인, 건물 실내는 맵@바깥맵:건물id */
export const roomKey = (map: MapId, inst: string) => (inst ? `${map}@${inst}` : map);
/** 세계(world)까지 포함한 방: '' = 모두가 함께하는 공개 세계, uid = 그 사람의 '친구들만' 세계. 농장/집은 주인 기준이라 세계와 무관 */
export const roomOf = (map: MapId, inst: string, world: string) => (isPrivateMap(map) || !world ? roomKey(map, inst) : `${world}|${roomKey(map, inst)}`);
/** 캐릭터 선택 외형 (남 4 · 여 4) */
export const PLAYER_LOOKS = { male: ['m1', 'm2', 'm3', 'm4'], female: ['f1', 'f2', 'f3', 'f4'] } as const;
export const ALL_PLAYER_LOOKS: string[] = [...PLAYER_LOOKS.male, ...PLAYER_LOOKS.female];
/** 감정표현: emotes.png 프레임 번호 */
export const EMOTES = [{ id: 5, name: '웃음' }, { id: 2, name: '하트' }, { id: 1, name: '놀람' }, { id: 3, name: '궁금' }, { id: 6, name: '슬픔' }, { id: 7, name: '화남' }] as const;
export type ToolKind = 'hoe' | 'watering_can' | 'axe' | 'pickaxe' | 'rod' | 'hammer';

export interface ItemDef {
  id: string;
  name: string;
  type: ItemType;
  icon: string;          // ui/icons.png 의 아이콘 id
  sellPrice: number;
  maxStack: number;
  description: string;
  tool?: ToolKind;
  cropId?: string;       // 씨앗 → 작물
  energyCost?: number;   // 도구 사용 시 소모 에너지
  durability?: number;   // 도구 내구도 (0 이 되면 부서짐 → 작업대에서 다시 제작)
  power?: number;        // 도구 세기 (도끼: 나무 베는 횟수 줄어듦)
  tier?: number;         // 도구 등급 0 기본 · 1 구리 · 2 강철 · 3 별빛
  /** 물뿌리개: 한 번에 적시는 범위 [옆으로 칸 수, 앞뒤 칸 수] (홀수, 없으면 1칸) */
  waterArea?: [number, number];
  energy?: number;       // 음식: 회복 에너지 (구버전 호환)
  food?: number;         // 음식: 포만감 회복량 (0~100)
  partyHeal?: number;    // 음식: 섭취 시 파티 루미 체력 소량 회복 보너스
  catchBonus?: number;   // 루미볼 포획 보정
  /** 특수 볼: quick 첫 턴 · dark 밤/동굴 · type:<속성> · repeat 잡아 본 종 · level 높은 레벨 */
  ballRule?: string;
  heal?: number;         // 배틀 회복량
  boost?: { atk?: number; def?: number; spd?: number }; // 도핑약: 배틀 중 능력 단계 상승
  /** 되살림 약: 쓰러진 루미를 최대 체력의 이 비율로 깨움 (배틀 · 필드 모두) */
  revive?: number;
  /** 탐험 장비 (가방에 있으면 늘 효과) — hazards.json 의 gear 와 skills.json 의 altGear 가 이 값을 가리킴 */
  gear?: string;
  /** 비전머신: 가방에서 쓰면 이 비전 기술(moves.json id)을 루미에게 가르침 (버리기 · 팔기 · 보관 불가) */
  hm?: string;
  /** 필드에서 쓰는 소모품: 기피 · 유인 스프레이(게임 분 단위) · 탈출 로프 · 귀환 날개 */
  field?: { kind: 'repel' | 'lure' | 'rope' | 'wing' | 'shinyBall'; minutes?: number };
  place?: string;        // 설치물: 농장에 놓이는 오브젝트 종류 (망치로 부수면 아이템으로 돌아옴)
  /** 지닌 도구 효과 키 (held_leftovers, held_life_orb 등) */
  heldEffect?: string;
  /** 육성(능력치작) 아이템 효과 (노력치 +10 / 성격 민트 / 왕관 / 특성 캡슐 / 초기화 열매) */
  trainEffect?: {
    kind: 'ev' | 'ev_reset' | 'mint' | 'cap' | 'gold_cap' | 'ability';
    stat?: StatKey;
    amount?: number;
    nature?: NatureId;
  };
}

export type LifeDexCat = 'farm' | 'mine' | 'fish';
export interface LifeDexEntry {
  id: string;
  cat: LifeDexCat;
  item: string;
  name: string;
  region: string;
  regionName: string;
  kind: 'basic' | 'local' | 'rare';
  hint: string;
}
export interface LifeDexState {
  farm: Record<string, number>;
  mine: Record<string, number>;
  fish: Record<string, number>;
}
export interface LifeDexMilestone {
  pct: number;
  count: number;
  id: string;
  title: string;
  gold: number;
  items: Record<string, number>;
}

/** 작업대 · 부엌 제작법 (작물·채집물·광석 → 볼·회복약·도핑약·요리) */
export interface RecipeDef {
  id: string; out: string; qty: number; in: Record<string, number>; description: string;
  station?: 'workbench' | 'kitchen';
  starter?: boolean;     // 처음부터 아는 제작법
  teacher?: string;      // 가르쳐 주는 NPC id
  badges?: number;       // 배우는 데 필요한 배지 수
  autoUnlockByBadge?: boolean; // 배지 개수 달성 시 자동 해금 여부 (요리 · 특산물 볼)
}

export interface CropDef {
  id: string;
  name: string;
  seedItem: string;
  harvestItem: string;
  seasons: Season[];
  growthDays: number[];  // 단계별 소요 일수 (마지막 = 수확 가능 단계로 가는 기간)
  regrowDays: number;    // 0 = 1회 수확, >0 = 수확 후 해당 일수 뒤 재수확
  harvestQty: [number, number];
  spriteRow: number;     // crops.png 행
}

export type Season = 'spring' | 'summer' | 'fall' | 'winter';
export type Weather = 'sunny' | 'rain';

/** 토양 상태 (CLAUDE.md 규격) */
export enum SoilState { Unplowed = 0, Plowed = 1, Watered = 2 }

export interface CropInstance { id: string; stage: number; daysInStage: number; regrowing?: boolean }
export interface FarmTile { x: number; y: number; soil: SoilState; crop: CropInstance | null }

export interface ForageSpot { key: string; map: MapId; x: number; y: number; item: string }
export interface InventorySlot { slotIndex: number; itemId: string | null; quantity: number; /** 도구 남은 내구도 (없으면 새것) */ dur?: number }

export interface PlayerState {
  riding?: boolean;
  surfing?: boolean;
  id: string;
  name: string;
  look: string;           // 캐릭터 시트 키 ('' = 아직 캐릭터를 만들지 않음)
  map: MapId;             // 현재 있는 맵
  inst: string;           // 인스턴스: '' 공개 맵 · 주인 id(농장/집) · '바깥맵:건물id'(실내)
  world: string;          // 지금 있는 세계: '' 모두와 함께 · uid 그 사람의 친구들만 세계
  homeWorld: string;      // 접속할 때 고른 내 세계
  ret?: { map: MapId; inst: string; x: number; y: number }; // 실내에서 나갈 때 돌아갈 곳
  gold: number;
  bin: { itemId: string; quantity: number }[];  // 출하 상자 (다음 날 아침 정산)
  sleeping?: boolean;
  story: number;          // 프롤로그 진행 단계 (shared/story.ts)
  x: number; y: number;   // 월드 픽셀 (발 위치)
  dir: Dir;
  anim: string;           // 'idle' | 'walk' | 'run' | 'hoe' ...
  energy: number;
  maxEnergy: number;
  inventory: InventorySlot[];
  // ── 루미 모험 ──
  party: CreatureInst[];          // 최대 6, [0] = 따라다니는 파트너
  box: CreatureInst[];            // 파티가 가득 차면 보관
  bag: Record<string, number>;    // 배틀 아이템 (루미볼, 회복약, 도핑약)
  recipes: string[];              // 배운 제작법 (+ 'gift:<npc>' 받은 선물 표시)
  badges: string[];
  defeated: string[];             // 이긴 트레이너 id
  seen: string[]; caught: string[];
  visited: string[];              // 가 본 바깥 맵 (휴대폰 지도 안개 걷힘)
  /** 'story' = 스토리 모드 (혼자 · 본편 사건 · 초대 불가), 'multi' = 멀티 (자유 모험). 진행(루미 · 배지 …)은 같은 저장을 씀 */
  mode?: 'multi' | 'story';
  /** 이 맵에서 비전 기술로 치운 장애물 (맵을 떠나면 다시 생김) */
  cleared?: string[];
  flags: string[];                // 본편 사건 진행 (shared/data/chapters.json 의 사건 id)
  // ── 마을 텃밭 · 주민 호감도 ──
  /** 주민 호감도 (0~10점 = 하트 5개) */
  bonds?: Record<string, number>;
  /** 주민과 마지막으로 이야기한 날 (하루 한 번만 호감도가 오름) */
  bondDay?: Record<string, number>;
  /** 주민 부탁을 들어준 횟수 (사이드 스토리 단계) */
  asks?: Record<string, number>;
  /** 도우미가 거둬서 맡아 둔 수확물: 마을 → 아이템 → 개수 */
  stock?: Record<string, Record<string, number>>;
  /** 연 보물 상자 · 주운 반짝이 (`맵:오브젝트id`) — 한 번 열면 다시 생기지 않음 */
  opened?: string[];
  /** 캐쉬 상점 구매 후 우편함 배송 대기·수령 목록 (모든 마을 밭 우편함 공유) */
  mailItems?: MailGift[];
  /** 현재 적용된 UI 디자인 테마 id (기본 'rural') */
  uiTheme?: string;
  /** 보유한 UI 디자인 id 목록 */
  ownedThemes?: string[];
  /** 보유한 캐쉬 의상 id 목록 */
  ownedOutfits?: string[];
  /** 현재 루미에게 착용한 코디 id */
  lumiCoord?: string;
  /** 보유한 루미 코디 id 목록 */
  ownedLumiCoords?: string[];
  /** 현재 장착한 채팅 말풍선 스킨 id (기본 'default') */
  chatBubble?: string;
  /** 보유한 채팅 말풍선 스킨 id 목록 */
  ownedBubbles?: string[];
  /** 중복 지급 방지용 처리 완료 주문 id 목록 */
  bmOrders?: string[];
  /** 중복 충전 방지용 처리 완료 캐쉬 충전 주문 id 목록 */
  cashOrders?: string[];
  /** 서버가 확인한 관리자 여부 (표시 및 해금 보조용 — 실제 권한 검사는 항상 서버가 수행) */
  isAdmin?: boolean;
  /** 캐쉬 상점 결제용 캐쉬 잔액 */
  cash?: number;
  /** 감옥(별빛 교도소) 수감 상태 */
  jailed?: boolean;
  jailReason?: string;
  /** 탈옥 시 골드·캐쉬 0원 몰수(벌금 고지서) 여부 */
  jailFine?: boolean;
  jailPrevGold?: number;
  jailPrevCash?: number;
  /** 감옥 탈옥 미니게임 중 채광 완료 횟수 */
  prisonMined?: number;
  /** 성실 노역 납품 현황 (석판 100 · 나무판 100 달성 시 정식 석방) */
  prisonSlabs?: number;
  prisonPlanks?: number;
  /** 불법 탈옥 악행스택 (100 → 마을 사람 도움 선행 +1씩 쌓아 0 달성 시 엄마 복귀) */
  evilStack?: number;
  /** 탈옥으로 인해 엄마가 집을 나간 상태 */
  momLeft?: boolean;
  /** 석방/복귀 귀가 컷신 대기 ('honest' | 'mom_returned') */
  pendingHomecoming?: 'honest' | 'mom_returned' | '';
  /** 직전에 도운 마을 주민 ID (한 명 한 명 돌아가며 돕기 유도) */
  lastHelpedNpc?: string;
  /** 채팅 금지 남은 시간(초) — 인게임에 접속해 있는 동안에만 감소 */
  muteRemainingSec?: number;
  /** 휴대폰 메시지 / 벌금 고지서 / 제재 알림 목록 */
  notices?: PlayerNotice[];
  // ── 생활 도감 (농사·채광·낚시 90종) & 포만감 ──
  lifeDex?: LifeDexState;
  lifeDexClaims?: string[];
  /** 포만감 게이지 (0~100, 기본 80) */
  food?: number;
  /** (폐지됨) 편한 모드 — 저장 호환용. 불러올 때 항상 false */
  hungerOff?: boolean;
  /** 허기나 기력이 0인 채로 지난 게임 시간(분). 60분이 되면 쓰러짐 */
  exhaustMin?: number;
  /** 기피 스프레이 남은 게임 시간(분): 파티 선두보다 레벨이 낮은 야생 루미가 덤비지 않음 */
  repelMin?: number;
  /** 유인 향수 남은 게임 시간(분): 조우율 ↑ · 다른 지역 루미가 섞일 확률 ↑ */
  lureMin?: number;
  /** 아이템 창고 (집 · 루미 센터 PC 어디서나 넣고 빼기, 도구 제외) itemId → 개수 */
  storage?: Record<string, number>;
  /** 우편 씨앗 주문: 다음 날 아침 우편함(가방)으로 배달 */
  mailOrders?: { itemId: string; qty: number }[];
  /** 친구 목록 (멀티플레이어 친구 추가 수락 완료) */
  friends?: { uid: string; name: string; since: number }[];
  /** 받은 친구 신청 대기 목록 (메시지 앱 표시) */
  friendRequests?: { fromUid: string; fromName: string; at: number }[];
  // ── 챔피언스 확장 콘텐츠 (배틀 타워 · 알 부화장 · 일일 의뢰 · 길드 · 시즌 축제 · 하우징) ──
  /** 배틀 포인트 (배틀 타워 · 협동 레이드 · 길드 보상) */
  bp?: number;
  /** 배틀 타워 연승 기록 */
  tower?: TowerProgress;
  /** 부화 중인 루미 알 목록 (최대 3개) */
  eggs?: EggInst[];
  /** 일일 의뢰 진행 현황 (날짜 키별 자동 리셋) */
  dailyQuests?: DailyQuestState;
  /** 소속 길드 ID */
  guildId?: string;
  /** 시즌 축제 진행 & 수령 기록 */
  festivalClaims?: string[];
  /** 하우징 스타일 (집 벽지/바닥 스킨) & 보유 가구 카탈로그 */
  housing?: HousingState;
  /** 친구 집 좋아요 누른 기록 (YYYY-MM-DD:uid) */
  likedHouses?: string[];
  /** 협동 레이드 보상 수령 완료 ID 목록 */
  raidClaimed?: string[];
}
/** 호감도 규칙 */
export const BOND_MAX = 10, BOND_WATER = 4, BOND_ASK_AT = [0, 3, 6];

export type LumiType =
  | '노말' | '풀' | '물' | '불' | '땅' | '바람' | '빛' | '요정'
  | '격투' | '암흑' | '드래곤' | '얼음' | '전기' | '강철' | '에스퍼' | '독';
export type StatKey = 'hp' | 'atk' | 'def' | 'spAtk' | 'spDef' | 'spd';
export type StatBlock = Record<StatKey, number>;
export type NatureId =
  | 'hardy' | 'lonely' | 'brave' | 'adamant' | 'naughty'
  | 'bold' | 'docile' | 'relaxed' | 'impish' | 'lax'
  | 'timid' | 'hasty' | 'serious' | 'jolly' | 'naive'
  | 'modest' | 'mild' | 'quiet' | 'bashful' | 'rash'
  | 'calm' | 'gentle' | 'sassy' | 'careful' | 'quirky';
export type DamageClass = 'physical' | 'special' | 'status';
export type StatusCondition = 'brn' | 'par' | 'slp' | 'frz' | 'psn';
export type BattleWeather = 'sun' | 'rain' | 'snow' | 'starfield';
export type OmniMode = 'tera' | 'mega';

export interface TowerProgress {
  streak: number;
  bestStreak: number;
  tier: string;
  wins: number;
  weeklyClaimed?: string;
}
export interface EggInst {
  id: string;
  species: string;
  steps: number;
  needSteps: number;
  ivs: StatBlock;
  nature: NatureId;
  shiny: boolean;
  eggMove?: string;
  parents: [string, string];
}
export interface DailyQuestItem {
  id: string;
  kind: 'catch' | 'battle' | 'harvest' | 'mine' | 'fish' | 'craft' | 'tower';
  title: string;
  goal: number;
  progress: number;
  accepted?: boolean;   // 게시판에서 수락 → 서브 퀘스트 (수락한 뒤부터 진행도가 쌓임)
  gold: number;
  bp: number;
  item?: string;
  itemQty?: number;
  claimed?: boolean;
}
export interface DailyQuestState {
  dateKey: string;
  items: DailyQuestItem[];
}
export interface HousingState {
  wall?: string;
  floor?: string;
  ownedFurniture: string[];
  likes: number;
}
export interface GuildMission {
  id: string;
  kind: 'catch' | 'battle' | 'harvest' | 'raid';
  title: string;
  goal: number;
  progress: number;
  gold: number;
  bp: number;
}
export interface GuildInfo {
  id: string;
  name: string;
  emblem: string;
  leaderUid: string;
  leaderName: string;
  members: { uid: string; name: string; joinedAt: number }[];
  missions: GuildMission[];
  claimedBy: Record<string, string[]>; // missionId -> uid[]
  weekKey: string;
}
export interface RaidBossSnapshot {
  id: string;
  species: string;
  name: string;
  type: LumiType;
  level: number;
  hp: number;
  maxHp: number;
  defeated: boolean;
  expiresAt: number;
  contributors: { uid: string; name: string; damage: number }[];
  myDamage: number;
  claimed: boolean;
}
export interface RaidDenSnapshot {
  key: string; map: string; cellX: number; cellY: number;
  species: string; name: string; type: LumiType; level: number;
  hp: number; maxHp: number; closesAt: number;
  leader: string | null; members: { uid: string; name: string; damage: number }[];
  started: boolean; defeated: boolean; caught: boolean; failed: boolean;
}
export interface ChampionsHubSnapshot {
  raid: RaidBossSnapshot;
  towerRanking: { uid: string; name: string; bestStreak: number; tier: string }[];
  houseRanking: { uid: string; name: string; likes: number; style: string }[];
  guilds: { id: string; name: string; emblem: string; memberCount: number; leaderName: string }[];
  myGuild: GuildInfo | null;
  season: Season;
  festivalDay: number;
}

export interface CreatureInst {
  uid: string;
  species: string;
  /** 포획 후 개방된 진명/애칭 (예: 실험체 001 → ZENITH) */
  nickname?: string;
  level: number;
  exp: number;
  hp: number;
  moves: string[];
  /** 기술별 남은 PP (moves 와 같은 순서). 없으면 가득 */
  pp?: number[];
  /** 개체치 IV (각 0~31) */
  ivs?: StatBlock;
  /** 노력치 EV / 능력포인트 (각 0~252, 총합 510) */
  evs?: StatBlock;
  /** 성격 (25종) */
  nature?: NatureId;
  /** 특성 id */
  ability?: string;
  /** 지닌 도구 itemId */
  heldItem?: string;
  /** 이로치 여부 (종족치 각 항목 미세 보너스 + 반짝임 연출) */
  shiny?: boolean;
  /** 테라스탈 타입 (미지정 시 종족 기본 타입) */
  teraType?: LumiType;
}
export interface SpeciesDef {
  id: string; name: string; trueName?: string; type: LumiType; kind: string; description: string;
  base: { hp: number; atk: number; def: number; spAtk?: number; spDef?: number; spd: number };
  catchRate: number; expYield: number; learnset: [number, string][];
  helps: 'farm' | 'fish' | 'mine' | 'forage' | 'energy' | 'exp';
  /** 종족 고유 특성 후보 [일반1, 일반2?, 숨겨진특성?] */
  abilities?: string[];
  /** 전설 · 환상 · 준전설: 1마리만 보유 가능 (파티/PC에 있으면 미등장, 내보내기 후 재등장) */
  legend?: 'legend' | 'myth' | 'semi';
  /** 보스(제네시스): 체력이 ballBelow 보다 많으면 볼을 못 던짐 · 그 아래는 rate · lowBelow 아래는 lowRate (태초볼은 그 아래에서 100%) */
  boss?: { ballBelow: number; rate: number; lowBelow: number; lowRate: number };
  /** 체력과 볼에 상관없이 고정 포획률 (태초볼 제외) */
  fixedCatch?: number;
  /** 진화: 이 레벨이 되면 to 로 */
  evolves?: { to: string; level: number };
}
export interface MoveDef {
  id: string; name: string; type: LumiType; power: number; accuracy: number;
  /** 사용 횟수 (0 = 무제한) */
  pp?: number;
  category: 'atk' | 'heal' | 'debuffAtk' | 'debuffDef' | 'buffDef' | 'buffAtk' | 'buffSpAtk' | 'buffSpd' | 'buffAll' | 'protect' | 'status' | 'weather' | 'trickRoom' | 'tailwind';
  /** 배틀 연출 종류 (client/src/battle/MoveFx.ts) — 없으면 타입 기본 연출 */
  fx?: string;
  /** 물리 / 특수 / 변화 (미지정 시 기술 특성으로 자동 분류) */
  damageClass?: DamageClass;
  priority: number; description: string;
  /** 상태이상 효과 (포켓몬 챔피언스 룰) */
  status?: StatusCondition;
  statusChance?: number;
  flinchChance?: number;
  firstTurnOnly?: boolean;
  weather?: BattleWeather;
  stageChange?: Partial<Record<'atk' | 'def' | 'spAtk' | 'spDef' | 'spd', number>>;
}
export interface TrainerDef { id: string; name: string; title: string; sprite: string; portrait?: string; map: MapId; sight: number; team: [string, number][]; reward: number; badge?: string; requires?: string[]; intro: string[]; defeat: string[]; after: string[] }

export interface CreatureView {
  uid: string; species: string; name: string; type: LumiType; level: number; hp: number; maxHp: number; exp: number; expNext: number;
  shiny?: boolean; ability?: string; abilityName?: string; nature?: NatureId; heldItem?: string;
  status?: StatusCondition | null;
  teraType?: LumiType;
  terastallized?: boolean;
  awakened?: boolean;
  canOmni?: boolean;
  omniBlockReason?: string;
  stages?: { atk: number; def: number; spAtk: number; spDef: number; spd: number };
  moves: { id: string; name: string; type: LumiType; power: number; category: string; damageClass?: DamageClass; pp: number; maxPp: number; priority?: number; description?: string }[];
}
export interface BattleView {
  kind: 'wild' | 'trainer'; bg: string; trainer?: { name: string; title: string; sprite: string; left: number };
  me: CreatureView; foe: CreatureView;
  party: { uid: string; species: string; name: string; level: number; hp: number; maxHp: number; shiny?: boolean }[];
  bag: Record<string, number>;
  /** 내 루미가 쓰러져 다음 루미를 골라야 함 */
  mustSwitch?: boolean;
  /** 포켓몬 챔피언스 배틀 필드 & 옴니 링 상태 */
  weather?: BattleWeather | null;
  weatherTurns?: number;
  trickRoom?: number;
  tailwind?: { me: number; foe: number };
  omniUsed?: { me: boolean; foe: boolean };
  mode?: 'wild' | 'trainer' | 'tower' | 'raid';
  towerFloor?: number;
  raidHp?: number;
  raidMaxHp?: number;
}
export type BattleLog =
  | { t: 'text'; text: string }
  | { t: 'attack'; side: 'me' | 'foe'; move: string; type: LumiType }
  | { t: 'hp'; side: 'me' | 'foe'; hp: number; maxHp: number; eff?: number; crit?: boolean }
  | { t: 'faint'; side: 'me' | 'foe' }
  | { t: 'send'; side: 'me' | 'foe'; view: CreatureView }
  | { t: 'recall'; side: 'me' | 'foe' }
  | { t: 'throw'; item: string; shakes: number; success: boolean }
  | { t: 'exp'; exp: number; expNext: number; level: number; leveled: boolean }
  | { t: 'omni'; side: 'me' | 'foe'; mode: OmniMode; teraType?: LumiType }
  | { t: 'status'; side: 'me' | 'foe'; status: StatusCondition | null }
  | { t: 'field'; weather?: BattleWeather | null; trickRoom?: number; tailwind?: { me: number; foe: number } };
export interface BattleUpdate { view: BattleView; log: BattleLog[]; ended?: 'win' | 'lose' | 'run' | 'caught' }

export interface WorldTime { day: number; minutes: number; season: Season; weather: Weather }

export interface Dish { item: string; servings: number; by: string }
/** 플레이어가 농장에 설치한 구조물 (울타리 · 상자 · 허수아비 …) */
export interface PlacedObject { id: string; type: string; item: string; x: number; y: number; by: string; treeAge?: number; fruitReady?: boolean }

export interface FarmSnapshot {
  time: WorldTime;
  gold: number;
  tiles: FarmTile[];          // 지금 있는 농장(주인 기준)의 경작지
  removedObjects: string[];   // `${map}:${objectId}` (농장은 지금 보고 있는 주인의 농장 기준)
  forage: ForageSpot[];
  dish: Dish | null;          // 집 식탁에 차려진 음식
  placed?: PlacedObject[];    // 지금 있는 농장의 설치물
}
/** 저장 데이터 (Firestore / 로컬 파일) */
export interface SaveData {
  v: 1; name: string; look: string; gold: number; energy: number; maxEnergy: number;
  inventory: InventorySlot[]; party: CreatureInst[]; box: CreatureInst[]; bag: Record<string, number>;
  badges: string[]; defeated: string[]; seen: string[]; caught: string[]; bin: { itemId: string; quantity: number }[];
  farm: { tiles: FarmTile[]; removed: number[]; placed?: PlacedObject[]; ver?: number };
  /** 기피 · 유인 남은 분 · 아이템 창고 · 우편 주문 (로드맵 6~7단계) */
  repelMin?: number; lureMin?: number; storage?: Record<string, number>; mailOrders?: { itemId: string; qty: number }[];
  story?: number;
  flags?: string[];
  bonds?: Record<string, number>; bondDay?: Record<string, number>; asks?: Record<string, number>; stock?: Record<string, Record<string, number>>;
  /** 마을 텃밭 (마을 → 경작지) */
  plots?: Record<string, FarmTile[]>;
  opened?: string[];
  day?: number;
  visited?: string[];
  recipes?: string[];
  mailItems?: MailGift[];
  uiTheme?: string;
  ownedThemes?: string[];
  ownedOutfits?: string[];
  lumiCoord?: string;
  ownedLumiCoords?: string[];
  chatBubble?: string;
  ownedBubbles?: string[];
  bmOrders?: string[];
  cashOrders?: string[];
  cash?: number;
  jailed?: boolean;
  jailReason?: string;
  jailFine?: boolean;
  jailPrevGold?: number;
  jailPrevCash?: number;
  prisonSlabs?: number;
  prisonPlanks?: number;
  evilStack?: number;
  momLeft?: boolean;
  pendingHomecoming?: 'honest' | 'mom_returned' | '';
  lastHelpedNpc?: string;
  muteRemainingSec?: number;
  notices?: PlayerNotice[];
  lifeDex?: LifeDexState;
  lifeDexClaims?: string[];
  food?: number;
  hungerOff?: boolean;
  /** 오프라인 저장 무결성 서명 (치트/재화 변조 탐지) */
  saveSig?: string;
  /** 마지막 위치 (다시 접속하면 그 자리에서 이어서). 실내면 나갈 곳(ret)도 */
  pos?: { map: MapId; inst: string; x: number; y: number; dir?: Dir; ret?: { map: MapId; inst: string; x: number; y: number } };
  friends?: { uid: string; name: string; since: number }[];
  friendRequests?: { fromUid: string; fromName: string; at: number }[];
  bp?: number;
  tower?: TowerProgress;
  eggs?: EggInst[];
  dailyQuests?: DailyQuestState;
  guildId?: string;
  festivalClaims?: string[];
  housing?: HousingState;
  likedHouses?: string[];
  raidClaimed?: string[];
  savedAt: number;
}

export type CasinoGame = 'slot' | 'dice' | 'highlow';
export interface CasinoOutcome {
  game: CasinoGame;
  bet: number;
  payout: number;
  net: number;
  win: boolean;
  multiplier: number;
  summary: string;
  reels?: string[];
  dice?: [number, number];
  cards?: [number, number];
}

/** 클라이언트 → 권한자(로컬 시뮬레이션 또는 서버)로 보내는 행동 의도 */
export type ActionIntent =
  | { kind: 'useTool'; slot: number; tx: number; ty: number }
  | { kind: 'plant'; slot: number; tx: number; ty: number }
  | { kind: 'harvest'; tx: number; ty: number }
  | { kind: 'ship'; slot: number }
  | { kind: 'chop'; objectId: number }
  | { kind: 'buy'; shop: string; itemId: string; qty: number }
  | { kind: 'sell'; shop: string; slot: number; qty?: number }
  | { kind: 'eat'; slot: number }
  | { kind: 'sleep' }
  | { kind: 'debugDay' }                              // 테스트용: 자리 그대로 다음 날 (혼자일 때만, 키는 없음)
  | { kind: 'legend' }                                // 별의 제단: 전설 별무리
  | { kind: 'ocarina' }                               // 별의 제단: 깨어난 제네시스에게 말을 걺
  | { kind: 'stella' }                                // 별의 요람: 전설 스텔라
  | { kind: 'flute'; at: string }                     // 시련의 오카리나: 'seal:<탑>' 봉인 · 'top:<탑>' 꼭대기 · 'altar' 마지막 선율
  | { kind: 'talk'; npc: string }                     // 주민과 이야기 (하루 한 번 호감도)
  | { kind: 'ask'; npc: string }                      // 주민 부탁 들어주기 (물건 건네기)
  | { kind: 'collect'; map: string }
  | { kind: 'pickBerry'; objectId: number }
  | { kind: 'gymEntrance' }                           // 체육관 퍼즐에 막혔을 때 도장 입구로 돌아가기           // 열매 덤불에서 산딸기 따기 (다음 날 아침 다시 열림)
  | { kind: 'loot'; objectId: number }                // 보물 상자 열기 · 반짝이는 것 줍기                  // 도우미가 맡아 둔 수확물 받기
  | { kind: 'riddle'; id: string; answer: number }      // 수수께끼 마을: 주민 · 우물 · 도장 관원 수수께끼 답하기
  | { kind: 'riddleBattle'; id: string }                // 단풍골 주민: 퀴즈 대신 루미 배틀로 인정받기
  | { kind: 'gymRematch'; trainerId: string }          // 엔딩 뒤: 강해진 관장과 재대결 (하루 한 번)
  | { kind: 'rematch' }                               // 루미 리그: 루미 마스터 재대결 (도감 완성)
  | { kind: 'pull'; objectId: number }               // 잡초 뽑기 (맨손)
  | { kind: 'place'; slot: number; tx: number; ty: number }
  | { kind: 'harvestTree'; placedId: string }        // 심은 묘목 나무에서 열매 · 나뭇가지 수확
  | { kind: 'hammer'; tx: number; ty: number }
  | { kind: 'chooseStarter'; species: string }
  | { kind: 'setPartner'; index: number }
  | { kind: 'heal' }
  | { kind: 'lodge' }                                   // 루미 센터 안 여관/호텔 숙박 (허기 · 기력 · 루미 회복, 숙박비)
  | { kind: 'dine' }                                    // 여관/호텔 식당에서 외식 (허기 · 기력 일부 회복)
  | { kind: 'casinoBet'; game: CasinoGame; bet: number; pick?: string } // 별빛 카지노 (밤 전용 골드 베팅)
  | { kind: 'encounter' }
  | { kind: 'trainer'; trainerId: string }
  | { kind: 'battleMove'; index: number; omni?: OmniMode }
  | { kind: 'battleItem'; itemId: string }
  | { kind: 'battleSwitch'; index: number }
  | { kind: 'battleRun' }
  | { kind: 'fish'; tx: number; ty: number }
  | { kind: 'mine'; objectId: number }
  | { kind: 'forage'; key: string }
  | { kind: 'warp'; index: number }                   // 발로 밟는 워프 (맵 가장자리 / 실내 출구)
  | { kind: 'enter'; objectId: number }               // 건물 문 앞에서 E
  | { kind: 'invite'; to: string; where: 'farm' | 'home' }
  | { kind: 'acceptInvite'; from: string }
  | { kind: 'setLook'; look: string; name?: string }
  | { kind: 'emote'; id: number }
  | { kind: 'serve'; slot: number }                   // 식탁에 음식 차리기
  | { kind: 'eatDish' }
  | { kind: 'story'; step: number }                   // 프롤로그 다음 단계로
  | { kind: 'event'; id: string }
  | { kind: 'epilogue' }
  | { kind: 'skill'; objectId: number }              // 비전 기술로 장애물 치우기 (풀베기 · 바위 부수기 · 암석 오르기)                             // 엔딩 크레딧 뒤: 내 집 문 앞으로                    // 본편 사건 (chapters.json): 대사 뒤 승부 · 보상 · 깃발
  | { kind: 'rivalBattle' }                           // 마을회관에서 친구와 첫 대결
  | { kind: 'craft'; recipe: string; times?: number }  // 작업대에서 제작
  | { kind: 'learn'; npc: string }                  // 공방 NPC에게 제작법 배우기
  | { kind: 'bmDeliver'; productId: string; orderId: string; provider?: string; useCash?: boolean; toastText?: string; silent?: boolean }
  | { kind: 'bmClaimMail'; giftId: string }
  | { kind: 'equipCosmetic'; category: 'theme' | 'outfit' | 'lumi' | 'bubble'; itemId: string }
  | { kind: 'changeName'; name: string }
  | { kind: 'useCandy'; partyIndex: number; candyId?: 'star_candy' | 'astral_candy' }
  | { kind: 'resetSave' }
  | { kind: 'goHome' }                               // 친구 세계/농장에서 내 농장으로                            // 저장 초기화 (처음부터)
  | { kind: 'pad'; objectId: number }                 // 워프 패드(같은 맵 순간이동)
  | { kind: 'switch'; gateId: string }                // 바닥 스위치로 전자문 열기
  | { kind: 'gymClear'; gateId?: string; objectId?: number } // 체육관 퍼즐 관문 해제 · 눈덩이 파괴
  | { kind: 'gymReset'; group?: string }                     // 체육관 눈덩이/밀기 블록 등 퍼즐 초기화
  | { kind: 'gymWater'; level: number }                      // 물결항(들판식) 체육관 3단계 수위 변경 (0/1/2)
  | { kind: 'gymPush'; objectId: number; dx: number; dy: number } // 쇳불(장막/검은먹식) 밀기 블록 1칸 이동
  | { kind: 'gymFall'; toX: number; toY: number }            // 잿빛(루네식) 금 가는 발판 추락 이동
  | { kind: 'toggleBike'; force?: boolean }           // 자전거 탑승/하차 토글 (force: 자전거 도로 자동 탑승)
  | { kind: 'toggleSurf'; on?: boolean; tx?: number; ty?: number } // 파도타기 탑승/하차 토글
  | { kind: 'tideSeal'; objectId: number }            // 해신의 바다 조류 비석 활성화
  | { kind: 'seaLegend' }                             // 해신의 제단: 물 전설 루미 '해랑' 배틀
  | { kind: 'subLegend' }                             // 안개 숲·어둠 동굴 미로 끝방: 준전설 루미 배틀
  | { kind: 'legendQuest'; quest: string; step: number; sub?: number; answer?: number } // 전설 사이드 스토리 한 단계
  | { kind: 'partySwap'; a: number; b: number }       // 파티 내 루미 순서 교체
  | { kind: 'boxSwap'; partyIndex: number; boxIndex: number } // 파티 루미 ↔ PC 보관함 루미 교체
  | { kind: 'boxDeposit'; partyIndex: number }        // 파티 루미 → PC 보관함 맡기기
  | { kind: 'boxWithdraw'; boxIndex: number }         // PC 보관함 루미 → 파티 데려오기
  | { kind: 'boxRelease'; boxIndex: number }          // PC 보관함 루미 놓아주기
  | { kind: 'useBagItem'; itemId: string; partyIndex: number } // 전투 밖에서 모험 가방 회복약 사용
  | { kind: 'fastTravel'; to: MapId; taxi?: boolean } // 비전 기술 하늘날기: 방문한 마을 / 농장으로 날아감 (taxi: 날 루미가 없을 때 3,000G 택시)
  | { kind: 'teachHm'; itemId: string; partyIndex: number; replaceSlot?: number } // 비전머신으로 파티 루미에게 비전 기술 가르치기
  | { kind: 'escapeCave' }                            // 동굴 안에서 가까운 마을로 탈출
  | { kind: 'store'; slot: number; qty: number }      // 가방 → 아이템 창고
  | { kind: 'unstore'; itemId: string; qty: number }  // 아이템 창고 → 가방
  | { kind: 'mailOrder'; itemId: string; qty: number } // 우편 씨앗 주문 (다음 날 아침 도착)
  | { kind: 'cheatCaught'; reason: string }           // 클라이언트 무결성 감지 → 수감 처리
  | { kind: 'prisonMine'; objectId: number }          // 별빛 교도소 탈옥 채광 (호환)
  | { kind: 'prisonBreakWall'; objectId: number }     // 별빛 교도소 금이 간 벽 부수기
  | { kind: 'prisonAscend'; to: MapId }               // 별빛 교도소 계단으로 위층 올라가기 (B5→B4→B3→B2→B1→1F)
  | { kind: 'prisonEnterYard' }                       // 독방 대기 후 성실 노역 채광장 이동
  | { kind: 'prisonBackCell' }                        // 노역 채광장에서 지하 5층 독방 복귀
  | { kind: 'yardGather'; objectId: number; resource: 'stone' | 'wood' } // 노역장 돌·나무 채집
  | { kind: 'yardCraft'; out: 'stone_slab' | 'wood_plank'; qty: number } // 노역장 석판·나무판 제작
  | { kind: 'yardDeliver' }                           // 노역장 석판·나무판 납품 (100/100 달성 시 정식 석방)
  | { kind: 'prisonCaught' }                          // 감시관에게 발각 → 지하 5층 원점 복귀
  | { kind: 'prisonEscape' }                          // 지상 1층 외벽 파괴 탈옥 → 0원 초기화 + 벌금 고지서 + 악행스택 100
  | { kind: 'townStory'; town: string; op: 'return' | 'claim' } // 마을 스토리: 전설을 잡은 뒤 마을로 돌아가기 · 관장 보상 받기
  | { kind: 'solarisQuest'; questId: string }                  // 솔라리스 군도 8개 마을 사이드 스토리 납품 · 완료
  | { kind: 'completeHomecoming' }                    // 엄마 귀가 컷신 완료 (두부 한 모 지급)
  | { kind: 'goodDeed'; npc: string }                 // 마을 사람 도와 선행스택 +1 (악행스택 -1)
  | { kind: 'markNoticesRead' }                       // 휴대폰 메시지/고지서 읽음 처리
  | { kind: 'claimDexMilestone'; milestoneId: string } // 생활 도감 달성률 보상 수령
  | { kind: 'setHungerMode'; off: boolean }            // 포만감 편한 모드 켜기/끄기
  | { kind: 'trainLumi'; where: 'party' | 'box'; index: number; itemId: string; targetStat?: StatKey } // 능력치작 (영양제·민트·왕관·캡슐·초기화열매)
  | { kind: 'equipHeldItem'; where: 'party' | 'box'; index: number; itemId: string } // 루미 지닌 도구 장착/해제 (itemId='' 해제)
  | { kind: 'learnLumiMove'; where: 'party' | 'box'; index: number; moveId: string; replaceSlot?: number } // 기술 떠올리기 · 교체
  | { kind: 'championsHub' }                           // 레이드 · 타워 · 길드 · 하우징 · 축제 통합 현황 조회
  | { kind: 'raidChallenge' }                          // 협동 레이드 보스 배틀 출격
  | { kind: 'raidClaim' }                              // 협동 레이드 기여도 보상 수령
  | { kind: 'denInfo' }                                // 이 도로 빛기둥(맥스 레이드) 상태
  | { kind: 'denJoin' }                                // 빛기둥 파티 참가 (처음 온 사람 = 파티장)
  | { kind: 'denLeave' }
  | { kind: 'denStart' }                               // 파티장: 레이드 시작
  | { kind: 'denBattle' }                              // 파티원: 보스에게 출격
  | { kind: 'denCatch'; ball: string }                 // 파티장: HP 0 보스에게 루미볼 던지기
  | { kind: 'towerStart' }                             // 배틀 타워 Lv.50 무한 연승 도전 시작
  | { kind: 'towerBuyBp'; itemId: string }             // 배틀 포인트(BP) 교환소 구매
  | { kind: 'breedStart'; aIdx: number; bIdx: number; aWhere?: 'party' | 'box'; bWhere?: 'party' | 'box' } // 루미 교배(부화장) 알 생성
  | { kind: 'eggStep'; steps: number }                 // 걸음 수 동기화 (알 부화 진행)
  | { kind: 'eggHatch'; eggId: string }                // 알 부화 실행
  | { kind: 'dailyClaim'; questId: string }            // 일일 의뢰 보상 수령
  | { kind: 'hatcheryCall' }                          // 5장(불꽃 배지) 뒤 이장님 전화 → 집 오른편 부화장 설치
  | { kind: 'frostFestivalPrep' }                      // 서리 마을 사이드 퀘스트: 눈꽃 축제 준비 (완료 시 축제 개막)
  | { kind: 'dailyAccept'; questId: string }           // 게시판 · 길드에서 의뢰 수락 (서브 퀘스트 추가)
  | { kind: 'guildCreate'; name: string; emblem: string } // 길드 창설
  | { kind: 'guildJoin'; guildId: string }             // 길드 가입
  | { kind: 'guildLeave' }                             // 길드 탈퇴
  | { kind: 'guildClaim'; missionId: string }          // 주간 길드 공동 미션 보상 수령
  | { kind: 'festivalClaim'; taskId: string }          // 시즌제 축제 보상 수령
  | { kind: 'housingBuy'; itemId: string }             // 하우징 가구 · 벽지/바닥 구매
  | { kind: 'housingStyle'; wall?: string; floor?: string } // 내 집 벽지/바닥 스킨 적용
  | { kind: 'likeHouse'; targetUid: string }           // 친구 농장/집 방문 좋아요 누르기
  | { kind: 'changeTera'; where: 'party' | 'box'; index: number; teraType: LumiType }; // 테라 타입 변경

export interface ActionResult { ok: boolean; reason?: string; anim?: string; battle?: BattleUpdate; data?: { item?: string; qty?: number; casino?: CasinoOutcome; hub?: ChampionsHubSnapshot; hatched?: CreatureInst; egg?: EggInst; msg?: string; den?: RaidDenSnapshot | null } }

export interface ShopDef {
  id: string; name: string; owner: string | null; open: number; close: number; greeting: string;
  items: { itemId: string; price: number }[];
}
