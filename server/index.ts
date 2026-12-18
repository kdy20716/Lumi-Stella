// 권한 서버 (Authoritative Server): npm run server
//  - 구글 로그인(Firebase ID 토큰)으로 접속 → 진행상황을 Firestore(또는 로컬 파일)에 저장/불러오기
//  - 농장 상태·시간·인벤토리·골드·배틀은 서버의 FarmSimulation 이 최종 결정, 클라이언트는 Intent 만 보냄
//  - 방(room) 단위 가시성: 농장/집은 주인별 인스턴스(초대받은 친구만), 마을·도로·실내 가게는 모두 보임
//
// 파일 구성
//   config.ts   포트 · 관리자 계정 · 제한값
//   auth.ts     Firebase ID 토큰 검증 (서명 · 만료 · 이메일 인증)
//   storage.ts  저장소 (Firestore / 로컬 파일) + 밴 · 버그 신고
//   hub.ts      접속자 · 보내기 · 접속자 목록 · 시뮬레이션 이벤트 전달
//   admin.ts    관리자 명령 (관리자 계정만)
//   index.ts    (이 파일) HTTP + Socket.io 연결 → 메시지 처리 → 게임 루프 · 자동 저장
//
// 통신: Socket.io. 패킷 이름 = 메시지의 t (예: 클라 emit('move', {t:'move',...}) · 서버 emit('players', {t:'players',...}))
//   웹소켓이 막힌 환경(일부 프록시 · 회사 · 학교 망)에서는 자동으로 HTTP 롱폴링으로 대체
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { Server as IOServer, type Socket } from 'socket.io';
import { SNAPSHOT_HZ, type C2S, type BugReport } from '../shared/protocol';
import { FarmSimulation } from '../shared/sim/FarmSimulation';
import { formatBanUntil, formatMuteRemaining } from '../shared/sim/antiCheat';
import { MapInfo, type TiledMap } from '../shared/sim/MapInfo';
import { MAP_IDS, MAP_NAMES, type MapId, type SaveData } from '../shared/types';
import { firebaseConfig } from '../shared/firebaseConfig';
import { verifyIdToken } from './auth';
import { createStorage } from './storage';
import { ALLOW_DEV_ADMIN, BIKE_MAX_SPEED, CLIENT_ORIGINS, DEV_AUTH, MAX_PLAYERS, MAX_SPEED, PORT, REPORT_COOLDOWN_MS, REPORT_MAX_LEN, isAdminEmail } from './config';
import { Hub, type Client, type Conn } from './hub';
import { handleAdmin } from './admin';
import { handleShopHttp, retryCapturedOrders } from './payment';
import { SocialManager } from './social';

// ── 준비: 맵 · 시뮬레이션 · 저장소 ────────────────────
const loadMap = (id: MapId) => new MapInfo(JSON.parse(readFileSync(fileURLToPath(new URL(`../client/public/assets/maps/${id}.json`, import.meta.url)), 'utf8')) as TiledMap);
const MAPS = Object.fromEntries(MAP_IDS.map((id) => [id, loadMap(id)])) as Record<MapId, MapInfo>;
const sim = new FarmSimulation(MAPS, { multiplayer: true });   // 멀티: 서버 시계를 모두가 공유
const storage = await createStorage();
const world = await storage.loadWorld().catch(() => null);
if (world?.time) sim.setWorld(world.time);
const hub = new Hub(sim, () => void saveAll('새 날'));
const social = new SocialManager(sim, hub, storage, savePlayer);

// ── 절전(Eco Sleep) 상태 관리 ─────────────────────────
// 접속자가 일정 시간(기본 3분) 0명이면 게임 루프(20Hz)와 자동 저장(60초)을
// 완전히 멈춰 CPU 사용량과 Firebase Firestore 쓰기를 0으로 유지합니다.
const IDLE_SLEEP_MS = Math.max(15_000, Number(process.env.IDLE_SLEEP_MS) || 3 * 60_000);
const WAKE_WARMUP_MS = Math.max(0, Number(process.env.WAKE_WARMUP_MS) || 1_200);
type ServerPowerState = 'ready' | 'sleeping' | 'waking';
let powerState: ServerPowerState = 'ready';
let sleepingSince: number | null = null;
let wakePromise: Promise<void> | null = null;
let idleSleepTimer: ReturnType<typeof setTimeout> | null = null;
let gameLoopTimer: ReturnType<typeof setInterval> | null = null;
let autoSaveTimer: ReturnType<typeof setInterval> | null = null;
let lastTickAt = Date.now();
let worldDirty = false;

function startLoops() {
  if (!gameLoopTimer) {
    lastTickAt = Date.now();
    gameLoopTimer = setInterval(() => {
      const now = Date.now();
      sim.tick(now - lastTickAt);
      lastTickAt = now;
      hub.snapshot(SNAPSHOT_HZ);
      if (hub.clients.size > 0) worldDirty = true;
    }, 1000 / SNAPSHOT_HZ);
  }
  if (!autoSaveTimer) {
    autoSaveTimer = setInterval(() => {
      if (hub.clients.size > 0) void saveAll('자동 저장');
    }, 60_000);
  }
}

function stopLoops() {
  if (gameLoopTimer) { clearInterval(gameLoopTimer); gameLoopTimer = null; }
  if (autoSaveTimer) { clearInterval(autoSaveTimer); autoSaveTimer = null; }
}

function clearIdleSleepTimer() {
  if (idleSleepTimer) { clearTimeout(idleSleepTimer); idleSleepTimer = null; }
}

function scheduleIdleSleep() {
  clearIdleSleepTimer();
  if (hub.clients.size > 0 || powerState === 'sleeping') return;
  idleSleepTimer = setTimeout(() => {
    idleSleepTimer = null;
    if (hub.clients.size === 0 && powerState === 'ready') {
      void enterSleep();
    }
  }, IDLE_SLEEP_MS);
}

async function enterSleep() {
  if (powerState === 'sleeping' || hub.clients.size > 0) return;
  stopLoops();
  powerState = 'sleeping';
  sleepingSince = Date.now();
  if (worldDirty) {
    worldDirty = false;
    await storage.saveWorld({ time: sim.time }).catch(() => {});
  }
  const now = Date.now();
  for (const [k, v] of recent) if (now - v.at > RECENT_MS) recent.delete(k);
  console.log(`🌙 접속자 0명 (${Math.round(IDLE_SLEEP_MS / 1000)}초 경과) → 절전 슬립 모드 진입 (게임 루프 · Firestore 쓰기 정지)`);
}

function wakeServer(reason: string): Promise<void> {
  clearIdleSleepTimer();
  if (powerState === 'ready') {
    if (hub.clients.size === 0) scheduleIdleSleep();
    return Promise.resolve();
  }
  if (wakePromise) return wakePromise;
  const sleptSec = sleepingSince ? Math.round((Date.now() - sleepingSince) / 1000) : 0;
  powerState = 'waking';
  console.log(`☀️ 절전 슬립 해제 시작 (${reason}, 수면 ${sleptSec}초)`);
  wakePromise = (async () => {
    try {
      if (WAKE_WARMUP_MS > 0) await new Promise((r) => setTimeout(r, WAKE_WARMUP_MS));
      startLoops();
      powerState = 'ready';
      sleepingSince = null;
      console.log(`✨ 서버 기동 완료 — 정상 가동 중`);
      if (hub.clients.size === 0) scheduleIdleSleep();
    } finally {
      wakePromise = null;
    }
  })();
  return wakePromise;
}

// ── 저장 ─────────────────────────────────────────────
/** 방금 접속이 끊긴 플레이어의 최신 상태 (재접속 때 바로 이어서) */
const RECENT_MS = 10 * 60_000;
const recent = new Map<string, { data: SaveData; at: number }>();
setInterval(() => {
  if (powerState === 'sleeping' && recent.size === 0) return;
  const now = Date.now();
  for (const [k, v] of recent) if (now - v.at > RECENT_MS) recent.delete(k);
}, 60_000);

async function savePlayer(id: string) {
  const data = sim.exportSave(id);
  if (data && data.look) await storage.save(id, data).catch((e) => console.warn('저장 실패', id, (e as Error).message));
}
async function saveAll(why: string) {
  if (hub.clients.size === 0 && !worldDirty) return;
  await Promise.all([...hub.clients.keys()].map(savePlayer));
  await storage.saveWorld({ time: sim.time }).catch(() => {});
  worldDirty = false;
  if (hub.clients.size) console.log(`💾 ${hub.clients.size}명 저장 (${why})`);
}
/** 강퇴: 알림을 보내고 연결을 끊음 (닫힐 때 저장됨) */
function kick(uid: string, message: string) { const c = hub.clients.get(uid); if (!c) return; hub.send(c.conn, { t: 'error', message }); setTimeout(() => c.conn.close(), 100); }

// ── 접속 ─────────────────────────────────────────────
async function join(ws: Conn, m: Extract<C2S, { t: 'join' }>): Promise<Client | null> {
  let uid: string, gName: string, admin = false;
  try {
    if (m.token) {
      const u = await verifyIdToken(m.token, firebaseConfig.projectId);
      uid = u.uid; gName = u.name; admin = isAdminEmail(u.email, u.emailVerified);
    } else if (DEV_AUTH && m.dev) {
      const rawDev = String(m.dev);
      uid = `dev-${rawDev.replace(/[^a-zA-Z0-9가-힣_]/g, '').slice(0, 16)}`;
      gName = rawDev.replace(/^admin_?/i, '').slice(0, 10) || '트레이너';
      admin = ALLOW_DEV_ADMIN && /^admin/i.test(rawDev);
    }
    else throw new Error('구글 로그인이 필요해요');
  } catch (e) { hub.send(ws, { t: 'error', message: (e as Error).message }); ws.close(); return null; }
  const banMap = await storage.bans().catch(() => ({} as Record<string, { name: string; reason: string; at: number; until?: number }>));
  const banned = banMap[uid];
  if (banned) {
    if (banned.until && Date.now() >= banned.until) {
      await storage.unban(uid).catch(() => {});
    } else {
      const exp = formatBanUntil(banned.until);
      hub.send(ws, { t: 'error', message: `⛔ 이 계정은 접속이 금지되었습니다. [${exp}]${banned.reason ? ` (${banned.reason})` : ''}` });
      ws.close();
      return null;
    }
  }
  // 같은 계정이 다른 창에서 접속 중이면 이전 연결을 저장 후 종료
  const old = hub.clients.get(uid);
  // 멀티플레이 동시 접속 정원 제한 (기존 접속자의 재접속·스토리 모드는 제외)
  if (!old && m.mode !== 'story' && hub.clients.size >= MAX_PLAYERS) {
    hub.send(ws, { t: 'error', message: `서버 정원(${hub.clients.size}/${MAX_PLAYERS})이 가득 찼어요! 싱글플레이(스토리 모드)를 이용해 주세요.` });
    ws.close();
    return null;
  }
  if (old) { hub.send(old.conn, { t: 'error', message: '다른 곳에서 같은 계정으로 접속했어요.' }); old.conn.close(); await new Promise((r) => setTimeout(r, 150)); }
  // 방금 끊긴 계정이면 메모리에 남긴 최신 상태(끊기기 직전 위치)로 이어서 — 저장소 쓰기가 끝나기 전에 다시 붙어도 안전
  const fresh = recent.get(uid);
  recent.delete(uid);
  const save = fresh && Date.now() - fresh.at < RECENT_MS ? fresh.data : await storage.load(uid).catch(() => null);
  if (!ws.open) return null;
  // 스토리 모드 · 친구들만: 나만의 세계 (스토리 모드는 초대도 막힘)
  const worldId = m.mode === 'friends' || m.mode === 'story' ? uid : '';
  const p = sim.addPlayer(uid, save?.name || gName, save?.look ?? '', save, worldId);
  p.mode = m.mode === 'story' ? 'story' : 'multi';
  if (admin) sim.setAdminProfile(uid, true);
  const client: Client = { conn: ws, id: uid, lastMove: Date.now(), anim: 'idle', admin, lastReport: 0 };
  hub.clients.set(uid, client);
  hub.send(ws, { t: 'welcome', id: uid, you: p, snapshot: sim.snapshot(uid), roster: hub.roster(), storage: storage.kind, admin });
  // 결제는 끝났는데 접속이 끊겨 캐쉬를 못 받은 주문이 있으면 지금 지급
  void retryCapturedOrders(uid, sim, storage).catch(() => {});
  social.onJoin(uid);
  hub.rosterDirty = true;
  if (!worldId) hub.broadcast({ t: 'chat', from: 'server', name: '시스템', text: `${admin ? '[admin] ' : ''}${p.name}님이 접속했어요.` }, uid);
  console.log(`+ ${p.name} (${uid.slice(0, 8)}…)${admin ? ' 🛡관리자' : ''} ${save ? '불러옴' : '새 캐릭터'} · ${worldId ? '친구들만' : '모두와 함께'} — 현재 ${hub.clients.size}명`);
  return client;
}

// ── 메시지 처리 ──────────────────────────────────────
async function onMessage(client: Client, m: C2S) {
  const p = sim.players.get(client.id);
  if (!p) return;
  const ws = client.conn;
  switch (m.t) {
    case 'move': {
      // 좌표는 유한한 숫자만 (NaN · Infinity 로 위치 · 세이브를 깨뜨리는 패킷 차단)
      if (!Number.isFinite(m.x) || !Number.isFinite(m.y)) { hub.send(ws, { t: 'correct', x: p.x, y: p.y }); break; }
      const now = Date.now(), dt = Math.max(16, now - client.lastMove) / 1000;
      client.lastMove = now;
      const dist = Math.hypot(m.x - p.x, m.y - p.y);
      const speedCap = p.riding ? BIKE_MAX_SPEED : p.surfing ? Math.max(MAX_SPEED, 165) : MAX_SPEED;
      if (dist > speedCap * dt + 8 || !sim.canStand(p, m.x, m.y)) { hub.send(ws, { t: 'correct', x: p.x, y: p.y }); break; } // 서버 보정
      if (dist > 2) p.sleeping = false;
      p.x = m.x; p.y = m.y; p.dir = m.dir; client.anim = String(m.anim).slice(0, 16);
      break;
    }
    case 'action': {
      const r = sim.apply(client.id, m.action);
      hub.send(ws, { t: 'actionResult', reqId: m.reqId, ...r });
      // 저장 초기화 · 치트 수감 · 탈옥 완료는 즉시 저장소에 반영
      if ((m.action.kind === 'resetSave' || m.action.kind === 'cheatCaught' || m.action.kind === 'prisonEscape' || m.action.kind === 'yardDeliver' || m.action.kind === 'completeHomecoming' || m.action.kind === 'goodDeed' || m.action.kind === 'townStory') && r.ok) {
        const d = sim.exportSave(client.id);
        if (d) {
          recent.set(client.id, { data: d, at: Date.now() });
          await storage.save(client.id, d).catch(() => {});
        }
        if (m.action.kind === 'cheatCaught') {
          setTimeout(() => { if (ws.open) ws.close(); }, 1500);
        }
      }
      break;
    }
    case 'anim': hub.toRoom(sim.room(p), { t: 'anim', id: client.id, anim: String(m.anim).slice(0, 16), dir: m.dir }, client.id); break;
    case 'chat': {
      const text = String(m.text ?? '').trim().slice(0, 80);
      if (!text) break;
      if ((p.muteRemainingSec ?? 0) > 0) {
        hub.sendTo(client.id, { t: 'chat', from: 'server', name: '시스템', text: `🔇 채팅 금지 상태입니다! 남은 접속 시간: ${formatMuteRemaining(p.muteRemainingSec!)} (인게임 접속 중일 때만 시간이 흐릅니다)` });
        break;
      }
      // 채팅은 같은 세계 사람들에게만 (친구들만 모드는 그 세계 안에서만)
      for (const o of sim.players.values()) if (o.world === p.world || o.id === p.id) hub.sendTo(o.id, { t: 'chat', from: client.id, name: client.admin ? `[admin] ${p.name}` : p.name, text });
      break;
    }
    case 'report': {
      const now = Date.now();
      const text = String(m.text ?? '').trim().slice(0, REPORT_MAX_LEN);
      if (!text || now - client.lastReport < REPORT_COOLDOWN_MS) break;
      client.lastReport = now;
      const targetUid = typeof m.targetUid === 'string' && m.targetUid.trim() ? m.targetUid.trim().slice(0, 128) : undefined;
      const resolvedTargetName = targetUid ? (sim.players.get(targetUid)?.name ?? (typeof m.targetName === 'string' ? m.targetName.trim().slice(0, 24) : undefined)) : (typeof m.targetName === 'string' && m.targetName.trim() ? m.targetName.trim().slice(0, 24) : undefined);
      const report: BugReport = {
        id: `${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`,
        uid: client.id, name: p.name, text,
        where: `${MAP_NAMES[p.map] ?? p.map} (${Math.round(p.x / 16)},${Math.round(p.y / 16)}) · ${String(m.where ?? '').slice(0, 80)}`,
        at: now,
        kind: m.kind === 'user' || targetUid ? 'user' : 'bug',
        targetUid,
        targetName: resolvedTargetName,
      };
      await storage.addReport(report).catch(() => {});
      hub.send(ws, { t: 'reported' });
      hub.toAdmins({ t: 'adminReport', report });
      console.log(`🚨 신고 접수(${report.kind === 'user' ? '유저' : '버그'}): ${p.name}${resolvedTargetName ? ` → 대상:${resolvedTargetName}` : ''} — ${text.slice(0, 60)}`);
      break;
    }
    case 'admin': {
      // 관리자 확인은 접속할 때 서버가 토큰으로 정한 client.admin 만 믿음 (메시지 안의 어떤 값도 믿지 않음)
      if (!client.admin) {
        const op = (m.cmd as { op?: string } | undefined)?.op;
        if (op === 'gold' || op === 'grantCash' || op === 'give') {
          console.warn(`🚨 비인가 재화 치트 시도 적발 → 즉시 수감: ${p.name} (${client.id}) op=${op}`);
          sim.flagCheater(p, '비인가 재화 증가 치트 패킷 감지');
          const d = sim.exportSave(client.id);
          if (d) { recent.set(client.id, { data: d, at: Date.now() }); await storage.save(client.id, d).catch(() => {}); }
          setTimeout(() => { if (ws.open) ws.close(); }, 1500);
          break;
        }
        hub.send(ws, { t: 'adminResult', reqId: Number(m.reqId) || 0, ok: false, message: '권한 없음' }); console.warn(`⚠ 관리자 명령 시도 거부: ${p.name} (${client.id})`); break;
      }
      const r = await handleAdmin(client, m.cmd, sim, hub, storage, kick).catch((e) => ({ ok: false, message: (e as Error).message }));
      hub.send(ws, { t: 'adminResult', reqId: Number(m.reqId) || 0, ...r });
      break;
    }
    default:
      await social.handle(client.id, m);
      break;
  }
}

// ── HTTP 서버 (상태 확인용) + Socket.io ─────────────
const http = createServer((req, res) => {
  const origin = req.headers.origin;
  if (origin && (CLIENT_ORIGINS.length === 0 || CLIENT_ORIGINS.includes(origin) || origin.endsWith('.vercel.app'))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  } else if (!CLIENT_ORIGINS.length) {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Dev-User');
    res.writeHead(204); res.end(); return;
  }
  const reqUrl = req.url ?? '';
  if (reqUrl.startsWith('/api/account/')) {
    void (async () => {
      const sendJson = (code: number, obj: unknown) => {
        res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(obj));
      };
      try {
        const authHdr = String(req.headers.authorization ?? '');
        const token = authHdr.startsWith('Bearer ') ? authHdr.slice(7).trim() : '';
        if (!token) { sendJson(401, { ok: false, error: '구글 인증 토큰이 필요해요' }); return; }
        const u = await verifyIdToken(token, firebaseConfig.projectId);
        const uid = u.uid;
        if (reqUrl === '/api/account/save-summary' && req.method === 'GET') {
          const fresh = recent.get(uid);
          const save = fresh && Date.now() - fresh.at < RECENT_MS ? fresh.data : await storage.load(uid).catch(() => null);
          if (!save || !save.look) { sendJson(200, { ok: true, hasSave: false, email: u.email, accountName: u.name }); return; }
          const topLevel = (save.party ?? []).reduce((m, c) => Math.max(m, c.level ?? 1), 0);
          const savedMap = save.pos?.map ?? 'farm';
          sendJson(200, {
            ok: true, hasSave: true, email: u.email, accountName: u.name,
            summary: {
              name: save.name || u.name,
              map: savedMap,
              mapName: MAP_NAMES[savedMap] ?? savedMap,
              badges: (save.badges ?? []).length,
              gold: save.gold ?? 0,
              caught: (save.caught ?? []).length,
              partyCount: (save.party ?? []).length,
              topLevel,
              story: save.story ?? 0,
            },
          });
          return;
        }
        if (reqUrl === '/api/account/upload-guest' && req.method === 'POST') {
          const chunks: Buffer[] = [];
          let total = 0;
          for await (const ch of req) {
            total += (ch as Buffer).length;
            if (total > 512 * 1024) { sendJson(413, { ok: false, error: '저장 데이터가 너무 커요' }); return; }
            chunks.push(ch as Buffer);
          }
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { save?: SaveData };
          const save = body?.save;
          if (!save || typeof save !== 'object' || !save.look) { sendJson(400, { ok: false, error: '유효한 게스트 저장 데이터가 없어요' }); return; }
          // 기존 소켓이 열려 있으면 정리 후 덮어쓰기
          const old = hub.clients.get(uid);
          if (old) { hub.send(old.conn, { t: 'error', message: '계정 연동으로 진행상황이 갱신되었어요.' }); old.conn.close(); }
          recent.set(uid, { data: save, at: Date.now() });
          await storage.save(uid, save);
          sendJson(200, { ok: true });
          return;
        }
        sendJson(404, { ok: false, error: 'not-found' });
      } catch (e) {
        sendJson(401, { ok: false, error: (e as Error).message || '인증 실패' });
      }
    })();
    return;
  }
  if (reqUrl.startsWith('/api/shop/') || reqUrl.startsWith('/pg-')) {
    void handleShopHttp(req, res, sim, storage, {
      isAdminOnline: (uid) => !!hub.clients.get(uid)?.admin,
      loadOfflineSave: async (uid) => {
        const r = recent.get(uid);
        if (r && Date.now() - r.at < RECENT_MS) return r.data;
        return storage.load(uid).catch(() => null);
      },
      saveOfflineSave: async (uid, data) => {
        recent.set(uid, { data, at: Date.now() });
        await storage.save(uid, data);
      },
    });
    return;
  }
  // 서버 상태 확인 · 슬립 깨우기 API
  const urlPath = reqUrl.split('?')[0];
  const serverInfo = () => ({
    ok: true,
    state: powerState,
    online: hub.clients.size,
    maxPlayers: MAX_PLAYERS,
    sleepingSince,
    idleSleepMs: IDLE_SLEEP_MS,
    storage: storage.kind,
    servers: [
      { id: 'asia-1', name: '루미나 1서버 (아시아)', online: hub.clients.size, max: MAX_PLAYERS, state: powerState },
    ],
  });
  if (urlPath === '/api/servers' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(serverInfo()));
    return;
  }
  if (urlPath === '/wake' && (req.method === 'POST' || req.method === 'GET')) {
    const wasSleeping = powerState !== 'ready';
    if (powerState === 'sleeping') void wakeServer('http-wake');
    else if (powerState === 'ready' && hub.clients.size === 0) scheduleIdleSleep();
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ ...serverInfo(), wokeFromSleep: wasSleeping }));
    return;
  }
  if (urlPath === '/' || urlPath === '/health') {
    const wantsJson = reqUrl.includes('format=json') || String(req.headers.accept ?? '').includes('application/json');
    if (wantsJson) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(serverInfo()));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(`lumi-stella server ok · ${hub.clients.size}/${MAX_PLAYERS} online · ${powerState}`);
    return;
  }
  res.writeHead(404); res.end();
});
const io = new IOServer(http, {
  cors: {
    origin: (origin, callback) => {
      if (!origin || CLIENT_ORIGINS.length === 0 || CLIENT_ORIGINS.includes(origin) || origin.endsWith('.vercel.app')) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
    methods: ['GET', 'POST'],
    credentials: true,
  },

  transports: ['websocket', 'polling'],
  maxHttpBufferSize: 64 * 1024,
  // 다른 탭 · 앱에 잠깐 다녀와도(브라우저가 타이머를 늦춤) 끊지 않도록 넉넉히
  pingInterval: 25_000, pingTimeout: 60_000,
});
const C2S_TYPES = new Set([
  'join', 'move', 'action', 'anim', 'chat', 'report', 'admin',
  'friendReq', 'friendReply', 'friendRemove', 'friendsFetch',
  'tradeReq', 'tradeReply', 'tradeUpdate', 'tradeApprove', 'tradeCancel',
  'pvpReq', 'pvpReply', 'pvpAction',
  'lumiGiftReq', 'lumiGiftReply',
]);

io.on('connection', (socket: Socket) => {
  clearIdleSleepTimer();
  const conn: Conn = {
    get open() { return socket.connected; },
    send: (m) => { socket.emit(m.t, m); },
    close: () => { socket.disconnect(true); },
  };
  let client: Client | null = null;
  let joining = false;
  // 모든 패킷: 이벤트 이름과 내용의 t 가 같아야 함 (모르는 이벤트 · 잘못된 형식은 무시)
  socket.onAny(async (ev: string, m: C2S) => {
    if (!C2S_TYPES.has(ev) || !m || typeof m !== 'object' || m.t !== ev) return;
    try {
      if (!client) {
        if (m.t !== 'join' || joining) return;
        joining = true;
        if (powerState !== 'ready') await wakeServer('socket-join');
        client = await join(conn, m);
        if (!client) {
          joining = false;
          if (hub.clients.size === 0) scheduleIdleSleep();
        }
        return;
      }
      await onMessage(client, m);
    } catch (e) { console.warn('메시지 처리 오류', ev, (e as Error).message); }
  });
  socket.on('disconnect', () => {
    if (!client || hub.clients.get(client.id)?.conn !== conn) {
      if (hub.clients.size === 0) scheduleIdleSleep();
      return;
    }
    const id = client.id;
    const name = sim.players.get(id)?.name ?? id;
    social.onLeave(id);
    hub.clients.delete(id);
    const save = sim.removePlayer(id);
    if (save?.look) { recent.set(id, { data: save, at: Date.now() }); void storage.save(id, save).catch((e) => console.warn('저장 실패', (e as Error).message)); }
    hub.broadcast({ t: 'left', id });
    hub.rosterDirty = true;
    hub.broadcast({ t: 'chat', from: 'server', name: '시스템', text: `${name}님이 떠났어요.` });
    console.log(`- ${name} 퇴장 (저장됨) — 현재 ${hub.clients.size}명`);
    if (hub.clients.size === 0) scheduleIdleSleep();
  });
});
http.listen(PORT);

// ── 게임 루프: 시간 진행 + 같은 방 사람들 위치 + 접속자 목록 ──
startLoops();
scheduleIdleSleep();

const shutdown = async () => { console.log('\n서버 종료 — 저장 중...'); await saveAll('종료'); process.exit(0); };
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());

console.log(`✨ 루미 스텔라 서버 실행 중 — http://localhost:${PORT} (Socket.io)`);
console.log(`   허용 출처(CORS): ${CLIENT_ORIGINS.length ? CLIENT_ORIGINS.join(', ') : '모두 (CLIENT_ORIGIN 미설정)'}`);
console.log(`   저장소: ${storage.kind}${DEV_AUTH ? '  (DEV_AUTH: 토큰 없이 접속 허용 · 관리자 불가)' : ''}`);
console.log(`   맵: ${MAP_IDS.length}개 (${MAP_NAMES.town} 외)`);
