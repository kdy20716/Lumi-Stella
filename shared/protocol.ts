// 네트워크 패킷 규격 (WebSocket JSON). C2S = 클라이언트→서버, S2C = 서버→클라이언트
import type { ActionIntent, ActionResult, Dir, FarmSnapshot, LumiType, MapId, PlayerState } from './types';
import type { SimEvent } from './sim/FarmSimulation';

export const DEFAULT_PORT = 2567;
export const SNAPSHOT_HZ = 15;

/** 같은 방(room)에 있는 다른 플레이어의 위치 (보간용) */
export interface NetPlayer { id: string; name: string; look: string; map: MapId; inst: string; world: string; x: number; y: number; dir: Dir; anim: string; riding?: boolean; partner?: string; lumiCoord?: string; chatBubble?: string; battling?: boolean; title?: string }
/** 접속자 목록 (어디 있는지). title: 서버가 정한 칭호 (예: 'admin') — 클라이언트가 보낼 수 없음 */
export interface RosterEntry { id: string; name: string; look: string; map: MapId; inst: string; title?: string }

/** 관리자 명령 (서버가 계정을 확인한 관리자만 처리) */
export type AdminCmd =
  | { op: 'users' }
  | { op: 'reports' }
  | { op: 'resolve'; id: string }
  | { op: 'kick'; uid: string; reason?: string }
  | { op: 'ban'; uid: string; days?: number; reason?: string }   // days: 세상시간 기준 일수 (미지정/0이면 영구)
  | { op: 'unban'; uid: string }
  | { op: 'mute'; uid: string; minutes: number; reason?: string } // 인게임 접속 시간 기준 채팅 금지(분)
  | { op: 'unmute'; uid: string }
  | { op: 'jail'; uid: string; reason?: string; fine?: boolean }  // 별빛 교도소 수감
  | { op: 'unjail'; uid: string }                                 // 석방
  | { op: 'goto'; uid: string }                       // 내가 그 사람 옆으로
  | { op: 'bring'; uid: string }                      // 그 사람을 내 옆으로
  | { op: 'give'; uid: string; itemId: string; qty: number }
  | { op: 'take'; uid: string; itemId: string; qty: number }
  | { op: 'gold'; uid: string; amount: number }
  | { op: 'grantCash'; uid: string; amount: number; mode?: 'add' | 'ensureAll' }
  | { op: 'resetBm'; uid: string }
  | { op: 'warp'; uid: string; map: MapId }
  | { op: 'setTime'; minutes: number };
export interface AdminUser { uid: string; name: string; look: string; map: MapId; mapName: string; gold: number; cash?: number; badges: number; party: string; online: boolean; world: string; jailed?: boolean; muteRemainingSec?: number }
export interface BugReport { id: string; uid: string; name: string; text: string; where: string; at: number; resolved?: boolean; kind?: 'bug' | 'user'; targetUid?: string; targetName?: string }
export interface BanEntry { uid: string; name: string; reason: string; at?: number; until?: number }

/** 친구 상태(접속 여부 · 마지막 로그인 시각) & 친구 신청 */
export interface FriendView { uid: string; name: string; online: boolean; where?: string; lastLoginAt: number; since: number }
export interface FriendReqEntry { fromUid: string; fromName: string; at: number }

/** 실시간 아이템 교환 세션 */
export interface TradeOfferItem { itemId: string; qty: number }
export interface TradeSideState { uid: string; name: string; items: TradeOfferItem[]; approved: boolean }
export interface TradeSessionView { tradeId: string; me: TradeSideState; other: TradeSideState }

/** 실시간 PvP 배틀(골드 베팅 지원) */
export interface PvpLumiView {
  uid: string; species: string; name: string; type: LumiType; level: number; hp: number; maxHp: number; shiny?: boolean;
  moves: { id: string; name: string; type: LumiType; power: number; category: string }[];
}
export interface PvpSessionView {
  matchId: string; wager: number; turn: number;
  myName: string; otherName: string;
  myTeam: PvpLumiView[]; myIdx: number;
  otherActive: Omit<PvpLumiView, 'moves'>;
  otherAlive: number; otherTotal: number;
  waiting: boolean; mustSwitch: boolean;
  logs: string[];
  over?: boolean; winnerUid?: string; winnerName?: string;
}

export type C2S =
  | { t: 'join'; token?: string; dev?: string; mode?: 'public' | 'friends' | 'story' }  // token: Firebase ID 토큰, mode: 모두와 함께 / 친구들만
  | { t: 'move'; x: number; y: number; dir: Dir; anim: string; seq: number }
  | { t: 'action'; action: ActionIntent; reqId: number }
  | { t: 'anim'; anim: string; dir: Dir }           // 도구 휘두르기 등 같은 방 사람에게 보이는 일회성 애니메이션
  | { t: 'chat'; text: string }
  | { t: 'report'; text: string; where: string; kind?: 'bug' | 'user'; targetUid?: string; targetName?: string } // 버그 · 유저 신고 (모든 유저)
  | { t: 'admin'; cmd: AdminCmd; reqId: number }    // 관리자 명령
  | { t: 'friendReq'; to: string }
  | { t: 'friendReply'; fromUid: string; accept: boolean }
  | { t: 'friendRemove'; uid: string }
  | { t: 'friendsFetch' }
  | { t: 'tradeReq'; to: string }
  | { t: 'tradeReply'; fromUid: string; accept: boolean }
  | { t: 'tradeUpdate'; tradeId: string; op: 'add' | 'remove'; itemId: string; qty?: number }
  | { t: 'tradeApprove'; tradeId: string; approved: boolean }
  | { t: 'tradeCancel'; tradeId: string }
  | { t: 'pvpReq'; to: string; wager: number }
  | { t: 'pvpReply'; fromUid: string; accept: boolean }
  | { t: 'pvpAction'; matchId: string; kind: 'move' | 'switch' | 'forfeit'; index?: number }
  | { t: 'lumiGiftReq'; to: string; where: 'party' | 'box'; index: number }
  | { t: 'lumiGiftReply'; offerId: string; accept: boolean };

export type S2C =
  | { t: 'welcome'; id: string; you: PlayerState; snapshot: FarmSnapshot; roster: RosterEntry[]; storage: string; admin: boolean }
  | { t: 'adminResult'; reqId: number; ok: boolean; message?: string; users?: AdminUser[]; reports?: BugReport[]; bans?: BanEntry[] }
  | { t: 'adminReport'; report: BugReport }           // 새 버그 신고 알림 (관리자에게만)
  | { t: 'reported' }
  | { t: 'players'; list: NetPlayer[]; ts: number }
  | { t: 'roster'; list: RosterEntry[] }
  | { t: 'left'; id: string }
  | { t: 'sim'; event: SimEvent }
  | ({ t: 'actionResult'; reqId: number } & ActionResult)
  | { t: 'anim'; id: string; anim: string; dir: Dir }
  | { t: 'correct'; x: number; y: number }
  | { t: 'chat'; from: string; name: string; text: string }
  | { t: 'friendsSync'; list: FriendView[]; requests: FriendReqEntry[] }
  | { t: 'tradeInvite'; fromUid: string; fromName: string }
  | { t: 'tradeState'; state: TradeSessionView }
  | { t: 'tradeClosed'; reason: string; completed?: boolean }
  | { t: 'pvpInvite'; fromUid: string; fromName: string; wager: number }
  | { t: 'pvpState'; state: PvpSessionView }
  | { t: 'pvpClosed'; reason: string }
  | { t: 'lumiGiftInvite'; offerId: string; fromUid: string; fromName: string; species: string; lumiName: string; level: number; shiny?: boolean; ivCount: number; teraType?: string }
  | { t: 'lumiGiftDone'; ok: boolean; message: string }
  | { t: 'error'; message: string };
