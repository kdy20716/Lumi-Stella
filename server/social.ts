// 멀티플레이어 소셜 · 아이템 교환 · 골드 베팅 PvP 배틀 서버 매니저
import { MOVES, SPECIES } from '../shared/data';
import { effectiveness } from '../shared/sim/Battle';
import { calcStats, moveDamageClass } from '../shared/sim/lumiRpg';
import type { FarmSimulation } from '../shared/sim/FarmSimulation';
import type {
  C2S,
  FriendReqEntry,
  FriendView,
  PvpLumiView,
  PvpSessionView,
  TradeOfferItem,
  TradeSessionView,
} from '../shared/protocol';
import { MAP_NAMES, type CreatureInst, type PlayerState } from '../shared/types';
import type { Hub } from './hub';
import type { Storage } from './storage';

interface TradeSide {
  uid: string;
  items: TradeOfferItem[];
  approved: boolean;
}
interface TradeSession {
  id: string;
  a: TradeSide;
  b: TradeSide;
}

interface PvpUnit {
  uid: string;
  species: string;
  level: number;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  spAtk: number;
  spDef: number;
  spd: number;
  shiny?: boolean;
  moves: string[];
  stage: { atk: number; def: number; spAtk: number; spDef: number; spd: number };
}
interface PvpChoice {
  kind: 'move' | 'switch';
  index: number;
}
interface PvpSide {
  uid: string;
  name: string;
  team: PvpUnit[];
  activeIdx: number;
  choice: PvpChoice | null;
}
interface PvpMatch {
  id: string;
  wager: number;
  turn: number;
  a: PvpSide;
  b: PvpSide;
  logs: string[];
  over?: boolean;
  winnerUid?: string;
}

const stageMul = (s: number) => (s >= 0 ? (2 + s) / 2 : 2 / (2 - s));
const clampStage = (v: number) => Math.max(-4, Math.min(4, v));

function makePvpUnit(c: CreatureInst): PvpUnit {
  const st = calcStats(c);
  return {
    uid: c.uid,
    species: c.species,
    level: c.level,
    hp: st.maxHp,
    maxHp: st.maxHp,
    atk: st.atk,
    def: st.def,
    spAtk: st.spAtk,
    spDef: st.spDef,
    spd: st.spd,
    shiny: c.shiny,
    moves: [...c.moves],
    stage: { atk: 0, def: 0, spAtk: 0, spDef: 0, spd: 0 },
  };
}

function unitView(u: PvpUnit): PvpLumiView {
  const sp = SPECIES[u.species];
  return {
    uid: u.uid,
    species: u.species,
    name: sp?.name ?? u.species,
    type: sp?.type ?? '노말',
    level: u.level,
    hp: u.hp,
    maxHp: u.maxHp,
    shiny: u.shiny,
    moves: u.moves.map((id) => {
      const m = MOVES[id] ?? MOVES.tackle;
      return { id: m.id, name: m.name, type: m.type, power: m.power, category: m.category };
    }),
  };
}

export class SocialManager {
  private lastSeen = new Map<string, number>();
  private tradeInvites = new Map<string, { from: string; to: string; at: number }>();
  private trades = new Map<string, TradeSession>();
  private userTrade = new Map<string, string>();
  private pvpInvites = new Map<string, { from: string; to: string; wager: number; at: number }>();
  private pvps = new Map<string, PvpMatch>();
  private userPvp = new Map<string, string>();
  private pendingGifts = new Map<string, {
    id: string;
    from: string;
    to: string;
    where: 'party' | 'box';
    lumiUid: string;
    lumiName: string;
    at: number;
  }>();
  private seq = 1;

  constructor(
    private sim: FarmSimulation,
    private hub: Hub,
    private storage: Storage,
    private savePlayer: (uid: string) => Promise<void>,
  ) {}

  onJoin(uid: string) {
    this.lastSeen.set(uid, Date.now());
    void this.syncFriends(uid);
    // 나를 친구로 둔 온라인 유저들에게 접속 상태 갱신 알림
    for (const [otherUid, other] of this.sim.players) {
      if (otherUid !== uid && other.friends?.some((f) => f.uid === uid)) {
        void this.syncFriends(otherUid);
      }
    }
  }

  onLeave(uid: string) {
    this.lastSeen.set(uid, Date.now());
    // 진행 중이던 교환 취소
    const tid = this.userTrade.get(uid);
    if (tid) this.cancelTradeInternal(tid, '상대방의 접속이 끊겨 교환이 취소되었어요.');
    // 진행 중이던 PvP 패배(기권) 처리
    const pid = this.userPvp.get(uid);
    if (pid) this.forfeitPvp(pid, uid, '상대방이 접속을 종료하여 기권 처리되었어요.');
    // 대기 중 초대 정리
    for (const [k, v] of this.tradeInvites) if (v.from === uid || v.to === uid) this.tradeInvites.delete(k);
    for (const [k, v] of this.pvpInvites) if (v.from === uid || v.to === uid) this.pvpInvites.delete(k);
    for (const [k, v] of this.pendingGifts) if (v.from === uid || v.to === uid) this.pendingGifts.delete(k);
    // 온라인 친구들에게 오프라인 전환 갱신
    for (const [otherUid, other] of this.sim.players) {
      if (otherUid !== uid && other.friends?.some((f) => f.uid === uid)) {
        void this.syncFriends(otherUid);
      }
    }
  }

  async handle(uid: string, m: C2S): Promise<boolean> {
    const p = this.sim.players.get(uid);
    if (!p) return false;
    switch (m.t) {
      case 'friendsFetch':
        await this.syncFriends(uid);
        return true;
      case 'friendReq':
        await this.friendReq(p, m.to);
        return true;
      case 'friendReply':
        await this.friendReply(p, m.fromUid, m.accept);
        return true;
      case 'friendRemove':
        await this.friendRemove(p, m.uid);
        return true;
      case 'tradeReq':
        this.tradeReq(p, m.to);
        return true;
      case 'tradeReply':
        this.tradeReply(p, m.fromUid, m.accept);
        return true;
      case 'tradeUpdate':
        this.tradeUpdate(p, m.tradeId, m.op, m.itemId, m.qty ?? 1);
        return true;
      case 'tradeApprove':
        await this.tradeApprove(p, m.tradeId, m.approved);
        return true;
      case 'tradeCancel':
        this.tradeCancel(p, m.tradeId);
        return true;
      case 'pvpReq':
        this.pvpReq(p, m.to, m.wager);
        return true;
      case 'pvpReply':
        this.pvpReply(p, m.fromUid, m.accept);
        return true;
      case 'pvpAction':
        await this.pvpAction(p, m.matchId, m.kind, m.index ?? 0);
        return true;
      case 'lumiGiftReq':
        this.lumiGiftReq(p, m.to, m.where, m.index);
        return true;
      case 'lumiGiftReply':
        await this.lumiGiftReply(p, m.offerId, m.accept);
        return true;
      default:
        return false;
    }
  }

  // ── 친구 시스템 ────────────────────────────────────────
  private async getLastLogin(uid: string): Promise<number> {
    if (this.hub.clients.has(uid)) return Date.now();
    const cached = this.lastSeen.get(uid);
    if (cached) return cached;
    const saved = await this.storage.load(uid).catch(() => null);
    const ts = saved?.savedAt ?? 0;
    if (ts) this.lastSeen.set(uid, ts);
    return ts;
  }

  async syncFriends(uid: string) {
    const p = this.sim.players.get(uid);
    if (!p || !this.hub.clients.has(uid)) return;
    const friends = p.friends ?? [];
    const list: FriendView[] = await Promise.all(
      friends.map(async (f) => {
        const online = this.hub.clients.has(f.uid);
        const target = this.sim.players.get(f.uid);
        const lastLoginAt = online ? Date.now() : await this.getLastLogin(f.uid);
        return {
          uid: f.uid,
          name: target?.name ?? f.name,
          online,
          where: online && target ? (MAP_NAMES[target.map] ?? target.map) : undefined,
          lastLoginAt,
          since: f.since,
        };
      }),
    );
    const requests: FriendReqEntry[] = (p.friendRequests ?? []).map((r) => ({ ...r }));
    this.hub.sendTo(uid, { t: 'friendsSync', list, requests });
  }

  private async friendReq(from: PlayerState, toUid: string) {
    if (!toUid || toUid === from.id) return;
    if (from.friends?.some((f) => f.uid === toUid)) {
      this.sim.notifyPlayer(from.id, '이미 친구로 등록된 트레이너예요.');
      return;
    }
    const target = this.sim.players.get(toUid);
    if (!target || !this.hub.clients.has(toUid)) {
      this.sim.notifyPlayer(from.id, '상대방이 지금 접속 중이 아니에요.');
      return;
    }
    target.friendRequests ??= [];
    if (target.friendRequests.some((r) => r.fromUid === from.id)) {
      this.sim.notifyPlayer(from.id, `${target.name}님에게 이미 친구 신청을 보냈어요.`);
      return;
    }
    target.friendRequests.unshift({ fromUid: from.id, fromName: from.name, at: Date.now() });
    if (target.friendRequests.length > 30) target.friendRequests.length = 30;
    this.sim.notifyPlayer(from.id, `👥 ${target.name}님에게 친구 신청을 보냈어요!`, 'heart');
    this.sim.notifyPlayer(target.id, `👥 ${from.name}님이 친구 신청을 보냈어요! (휴대폰 › 메시지 앱에서 확인)`, 'heart');
    await this.syncFriends(target.id);
    await this.savePlayer(target.id);
  }

  private async friendReply(me: PlayerState, fromUid: string, accept: boolean) {
    me.friendRequests ??= [];
    const req = me.friendRequests.find((r) => r.fromUid === fromUid);
    me.friendRequests = me.friendRequests.filter((r) => r.fromUid !== fromUid);
    if (!req) {
      await this.syncFriends(me.id);
      return;
    }
    if (!accept) {
      this.sim.notifyPlayer(me.id, `${req.fromName}님의 친구 신청을 거절했어요.`);
      await this.syncFriends(me.id);
      await this.savePlayer(me.id);
      return;
    }
    const now = Date.now();
    me.friends ??= [];
    if (!me.friends.some((f) => f.uid === fromUid)) {
      me.friends.push({ uid: fromUid, name: req.fromName, since: now });
    }
    const other = this.sim.players.get(fromUid);
    if (other) {
      other.friends ??= [];
      if (!other.friends.some((f) => f.uid === me.id)) {
        other.friends.push({ uid: me.id, name: me.name, since: now });
      }
      this.sim.notifyPlayer(other.id, `👥 ${me.name}님이 친구 신청을 수락했어요!`, 'heart');
      await this.syncFriends(other.id);
      await this.savePlayer(other.id);
    } else {
      // 신청자가 오프라인이면 저장 파일에도 친구 추가 반영
      const save = await this.storage.load(fromUid).catch(() => null);
      if (save) {
        save.friends ??= [];
        if (!save.friends.some((f) => f.uid === me.id)) {
          save.friends.push({ uid: me.id, name: me.name, since: now });
          await this.storage.save(fromUid, save).catch(() => {});
        }
      }
    }
    this.sim.notifyPlayer(me.id, `👥 ${req.fromName}님과 친구가 되었어요!`, 'heart');
    await this.syncFriends(me.id);
    await this.savePlayer(me.id);
  }

  private async friendRemove(me: PlayerState, targetUid: string) {
    me.friends = (me.friends ?? []).filter((f) => f.uid !== targetUid);
    const other = this.sim.players.get(targetUid);
    if (other) {
      other.friends = (other.friends ?? []).filter((f) => f.uid !== me.id);
      await this.syncFriends(other.id);
      await this.savePlayer(other.id);
    }
    await this.syncFriends(me.id);
    await this.savePlayer(me.id);
  }

  // ── 아이템 교환 시스템 ──────────────────────────────────
  private isBusy(uid: string) {
    return this.sim.inBattle(uid) || this.userTrade.has(uid) || this.userPvp.has(uid);
  }

  private tradeReq(from: PlayerState, toUid: string) {
    if (!toUid || toUid === from.id) return;
    const to = this.sim.players.get(toUid);
    if (!to || !this.hub.clients.has(toUid)) { this.sim.notifyPlayer(from.id, '상대방이 접속 중이 아니에요.'); return; }
    if (this.isBusy(from.id)) { this.sim.notifyPlayer(from.id, '지금은 교환을 신청할 수 없어요.'); return; }
    if (this.isBusy(to.id)) { this.sim.notifyPlayer(from.id, `${to.name}님이 현재 배틀 또는 교환 중이에요.`); return; }
    this.tradeInvites.set(`${from.id}:${to.id}`, { from: from.id, to: to.id, at: Date.now() });
    this.hub.sendTo(to.id, { t: 'tradeInvite', fromUid: from.id, fromName: from.name });
    this.sim.notifyPlayer(from.id, `🤝 ${to.name}님에게 교환을 신청했어요. 수락을 기다리는 중…`);
  }

  private tradeReply(me: PlayerState, fromUid: string, accept: boolean) {
    const key = `${fromUid}:${me.id}`;
    const inv = this.tradeInvites.get(key);
    this.tradeInvites.delete(key);
    if (!inv || Date.now() - inv.at > 60_000) {
      this.sim.notifyPlayer(me.id, '교환 신청이 만료되었어요.');
      return;
    }
    const from = this.sim.players.get(fromUid);
    if (!from || !this.hub.clients.has(fromUid)) {
      this.sim.notifyPlayer(me.id, '상대방이 접속을 종료했어요.');
      return;
    }
    if (!accept) {
      this.sim.notifyPlayer(from.id, `${me.name}님이 교환 신청을 거절했어요.`);
      return;
    }
    if (this.isBusy(from.id) || this.isBusy(me.id)) {
      this.sim.notifyPlayer(me.id, '지금은 교환을 시작할 수 없어요.');
      return;
    }
    const id = `tr_${Date.now().toString(36)}_${this.seq++}`;
    const sess: TradeSession = {
      id,
      a: { uid: from.id, items: [], approved: false },
      b: { uid: me.id, items: [], approved: false },
    };
    this.trades.set(id, sess);
    this.userTrade.set(from.id, id);
    this.userTrade.set(me.id, id);
    this.broadcastTrade(sess);
  }

  private broadcastTrade(s: TradeSession) {
    const pa = this.sim.players.get(s.a.uid);
    const pb = this.sim.players.get(s.b.uid);
    if (!pa || !pb) return;
    const viewFor = (mine: TradeSide, other: TradeSide, myName: string, otherName: string): TradeSessionView => ({
      tradeId: s.id,
      me: { uid: mine.uid, name: myName, items: mine.items.map((x) => ({ ...x })), approved: mine.approved },
      other: { uid: other.uid, name: otherName, items: other.items.map((x) => ({ ...x })), approved: other.approved },
    });
    this.hub.sendTo(s.a.uid, { t: 'tradeState', state: viewFor(s.a, s.b, pa.name, pb.name) });
    this.hub.sendTo(s.b.uid, { t: 'tradeState', state: viewFor(s.b, s.a, pb.name, pa.name) });
  }

  private tradeUpdate(me: PlayerState, tradeId: string, op: 'add' | 'remove', itemId: string, qty: number) {
    const s = this.trades.get(tradeId);
    if (!s) return;
    const side = s.a.uid === me.id ? s.a : s.b.uid === me.id ? s.b : null;
    if (!side) return;
    const n = Math.max(1, Math.min(99, Math.floor(qty) || 1));
    if (op === 'add') {
      const owned = this.sim.countAnyItem(me, itemId);
      if (owned <= 0) {
        this.sim.notifyPlayer(me.id, '교환할 수 없는 아이템이거나 수량이 부족해요.');
        return;
      }
      const cur = side.items.find((x) => x.itemId === itemId);
      const curQty = cur?.qty ?? 0;
      const addable = Math.min(n, owned - curQty);
      if (addable <= 0) return;
      if (cur) cur.qty += addable;
      else {
        if (side.items.length >= 12) { this.sim.notifyPlayer(me.id, '교환창에는 최대 12종까지 올릴 수 있어요.'); return; }
        side.items.push({ itemId, qty: addable });
      }
    } else {
      const idx = side.items.findIndex((x) => x.itemId === itemId);
      if (idx < 0) return;
      side.items[idx].qty -= n;
      if (side.items[idx].qty <= 0) side.items.splice(idx, 1);
    }
    // 핵심 규칙: 아이템을 넣거나 빼면 양쪽 승인 상태 모두 즉시 해제!
    s.a.approved = false;
    s.b.approved = false;
    this.broadcastTrade(s);
  }

  private async tradeApprove(me: PlayerState, tradeId: string, approved: boolean) {
    const s = this.trades.get(tradeId);
    if (!s) return;
    const side = s.a.uid === me.id ? s.a : s.b.uid === me.id ? s.b : null;
    if (!side) return;
    side.approved = !!approved;
    if (s.a.approved && s.b.approved) {
      const pa = this.sim.players.get(s.a.uid);
      const pb = this.sim.players.get(s.b.uid);
      if (!pa || !pb) { this.cancelTradeInternal(s.id, '상대방을 찾을 수 없어 교환이 취소되었어요.'); return; }
      const res = this.sim.executeTrade(pa, s.a.items, pb, s.b.items);
      if (!res.ok) {
        s.a.approved = false;
        s.b.approved = false;
        this.sim.notifyPlayer(pa.id, `❌ 교환 실패: ${res.reason}`);
        this.sim.notifyPlayer(pb.id, `❌ 교환 실패: ${res.reason}`);
        this.broadcastTrade(s);
        return;
      }
      this.trades.delete(s.id);
      this.userTrade.delete(pa.id);
      this.userTrade.delete(pb.id);
      this.hub.sendTo(pa.id, { t: 'tradeClosed', reason: `🤝 ${pb.name}님과 아이템 교환이 완료되었어요!`, completed: true });
      this.hub.sendTo(pb.id, { t: 'tradeClosed', reason: `🤝 ${pa.name}님과 아이템 교환이 완료되었어요!`, completed: true });
      await Promise.all([this.savePlayer(pa.id), this.savePlayer(pb.id)]);
      return;
    }
    this.broadcastTrade(s);
  }

  private tradeCancel(me: PlayerState, tradeId: string) {
    const s = this.trades.get(tradeId);
    if (!s || (s.a.uid !== me.id && s.b.uid !== me.id)) return;
    this.cancelTradeInternal(tradeId, `${me.name}님이 교환을 취소했어요.`);
  }

  private cancelTradeInternal(tradeId: string, reason: string) {
    const s = this.trades.get(tradeId);
    if (!s) return;
    this.trades.delete(tradeId);
    this.userTrade.delete(s.a.uid);
    this.userTrade.delete(s.b.uid);
    this.hub.sendTo(s.a.uid, { t: 'tradeClosed', reason });
    this.hub.sendTo(s.b.uid, { t: 'tradeClosed', reason });
  }

  // ── 실시간 PvP 배틀 (골드 베팅 포함) ─────────────────────
  private pvpReq(from: PlayerState, toUid: string, rawWager: number) {
    if (!toUid || toUid === from.id) return;
    const to = this.sim.players.get(toUid);
    if (!to || !this.hub.clients.has(toUid)) { this.sim.notifyPlayer(from.id, '상대방이 접속 중이 아니에요.'); return; }
    if (this.isBusy(from.id)) { this.sim.notifyPlayer(from.id, '지금은 배틀을 신청할 수 없어요.'); return; }
    if (this.isBusy(to.id)) { this.sim.notifyPlayer(from.id, `${to.name}님이 현재 다른 활동 중이에요.`); return; }
    if (!from.party.length) { this.sim.notifyPlayer(from.id, '배틀에 내보낼 루미가 없어요!'); return; }
    if (!to.party.length) { this.sim.notifyPlayer(from.id, `${to.name}님은 아직 파트너 루미가 없어요.`); return; }
    const wager = Math.max(0, Math.min(1_000_000, Math.floor(Number(rawWager) || 0)));
    if (wager > from.gold) { this.sim.notifyPlayer(from.id, `보유 골드(${from.gold.toLocaleString()}G)보다 많이 걸 수 없어요.`); return; }
    this.pvpInvites.set(`${from.id}:${to.id}`, { from: from.id, to: to.id, wager, at: Date.now() });
    this.hub.sendTo(to.id, { t: 'pvpInvite', fromUid: from.id, fromName: from.name, wager });
    this.sim.notifyPlayer(from.id, `⚔️ ${to.name}님에게 배틀을 신청했어요!${wager > 0 ? ` (판돈 ${wager.toLocaleString()}G)` : ''}`);
  }

  private pvpReply(me: PlayerState, fromUid: string, accept: boolean) {
    const key = `${fromUid}:${me.id}`;
    const inv = this.pvpInvites.get(key);
    this.pvpInvites.delete(key);
    if (!inv || Date.now() - inv.at > 60_000) {
      this.sim.notifyPlayer(me.id, '배틀 신청이 만료되었어요.');
      return;
    }
    const from = this.sim.players.get(fromUid);
    if (!from || !this.hub.clients.has(fromUid)) {
      this.sim.notifyPlayer(me.id, '상대방이 접속을 종료했어요.');
      return;
    }
    if (!accept) {
      this.sim.notifyPlayer(from.id, `${me.name}님이 배틀 신청을 거절했어요.`);
      return;
    }
    if (this.isBusy(from.id) || this.isBusy(me.id)) {
      this.sim.notifyPlayer(me.id, '지금은 배틀을 시작할 수 없어요.');
      return;
    }
    if (!from.party.length || !me.party.length) {
      this.sim.notifyPlayer(me.id, '배틀에 내보낼 루미가 없어요.');
      return;
    }
    if (inv.wager > from.gold || inv.wager > me.gold) {
      this.sim.notifyPlayer(me.id, `판돈 ${inv.wager.toLocaleString()}G가 부족해 배틀을 시작할 수 없어요.`);
      this.sim.notifyPlayer(from.id, '골드가 부족해 배틀이 취소되었어요.');
      return;
    }
    const id = `pvp_${Date.now().toString(36)}_${this.seq++}`;
    const match: PvpMatch = {
      id,
      wager: inv.wager,
      turn: 1,
      a: { uid: from.id, name: from.name, team: from.party.map(makePvpUnit), activeIdx: 0, choice: null },
      b: { uid: me.id, name: me.name, team: me.party.map(makePvpUnit), activeIdx: 0, choice: null },
      logs: [
        `⚔️ ${from.name} vs ${me.name} 실시간 트레이너 배틀 시작!${inv.wager > 0 ? ` (판돈 ${inv.wager.toLocaleString()}G)` : ''}`,
      ],
    };
    this.pvps.set(id, match);
    this.userPvp.set(from.id, id);
    this.userPvp.set(me.id, id);
    this.broadcastPvp(match);
  }

  private broadcastPvp(m: PvpMatch) {
    const viewFor = (mine: PvpSide, other: PvpSide): PvpSessionView => {
      const oppU = other.team[other.activeIdx];
      const oppV = unitView(oppU);
      const mustSwitch = !m.over && mine.team[mine.activeIdx].hp <= 0;
      const otherMustSwitch = !m.over && other.team[other.activeIdx].hp <= 0;
      const waiting = !m.over && (mine.choice !== null || (!mustSwitch && otherMustSwitch));
      return {
        matchId: m.id,
        wager: m.wager,
        turn: m.turn,
        myName: mine.name,
        otherName: other.name,
        myTeam: mine.team.map(unitView),
        myIdx: mine.activeIdx,
        otherActive: {
          uid: oppV.uid,
          species: oppV.species,
          name: oppV.name,
          type: oppV.type,
          level: oppV.level,
          hp: oppV.hp,
          maxHp: oppV.maxHp,
          shiny: oppV.shiny,
        },
        otherAlive: other.team.filter((u) => u.hp > 0).length,
        otherTotal: other.team.length,
        waiting,
        mustSwitch,
        logs: m.logs.slice(-14),
        over: m.over,
        winnerUid: m.winnerUid,
        winnerName: m.winnerUid ? (m.winnerUid === m.a.uid ? m.a.name : m.b.name) : undefined,
      };
    };
    this.hub.sendTo(m.a.uid, { t: 'pvpState', state: viewFor(m.a, m.b) });
    this.hub.sendTo(m.b.uid, { t: 'pvpState', state: viewFor(m.b, m.a) });
  }

  private async pvpAction(me: PlayerState, matchId: string, kind: 'move' | 'switch' | 'forfeit', index: number) {
    const m = this.pvps.get(matchId);
    if (!m || m.over) return;
    const mine = m.a.uid === me.id ? m.a : m.b.uid === me.id ? m.b : null;
    const other = mine === m.a ? m.b : m.a;
    if (!mine) return;

    if (kind === 'forfeit') {
      await this.finishPvp(m, other.uid, `${mine.name}님이 기권했어요!`);
      return;
    }

    const myActive = mine.team[mine.activeIdx];
    // 기절 후 강제 교체 처리
    if (myActive.hp <= 0) {
      if (kind !== 'switch' || !mine.team[index] || mine.team[index].hp <= 0) return;
      mine.activeIdx = index;
      const nextU = mine.team[index];
      m.logs.push(`🔄 ${mine.name}님이 ${SPECIES[nextU.species]?.name ?? nextU.species}을(를) 내보냈다!`);
      this.broadcastPvp(m);
      return;
    }
    // 상대가 기절 교체 중이면 아직 다음 턴 입력 대기
    if (other.team[other.activeIdx].hp <= 0) return;

    if (kind === 'switch') {
      if (index === mine.activeIdx || !mine.team[index] || mine.team[index].hp <= 0) return;
      mine.choice = { kind: 'switch', index };
    } else {
      if (!myActive.moves[index]) return;
      mine.choice = { kind: 'move', index };
    }

    if (m.a.choice && m.b.choice) {
      await this.resolvePvpTurn(m);
    } else {
      this.broadcastPvp(m);
    }
  }

  private async resolvePvpTurn(m: PvpMatch) {
    const ca = m.a.choice!, cb = m.b.choice!;
    m.a.choice = null;
    m.b.choice = null;
    m.logs.push(`── ${m.turn}턴 ──`);

    // 1) 교체는 기술보다 먼저 실행
    const doSwitch = (side: PvpSide, idx: number) => {
      side.activeIdx = idx;
      const u = side.team[idx];
      u.stage = { atk: 0, def: 0, spAtk: 0, spDef: 0, spd: 0 };
      m.logs.push(`🔄 ${side.name}님은 ${SPECIES[u.species]?.name ?? u.species}(으)로 교체했다!`);
    };
    if (ca.kind === 'switch') doSwitch(m.a, ca.index);
    if (cb.kind === 'switch') doSwitch(m.b, cb.index);

    // 2) 기술 우선순위 계산 (비공격 버프/변화 스킬은 스피드 무관 우선 선공 + 기습 회피!)
    const acts: { atkSide: PvpSide; defSide: PvpSide; moveId: string; pri: number; spd: number }[] = [];
    const pushAct = (atkSide: PvpSide, defSide: PvpSide, ch: PvpChoice) => {
      if (ch.kind !== 'move') return;
      const u = atkSide.team[atkSide.activeIdx];
      const moveId = u.moves[ch.index] ?? 'tackle';
      const mv = MOVES[moveId] ?? MOVES.tackle;
      const pri = mv.category !== 'atk' ? Math.max(mv.priority, 3) : mv.priority;
      acts.push({ atkSide, defSide, moveId, pri, spd: u.spd * stageMul(u.stage.spd) });
    };
    pushAct(m.a, m.b, ca);
    pushAct(m.b, m.a, cb);
    acts.sort((x, y) => y.pri - x.pri || y.spd - x.spd || (Math.random() < 0.5 ? -1 : 1));

    const statusGuard = new Set<string>();
    for (const act of acts) {
      const au = act.atkSide.team[act.atkSide.activeIdx];
      const du = act.defSide.team[act.defSide.activeIdx];
      if (au.hp <= 0 || du.hp <= 0) continue;
      const mv = MOVES[act.moveId] ?? MOVES.tackle;
      const aName = `${act.atkSide.name}의 ${SPECIES[au.species]?.name ?? au.species}`;
      const dName = `${act.defSide.name}의 ${SPECIES[du.species]?.name ?? du.species}`;
      if (mv.category !== 'atk') {
        statusGuard.add(act.atkSide.uid);
        if (mv.category === 'heal') {
          const rec = Math.max(1, Math.round(au.maxHp * 0.45));
          au.hp = Math.min(au.maxHp, au.hp + rec);
          m.logs.push(`💚 ${aName}의 ${mv.name}! 체력을 ${rec} 회복했다.`);
        } else if (mv.category === 'buffAtk') {
          au.stage.atk = clampStage(au.stage.atk + 1);
          m.logs.push(`⬆️ ${aName}의 ${mv.name}! 공격이 올랐다!`);
        } else if (mv.category === 'buffDef') {
          au.stage.def = clampStage(au.stage.def + 1);
          m.logs.push(`🛡️ ${aName}의 ${mv.name}! 방어가 올랐다!`);
        } else if (mv.category === 'buffSpAtk') {
          au.stage.spAtk = clampStage(au.stage.spAtk + 1);
          m.logs.push(`✨ ${aName}의 ${mv.name}! 특수공격이 올랐다!`);
        } else if (mv.category === 'buffSpd') {
          au.stage.spd = clampStage(au.stage.spd + 1);
          m.logs.push(`💨 ${aName}의 ${mv.name}! 스피드가 올랐다!`);
        } else if (mv.category === 'debuffAtk') {
          du.stage.atk = clampStage(du.stage.atk - 1);
          m.logs.push(`⬇️ ${aName}의 ${mv.name}! ${dName}의 공격이 떨어졌다!`);
        } else if (mv.category === 'debuffDef') {
          du.stage.def = clampStage(du.stage.def - 1);
          m.logs.push(`⬇️ ${aName}의 ${mv.name}! ${dName}의 방어가 떨어졌다!`);
        }
        continue;
      }
      // 기습 스킬 회피 판정
      if (mv.priority > 0 && statusGuard.has(act.defSide.uid)) {
        m.logs.push(`💨 ${aName}의 기습 ${mv.name}! 하지만 ${dName}은(는) 재빠르게 회피했다!`);
        continue;
      }
      if (Math.random() > mv.accuracy) {
        m.logs.push(`⚡ ${aName}의 ${mv.name}! 하지만 빗나갔다!`);
        continue;
      }
      const cls = moveDamageClass(mv);
      const atkStat = cls === 'special' ? au.spAtk * stageMul(au.stage.spAtk) : au.atk * stageMul(au.stage.atk);
      const defStat = cls === 'special' ? du.spDef * stageMul(du.stage.spDef) : du.def * stageMul(du.stage.def);
      const aSp = SPECIES[au.species], dSp = SPECIES[du.species];
      const stab = aSp?.type === mv.type ? 1.25 : 1;
      const eff = effectiveness(mv.type, dSp?.type ?? '노말');
      const crit = Math.random() < 0.0625 ? 1.5 : 1;
      const base = (((2 * au.level) / 5 + 2) * mv.power * (atkStat / Math.max(1, defStat))) / 50 + 2;
      const dmg = Math.max(1, Math.round(base * stab * eff * crit * (0.88 + Math.random() * 0.14)));
      du.hp = Math.max(0, du.hp - dmg);
      const effTxt = eff > 1 ? ' (효과가 굉장했다!)' : eff < 1 ? ' (효과가 별로인 듯하다…)' : '';
      const critTxt = crit > 1 ? ' 급소!' : '';
      m.logs.push(`💥 ${aName}의 ${mv.name}! ${dName}에게 ${dmg} 피해!${critTxt}${effTxt}`);
      if (du.hp <= 0) {
        m.logs.push(`💫 ${dName}은(는) 쓰러졌다!`);
      }
    }

    m.turn++;
    const aAlive = m.a.team.some((u) => u.hp > 0);
    const bAlive = m.b.team.some((u) => u.hp > 0);
    if (!aAlive && !bAlive) {
      await this.finishPvp(m, '', '무승부! 양쪽 루미가 모두 쓰러졌어요.');
    } else if (!aAlive) {
      await this.finishPvp(m, m.b.uid, `🏆 ${m.b.name}님의 승리!`);
    } else if (!bAlive) {
      await this.finishPvp(m, m.a.uid, `🏆 ${m.a.name}님의 승리!`);
    } else {
      this.broadcastPvp(m);
    }
  }

  private forfeitPvp(matchId: string, leaverUid: string, reason: string) {
    const m = this.pvps.get(matchId);
    if (!m || m.over) return;
    const winnerUid = m.a.uid === leaverUid ? m.b.uid : m.a.uid;
    void this.finishPvp(m, winnerUid, reason);
  }

  private async finishPvp(m: PvpMatch, winnerUid: string, banner: string) {
    if (m.over) return;
    m.over = true;
    m.winnerUid = winnerUid || undefined;
    m.logs.push(banner);
    if (winnerUid && m.wager > 0) {
      const loserUid = winnerUid === m.a.uid ? m.b.uid : m.a.uid;
      const winner = this.sim.players.get(winnerUid);
      const loser = this.sim.players.get(loserUid);
      if (winner && loser) {
        const paid = this.sim.settlePvpWager(winner, loser, m.wager);
        if (paid > 0) {
          m.logs.push(`💰 판돈 정산: ${winner.name}님이 ${paid.toLocaleString()}G를 획득했어요!`);
          await Promise.all([this.savePlayer(winner.id), this.savePlayer(loser.id)]);
        }
      }
    }
    this.broadcastPvp(m);
    this.pvps.delete(m.id);
    this.userPvp.delete(m.a.uid);
    this.userPvp.delete(m.b.uid);
  }

  // ── 루미 양도 (선물) 시스템 ────────────────────────────
  private lumiGiftReq(from: PlayerState, toUid: string, where: 'party' | 'box', index: number) {
    if (!toUid || toUid === from.id) {
      this.hub.sendTo(from.id, { t: 'lumiGiftDone', ok: false, message: '자신에게는 양도할 수 없어요.' });
      return;
    }
    const target = this.sim.players.get(toUid);
    if (!target || !this.hub.clients.has(toUid)) {
      this.hub.sendTo(from.id, { t: 'lumiGiftDone', ok: false, message: '상대방이 현재 접속 중이 아니에요.' });
      return;
    }
    const list = where === 'box' ? from.box : from.party;
    if (where === 'party' && from.party.length <= 1) {
      this.hub.sendTo(from.id, { t: 'lumiGiftDone', ok: false, message: '파티의 마지막 1마리 루미는 양도할 수 없어요!' });
      return;
    }
    const idx = Math.floor(Number(index));
    const c = list[idx];
    if (!c) {
      this.hub.sendTo(from.id, { t: 'lumiGiftDone', ok: false, message: '양도할 루미를 찾을 수 없어요.' });
      return;
    }
    const sp = SPECIES[c.species];
    if (sp?.legend && (target.party.some((x) => x.species === c.species) || target.box.some((x) => x.species === c.species))) {
      this.hub.sendTo(from.id, { t: 'lumiGiftDone', ok: false, message: `${target.name}님이 이미 같은 전설/준전설 루미를 보유 중이에요.` });
      return;
    }
    // 2분 지난 대기 요청 정리
    const now = Date.now();
    for (const [k, v] of this.pendingGifts) if (now - v.at > 120_000) this.pendingGifts.delete(k);
    // 같은 유저가 이미 같은 루미로 보낸 요청이 있으면 교체
    for (const [k, v] of this.pendingGifts) {
      if (v.from === from.id && v.lumiUid === c.uid) this.pendingGifts.delete(k);
    }
    const offerId = `gift_${this.seq++}_${Date.now().toString(36)}`;
    const lumiName = sp?.name ?? c.species;
    const ivs = c.ivs;
    const ivCount = ivs ? [ivs.hp, ivs.atk, ivs.def, ivs.spa, ivs.spd, ivs.spe].filter((v) => v >= 31).length : 0;
    this.pendingGifts.set(offerId, {
      id: offerId,
      from: from.id,
      to: target.id,
      where,
      lumiUid: c.uid,
      lumiName,
      at: now,
    });
    this.hub.sendTo(target.id, {
      t: 'lumiGiftInvite',
      offerId,
      fromUid: from.id,
      fromName: from.name,
      species: c.species,
      lumiName,
      level: c.level,
      shiny: !!c.shiny,
      ivCount,
      teraType: c.teraType,
    });
    this.hub.sendTo(from.id, {
      t: 'lumiGiftDone',
      ok: true,
      message: `🎁 ${target.name}님에게 ${c.shiny ? '✨' : ''}${lumiName} Lv.${c.level} 양도를 제안했어요! 응답을 기다리는 중…`,
    });
  }

  private async lumiGiftReply(to: PlayerState, offerId: string, accept: boolean) {
    const offer = this.pendingGifts.get(offerId);
    if (!offer || offer.to !== to.id) {
      this.hub.sendTo(to.id, { t: 'lumiGiftDone', ok: false, message: '만료되었거나 취소된 루미 양도 요청이에요.' });
      return;
    }
    this.pendingGifts.delete(offerId);
    const from = this.sim.players.get(offer.from);
    if (!from) {
      this.hub.sendTo(to.id, { t: 'lumiGiftDone', ok: false, message: '양도를 보낸 플레이어가 오프라인 상태예요.' });
      return;
    }
    if (!accept) {
      this.hub.sendTo(from.id, { t: 'lumiGiftDone', ok: false, message: `${to.name}님이 ${offer.lumiName} 양도를 거절했어요.` });
      this.hub.sendTo(to.id, { t: 'lumiGiftDone', ok: false, message: `${from.name}님의 ${offer.lumiName} 양도를 거절했어요.` });
      return;
    }
    const res = this.sim.transferLumi(from, to, offer.where, offer.lumiUid);
    if (!res.ok) {
      this.hub.sendTo(from.id, { t: 'lumiGiftDone', ok: false, message: res.message });
      this.hub.sendTo(to.id, { t: 'lumiGiftDone', ok: false, message: res.message });
      return;
    }
    await Promise.all([this.savePlayer(from.id), this.savePlayer(to.id)]);
    this.hub.sendTo(from.id, {
      t: 'lumiGiftDone',
      ok: true,
      message: `🎁 ${to.name}님에게 ${res.lumiName}을(를) 성공적으로 양도했어요!`,
    });
    this.hub.sendTo(to.id, {
      t: 'lumiGiftDone',
      ok: true,
      message: `🎉 ${from.name}님에게서 ${res.lumiName}을(를) 양도받았어요! (${res.dest}에 합류)`,
    });
  }
}
