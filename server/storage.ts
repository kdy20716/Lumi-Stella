// 진행상황 저장소
//  - Firestore: server/serviceAccountKey.json (Firebase 콘솔 → 프로젝트 설정 → 서비스 계정 → 새 비공개 키) 이 있으면 사용
//  - 없으면 server/saves/*.json 로컬 파일 (키를 넣으면 다음 실행부터 Firestore)
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { SaveData, WorldTime } from '../shared/types';
import type { BugReport } from '../shared/protocol';

export type BanList = Record<string, { name: string; reason: string; at: number; until?: number }>;

export interface PersistedPendingCashOrder {
  orderId: string;
  /** 결제 수단: 없으면 예전 주문(PayPal) */
  provider?: 'paypal' | 'toss';
  /** PayPal 주문 번호 (토스 주문은 빈 문자열) */
  paypalOrderId: string;
  /** 토스페이먼츠 결제 키 (승인 후 저장) */
  paymentKey?: string;
  /** 토스 결제 방식: 없으면 카드 · 간편결제. VIRTUAL_ACCOUNT = 가상계좌(입금되면 자동 지급) */
  tossMethod?: 'CARD' | 'VIRTUAL_ACCOUNT';
  /** 가상계좌: 발급 완료, 입금 기다리는 중 */
  awaitingDeposit?: boolean;
  /** 가상계좌: 발급된 계좌 (유저에게 보여 줄 정보) */
  vbank?: { bankName: string; accountNumber: string; holder?: string; dueDate?: string };
  /** 가상계좌: 토스 웹훅이 진짜인지 맞춰 보는 값 (결제 승인 응답의 secret) */
  tossSecret?: string;
  /** 가상계좌: 마지막으로 토스에 입금 여부를 물어본 시각 */
  vbankCheckedAt?: number;
  uid: string;
  packId: string;
  orderName: string;
  currency: 'USD' | 'KRW';
  expectedValue: string;
  cashAmount: number;
  returnOrigin?: string;
  createdAt: number;
  /** PayPal 에서 돈이 실제로 빠져나간 뒤(capture 완료) 캐쉬 지급만 남은 주문: 절대 만료로 지우지 않고 지급될 때까지 재시도 */
  captured?: boolean;
  /** PayPal capture 번호 (환불 · 지불 거절 웹훅을 주문과 맞춰 봄) */
  paypalCaptureId?: string;
  capturedAt?: number;
}

export interface PersistedFinishedCashOrder {
  uid: string;
  status: 'paid' | 'failed';
  cashAmount: number;
  provider?: string;
  returnOrigin?: string;
  error?: string;
  updatedAt: number;
}

/** 지급이 끝난 PayPal 결제 장부: 환불 · 지불 거절(최대 180일 뒤에도 옴)이 오면 캐쉬를 회수하려고 오래 보관 */
export interface PaypalLedgerEntry {
  /** 없으면 PayPal (예전 장부). 토스 장부는 captureId 가 `toss:<paymentKey>` */
  provider?: 'paypal' | 'toss';
  captureId: string;
  orderId: string;
  paypalOrderId: string;
  uid: string;
  cashAmount: number;
  value: string;
  currency: string;
  at: number;
  /** 처리한 환불 · 지불 거절 번호 (웹훅이 다시 와도 한 번만 회수) */
  refundIds: string[];
  /** 지금까지 회수한 캐쉬 */
  revokedCash: number;
  /** 이미 써 버려서 회수하지 못한 캐쉬 */
  unrecoveredCash: number;
}

export interface CashOrderStoreData {
  pending: Record<string, PersistedPendingCashOrder>;
  finished: Record<string, PersistedFinishedCashOrder>;
  ledger?: Record<string, PaypalLedgerEntry>;
}

export interface Storage {
  readonly kind: string;
  load(uid: string): Promise<SaveData | null>;
  save(uid: string, data: SaveData): Promise<void>;
  loadWorld(): Promise<{ time: WorldTime } | null>;
  saveWorld(w: { time: WorldTime }): Promise<void>;
  // 관리 · 신고 · 결제 주문 영속화 (서버만 읽고 씀 — 클라이언트는 직접 접근 불가)
  bans(): Promise<BanList>;
  ban(uid: string, name: string, reason: string, until?: number): Promise<void>;
  unban(uid: string): Promise<void>;
  reports(): Promise<BugReport[]>;
  addReport(r: BugReport): Promise<void>;
  resolveReport(id: string): Promise<void>;
  loadCashOrders(): Promise<CashOrderStoreData>;
  saveCashOrders(data: CashOrderStoreData): Promise<void>;
  audit?(line: string): Promise<void>;
}

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const safe = (uid: string) => uid.replace(/[^a-zA-Z0-9_-]/g, '_');

class FileStorage implements Storage {
  // SAVE_DIR: 저장 폴더 (Oracle 서버: 배포 폴더 밖 /opt/lumi-stella-data/saves → 배포 · 재시작에도 유지됨)
  private dir = process.env.SAVE_DIR ? `${process.env.SAVE_DIR.replace(/[\\/]+$/, '')}/` : here('./saves/');
  readonly kind = process.env.SAVE_DIR ? `로컬 파일 (${process.env.SAVE_DIR})` : '로컬 파일 (server/saves)';
  constructor() { mkdirSync(this.dir, { recursive: true }); }
  async load(uid: string) { const f = `${this.dir}${safe(uid)}.json`; return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as SaveData) : null; }
  async save(uid: string, data: SaveData) { writeFileSync(`${this.dir}${safe(uid)}.json`, JSON.stringify(data)); }
  async loadWorld() { const f = `${this.dir}_world.json`; return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as { time: WorldTime }) : null; }
  async saveWorld(w: { time: WorldTime }) { writeFileSync(`${this.dir}_world.json`, JSON.stringify(w)); }
  private readJ<T>(name: string, def: T): T { const f = `${this.dir}${name}`; try { return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as T) : def; } catch { return def; } }
  private writeJ(name: string, v: unknown) { writeFileSync(`${this.dir}${name}`, JSON.stringify(v)); }
  async bans() { return this.readJ<BanList>('_bans.json', {}); }
  async ban(uid: string, name: string, reason: string, until?: number) { const b = await this.bans(); b[uid] = until ? { name, reason, at: Date.now(), until } : { name, reason, at: Date.now() }; this.writeJ('_bans.json', b); }
  async unban(uid: string) { const b = await this.bans(); delete b[uid]; this.writeJ('_bans.json', b); }
  async reports() { return this.readJ<BugReport[]>('_reports.json', []); }
  async addReport(r: BugReport) { const l = await this.reports(); l.push(r); this.writeJ('_reports.json', l.slice(-500)); }
  async resolveReport(id: string) { const l = await this.reports(); const r = l.find((x) => x.id === id); if (r) r.resolved = true; this.writeJ('_reports.json', l); }
  async loadCashOrders() { return this.readJ<CashOrderStoreData>('_cash_orders.json', { pending: {}, finished: {} }); }
  async saveCashOrders(data: CashOrderStoreData) { this.writeJ('_cash_orders.json', data); }
  async audit(line: string) { appendFileSync(`${this.dir}_admin.log`, `${new Date().toISOString()} ${line}\n`); }
}

interface DocRef { get(): Promise<{ exists: boolean; data(): Record<string, unknown> | undefined }>; set(d: Record<string, unknown>, o?: { merge: boolean }): Promise<unknown> }
interface Db { collection(name: string): { doc(id: string): DocRef; add?(d: Record<string, unknown>): Promise<unknown> } }

class FirestoreStorage implements Storage {
  readonly kind = 'Firebase Firestore';
  constructor(private db: Db) {}
  // Firestore 는 중첩 배열을 못 담아서 게임 데이터는 JSON 문자열로 저장 (+ 검색용 필드)
  async load(uid: string) { const s = await this.db.collection('players').doc(uid).get(); const d = s.exists ? s.data() : undefined; return d?.data ? (JSON.parse(String(d.data)) as SaveData) : null; }
  async save(uid: string, data: SaveData) { await this.db.collection('players').doc(uid).set({ data: JSON.stringify(data), name: data.name, look: data.look, gold: data.gold, updatedAt: new Date() }, { merge: true }); }
  async loadWorld() { const s = await this.db.collection('world').doc('state').get(); const d = s.exists ? s.data() : undefined; return d?.time ? { time: d.time as WorldTime } : null; }
  async saveWorld(w: { time: WorldTime }) { await this.db.collection('world').doc('state').set({ time: w.time, updatedAt: new Date() }, { merge: true }); }
  // 관리 데이터: admin 컬렉션 (Firestore 규칙에서 클라이언트 접근은 막혀 있음 — 서버의 서비스 계정만 씀)
  private async getJ<T>(doc: string, def: T): Promise<T> { const s = await this.db.collection('admin').doc(doc).get(); const d = s.exists ? s.data() : undefined; try { return d?.json ? (JSON.parse(String(d.json)) as T) : def; } catch { return def; } }
  private async setJ(doc: string, v: unknown) { await this.db.collection('admin').doc(doc).set({ json: JSON.stringify(v), updatedAt: new Date() }); }
  async bans() { return this.getJ<BanList>('bans', {}); }
  async ban(uid: string, name: string, reason: string, until?: number) { const b = await this.bans(); b[uid] = until ? { name, reason, at: Date.now(), until } : { name, reason, at: Date.now() }; await this.setJ('bans', b); }
  async unban(uid: string) { const b = await this.bans(); delete b[uid]; await this.setJ('bans', b); }
  async reports() { return this.getJ<BugReport[]>('reports', []); }
  async addReport(r: BugReport) { const l = await this.reports(); l.push(r); await this.setJ('reports', l.slice(-500)); }
  async resolveReport(id: string) { const l = await this.reports(); const r = l.find((x) => x.id === id); if (r) r.resolved = true; await this.setJ('reports', l); }
  async loadCashOrders() { return this.getJ<CashOrderStoreData>('cashOrders', { pending: {}, finished: {} }); }
  async saveCashOrders(data: CashOrderStoreData) { await this.setJ('cashOrders', data); }
}

export async function createStorage(): Promise<Storage> {
  const keyPath = process.env.FIREBASE_SERVICE_ACCOUNT ?? here('./serviceAccountKey.json');
  if (existsSync(keyPath)) {
    try {
      const { initializeApp, cert } = await import('firebase-admin/app');
      const { getFirestore } = await import('firebase-admin/firestore');
      const app = initializeApp({ credential: cert(JSON.parse(readFileSync(keyPath, 'utf8'))) });
      const db = getFirestore(app) as unknown as Db;
      // 실제 Firestore 데이터베이스((default)) 존재 여부 확인 — 미생성(5 NOT_FOUND) 시 로컬 파일로 안전 폴백
      await db.collection('world').doc('state').get();
      return new FirestoreStorage(db);
    } catch (e) {
      console.warn('⚠ Firestore 연결 실패 → 로컬 파일로 저장합니다:', (e as Error).message);
    }
  }
  return new FileStorage();
}
