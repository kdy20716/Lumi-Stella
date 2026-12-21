import { randomUUID, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  BM_ALL_TOTAL_KRW,
  BM_CASH_PACK_MAP,
  BM_CASH_PACKS,
  BM_PRODUCT_MAP,
  BM_PRODUCTS,
  formatCash,
  formatUsd,
  isBmUnlocked,
  remainingBmCostKrw,
  type BmCashPack,
  type BmProduct,
} from '../shared/bmShop';
import { firebaseConfig } from '../shared/firebaseConfig';
import { computeSaveSig } from '../shared/sim/antiCheat';
import type { FarmSimulation } from '../shared/sim/FarmSimulation';
import type { SaveData } from '../shared/types';
import { verifyIdToken } from './auth';
import { DEV_AUTH, PORT, isAdminEmail } from './config';
import type {
  PaypalLedgerEntry,
  PersistedFinishedCashOrder,
  PersistedPendingCashOrder,
  Storage,
} from './storage';

export type PgMode = 'paypal' | 'paypal-link' | 'unconfigured';

interface PayPalCfg {
  clientId: string;
  clientSecret: string;
  env: 'sandbox' | 'live';
  currency: 'USD' | 'KRW';
  apiBase: string;
  meUrl: string;
}

type PendingCashOrder = PersistedPendingCashOrder;
type CashOrderRecord = PersistedFinishedCashOrder;

interface Actor {
  uid: string;
  isAdmin: boolean;
}

export interface ShopHttpHooks {
  isAdminOnline?: (uid: string) => boolean;
  loadOfflineSave?: (uid: string) => Promise<SaveData | null>;
  saveOfflineSave?: (uid: string, data: SaveData) => Promise<void>;
}

const pendingCashOrders = new Map<string, PendingCashOrder>();
const finishedCashOrders = new Map<string, CashOrderRecord>();
/** 지급 끝난 PayPal 결제 (capture 번호 → 장부). 환불 · 지불 거절 웹훅용으로 200일 보관 */
const paypalLedger = new Map<string, PaypalLedgerEntry>();
const LEDGER_TTL_MS = 200 * 24 * 60 * 60_000;
const PENDING_ORDER_TTL_MS = 3 * 60 * 60_000;
const FINISHED_ORDER_TTL_MS = 24 * 60 * 60_000;
let tokenCache: { key: string; token: string; until: number } | null = null;
let ordersHydrated: Promise<void> | null = null;
/** 지금 처리 중인 주문 (PayPal 복귀 페이지가 두 번 열려도 동시에 두 번 처리하지 않게) */
const inFlight = new Set<string>();

async function ensureOrdersLoaded(storage: Storage): Promise<void> {
  ordersHydrated ??= storage
    .loadCashOrders()
    .then((data) => {
      for (const [k, v] of Object.entries(data?.pending ?? {})) {
        if (!pendingCashOrders.has(k)) pendingCashOrders.set(k, v);
      }
      for (const [k, v] of Object.entries(data?.finished ?? {})) {
        if (!finishedCashOrders.has(k)) finishedCashOrders.set(k, v);
      }
      for (const [k, v] of Object.entries(data?.ledger ?? {})) {
        if (!paypalLedger.has(k)) paypalLedger.set(k, v);
      }
      pruneOrders();
    })
    .catch((e) => {
      console.warn('⚠ 캐쉬 주문 목록 복원 실패:', (e as Error).message);
    });
  await ordersHydrated;
}

async function persistOrders(storage: Storage): Promise<void> {
  pruneOrders();
  await storage
    .saveCashOrders({
      pending: Object.fromEntries(pendingCashOrders),
      finished: Object.fromEntries(finishedCashOrders),
      ledger: Object.fromEntries(paypalLedger),
    })
    .catch((e) => {
      console.warn('⚠ 캐쉬 주문 목록 저장 실패:', (e as Error).message);
    });
}

/** 붙여 넣은 키처럼 보이는지 (빈칸 · 안내 문구는 무시) */
const looksLikeKey = (v: string) => v.length >= 20 && !/\s/.test(v);

function readPayPalConfig(): PayPalCfg {
  // PAYPAL_LIVE_CLIENT_ID / PAYPAL_LIVE_CLIENT_SECRET 둘 다 들어오면 자동으로 실결제(live) 전환.
  // 그 전까지는 기존 PAYPAL_CLIENT_ID / SECRET (+ PAYPAL_ENV) 그대로 사용
  const liveId = process.env.PAYPAL_LIVE_CLIENT_ID?.trim() ?? '';
  const liveSecret = process.env.PAYPAL_LIVE_CLIENT_SECRET?.trim() ?? '';
  const useLive = looksLikeKey(liveId) && looksLikeKey(liveSecret);
  const clientId = useLive ? liveId : process.env.PAYPAL_CLIENT_ID?.trim() ?? '';
  const clientSecret = useLive ? liveSecret : process.env.PAYPAL_CLIENT_SECRET?.trim() ?? '';
  const env = useLive || process.env.PAYPAL_ENV?.trim().toLowerCase() === 'live' ? 'live' : 'sandbox';
  const currency = process.env.PAYPAL_CURRENCY?.trim().toUpperCase() === 'KRW' ? 'KRW' : 'USD';
  const meUrl = process.env.PAYPAL_ME_URL?.trim() ?? '';
  const apiBase = env === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
  return { clientId, clientSecret, env, currency, apiBase, meUrl };
}

function isSafePayPalUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && /^([a-z0-9-]+\.)*paypal\.(com|me)$/i.test(u.hostname);
  } catch {
    return false;
  }
}

function directPackPayPalUrl(pack: BmCashPack, cfg: PayPalCfg): string | null {
  const perPackKey = `PAYPAL_LINK_${pack.id.toUpperCase()}`;
  const explicit = process.env[perPackKey]?.trim() ?? '';
  if (explicit && isSafePayPalUrl(explicit)) return explicit;
  if (cfg.meUrl && isSafePayPalUrl(cfg.meUrl)) {
    const base = cfg.meUrl.replace(/\/+$/, '');
    const amt = cfg.currency === 'KRW' ? `${pack.priceKrw}KRW` : `${pack.priceUsd.toFixed(2)}USD`;
    return `${base}/${amt}`;
  }
  return null;
}

export function pgMode(): PgMode {
  const cfg = readPayPalConfig();
  if (cfg.clientId && cfg.clientSecret) return 'paypal';
  if (BM_CASH_PACKS.some((pk) => !!directPackPayPalUrl(pk, cfg))) return 'paypal-link';
  return 'unconfigured';
}

const escHtml = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function sendHtml(res: ServerResponse, status: number, html: string) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const c of req) {
    const buf = Buffer.isBuffer(c) ? c : Buffer.from(c);
    total += buf.length;
    if (total > 16 * 1024) throw new Error('요청 본문이 너무 큽니다');
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

async function resolveActor(req: IncomingMessage, isAdminOnline?: (uid: string) => boolean): Promise<Actor> {
  const auth = String(req.headers.authorization ?? '');
  if (auth.startsWith('Bearer ')) {
    const u = await verifyIdToken(auth.slice(7).trim(), firebaseConfig.projectId);
    return {
      uid: u.uid,
      isAdmin: isAdminEmail(u.email, u.emailVerified) || (isAdminOnline?.(u.uid) ?? false),
    };
  }
  let dev = String(req.headers['x-dev-user'] ?? '').trim();
  try { dev = decodeURIComponent(dev); } catch { /* 잘못된 인코딩 무시 */ }
  // DEV_AUTH 테스트 계정은 절대 관리자 권한을 가질 수 없음
  if (DEV_AUTH && dev) return { uid: `dev-${dev.replace(/[^a-zA-Z0-9가-힣]/g, '').slice(0, 12)}`, isAdmin: false };
  throw new Error('구글 로그인이 필요합니다');
}

function pruneOrders(now = Date.now()): boolean {
  let changed = false;
  for (const [k, v] of pendingCashOrders) {
    // 결제(capture)는 끝났는데 아직 캐쉬를 못 준 주문은 지급될 때까지 보관
    const ttl = v.awaitingDeposit ? VBANK_ORDER_TTL_MS : PENDING_ORDER_TTL_MS;
    if (!v.captured && now - v.createdAt > ttl) {
      pendingCashOrders.delete(k);
      changed = true;
    }
  }
  for (const [k, v] of finishedCashOrders) {
    if (now - v.updatedAt > FINISHED_ORDER_TTL_MS) {
      finishedCashOrders.delete(k);
      changed = true;
    }
  }
  for (const [k, v] of paypalLedger) {
    if (now - v.at > LEDGER_TTL_MS) {
      paypalLedger.delete(k);
      changed = true;
    }
  }
  return changed;
}

function publicOrigin(req: IncomingMessage): string {
  const proto = String(req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim() || 'http';
  const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '').split(',')[0].trim() || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function isOwnedOrPending(
  p: { ownedThemes?: string[]; ownedOutfits?: string[]; ownedLumiCoords?: string[]; ownedBubbles?: string[]; mailItems?: { productId: string }[] },
  productId: string,
): boolean {
  if (BM_PRODUCT_MAP[productId]?.repeatable) return false;
  return (
    (p.ownedThemes?.includes(productId) ?? false) ||
    (p.ownedOutfits?.includes(productId) ?? false) ||
    (p.ownedLumiCoords?.includes(productId) ?? false) ||
    (p.ownedBubbles?.includes(productId) ?? false) ||
    (p.mailItems?.some((g) => g.productId === productId && !(g as { claimed?: boolean }).claimed) ?? false)
  );
}

/** PayPal OAuth2 Access Token 발급 (서버 메모리에 만료 전까지 캐시) */
async function fetchPayPalToken(cfg: PayPalCfg): Promise<string> {
  const key = `${cfg.env}:${cfg.clientId}`;
  if (tokenCache && tokenCache.key === key && Date.now() < tokenCache.until) return tokenCache.token;
  const cred = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString('base64');
  const res = await fetch(`${cfg.apiBase}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${cred}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  const data = (await res.json()) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!res.ok || !data.access_token) {
    throw new Error(`PayPal 인증 실패: ${data.error_description ?? res.statusText}`);
  }
  tokenCache = {
    key,
    token: data.access_token,
    until: Date.now() + Math.max(60, (data.expires_in ?? 300) - 30) * 1000,
  };
  return data.access_token;
}

/** PayPal REST Orders v2 주문 생성 → 실제 PayPal checkoutnow 승인 링크 반환 */
async function createPayPalOrder(
  cfg: PayPalCfg,
  orderId: string,
  pack: BmCashPack,
  uid: string,
  origin: string,
): Promise<{ paypalOrderId: string; approveUrl: string; expectedValue: string }> {
  const token = await fetchPayPalToken(cfg);
  const expectedValue = cfg.currency === 'KRW' ? String(Math.round(pack.priceKrw)) : pack.priceUsd.toFixed(2);
  const res = await fetch(`${cfg.apiBase}/v2/checkout/orders`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      // 같은 주문을 재시도해도 PayPal 주문이 두 번 생기지 않게 (멱등 키)
      'PayPal-Request-Id': `create-${orderId}`,
    },
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [
        {
          reference_id: pack.id,
          custom_id: `${orderId}|${uid}`,
          description: `${pack.name} (+${pack.totalCash.toLocaleString('en-US')} Starlight Cash)`,
          amount: {
            currency_code: cfg.currency,
            value: expectedValue,
          },
        },
      ],
      application_context: {
        brand_name: 'Lumi Stella',
        shipping_preference: 'NO_SHIPPING',
        user_action: 'PAY_NOW',
        return_url: `${origin}/pg-success?orderId=${encodeURIComponent(orderId)}`,
        cancel_url: `${origin}/pg-fail?orderId=${encodeURIComponent(orderId)}`,
      },
    }),
  });
  const data = (await res.json()) as {
    id?: string;
    links?: { href: string; rel: string }[];
    message?: string;
    details?: { issue?: string; description?: string }[];
  };
  const approve = data.links?.find((l) => l.rel === 'approve' || l.rel === 'payer-action')?.href;
  if (!res.ok || !data.id || !approve || !isSafePayPalUrl(approve)) {
    const detail = data.details?.[0]?.description ?? data.message ?? res.statusText;
    throw new Error(`PayPal 결제 링크 생성 실패: ${detail}`);
  }
  return { paypalOrderId: data.id, approveUrl: approve, expectedValue };
}

type PayPalOrderBody = {
  status?: string;
  message?: string;
  details?: { issue?: string; description?: string }[];
  purchase_units?: { payments?: { captures?: { id?: string; status?: string; amount?: { currency_code?: string; value?: string } }[] } }[];
};

/** 주문 결과에서 완료된 capture 가 우리 주문 금액 · 통화와 정확히 같은지 확인 */
function assertCapturedAmount(data: PayPalOrderBody, order: PendingCashOrder): string | undefined {
  const cap = data.purchase_units?.[0]?.payments?.captures?.find((c) => c.status === 'COMPLETED');
  if (
    !cap ||
    cap.amount?.currency_code !== order.currency ||
    Math.abs(Number(cap.amount?.value) - Number(order.expectedValue)) > 0.001
  ) {
    throw new Error('PayPal 결제 금액/통화가 주문과 일치하지 않습니다');
  }
  return cap.id;
}

/** PayPal 결제 승인 후 서버 최종 Capture 및 금액 검증 */
async function capturePayPalOrder(cfg: PayPalCfg, order: PendingCashOrder): Promise<void> {
  const token = await fetchPayPalToken(cfg);
  const res = await fetch(`${cfg.apiBase}/v2/checkout/orders/${encodeURIComponent(order.paypalOrderId)}/capture`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      // 응답을 못 받고 다시 보내도 PayPal 이 두 번 결제하지 않고 첫 결과를 돌려줌 (멱등 키)
      'PayPal-Request-Id': `capture-${order.orderId}`,
    },
    body: '{}',
  });
  const data = (await res.json().catch(() => ({}))) as PayPalOrderBody;
  if (res.ok && data.status === 'COMPLETED') {
    order.paypalCaptureId = assertCapturedAmount(data, order) ?? order.paypalCaptureId;
    return;
  }
  // 이미 승인된 주문(새로고침 · 중복 복귀 · 서버 재시작 후 재시도): 주문을 다시 조회해 완료 여부 · 금액만 확인
  if (data.details?.some((d) => d.issue === 'ORDER_ALREADY_CAPTURED')) {
    const g = await fetch(`${cfg.apiBase}/v2/checkout/orders/${encodeURIComponent(order.paypalOrderId)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const got = (await g.json().catch(() => ({}))) as PayPalOrderBody;
    if (g.ok && got.status === 'COMPLETED') {
      order.paypalCaptureId = assertCapturedAmount(got, order) ?? order.paypalCaptureId;
      return;
    }
  }
  throw new Error(`PayPal 결제 승인 실패: ${data.details?.[0]?.description ?? data.message ?? data.status ?? res.statusText}`);
}

// ── 토스페이먼츠 (국내 카드 · 간편결제) ───────────────────────────────────
interface TossCfg {
  clientKey: string;
  secretKey: string;
  env: 'test' | 'live';
  apiBase: string;
}

function readTossConfig(): TossCfg {
  const clientKey = process.env.TOSS_CLIENT_KEY?.trim() ?? '';
  const secretKey = process.env.TOSS_SECRET_KEY?.trim() ?? '';
  const env = clientKey.startsWith('live_') ? 'live' : 'test';
  const apiBase = (process.env.TOSS_API_BASE?.trim() || 'https://api.tosspayments.com').replace(/\/+$/, '');
  return { clientKey, secretKey, env, apiBase };
}

/** 클라이언트 키 · 시크릿 키가 모두 있고, 브라우저로 나가는 키가 시크릿 키가 아닐 때만 사용 */
export function tossEnabled(cfg = readTossConfig()): boolean {
  return !!cfg.clientKey && !!cfg.secretKey && /_ck_/.test(cfg.clientKey) && !/_sk_/.test(cfg.clientKey);
}

/**
 * 일반 유저도 토스로 결제할 수 있는지: 실제 돈이 오가는 live 키일 때만.
 * 테스트 키로는 돈 없이 캐쉬가 지급되므로 운영자 점검용으로만 열어 둠 (일반 유저에게는 '준비 중').
 */
export function tossOpenToAll(cfg = readTossConfig()): boolean {
  return tossEnabled(cfg) && cfg.env === 'live';
}

/** 토스 카드 · 간편결제: 지금은 꺼 둠 (TOSS_CARD_ENABLED=1 이면 다시 켜짐). 가상계좌만 사용 */
export function tossCardEnabled(): boolean {
  return process.env.TOSS_CARD_ENABLED?.trim() === '1';
}

type TossPaymentBody = {
  status?: string;
  orderId?: string;
  totalAmount?: number;
  currency?: string;
  code?: string;
  message?: string;
  /** 가상계좌 웹훅 검증용 값 */
  secret?: string;
  paymentKey?: string;
  /** 취소 · 부분 취소 내역 (거래마다 transactionKey 가 다름) */
  cancels?: { cancelAmount?: number; transactionKey?: string; cancelStatus?: string; cancelReason?: string }[] | null;
  virtualAccount?: { accountNumber?: string; bankCode?: string; bank?: string; customerName?: string; dueDate?: string; expired?: boolean } | null;
};

/** 가상계좌 유효 시간 (발급 후 이 시간 안에 입금해야 함) */
const VBANK_VALID_HOURS = 24;
/** 가상계좌 주문 보관 기간 (입금 기한 + 여유) */
const VBANK_ORDER_TTL_MS = 2 * 24 * 60 * 60_000;
/** 가상계좌 입금 대기 주문: 1인 최대 건수 */
const VBANK_MAX_PENDING_PER_USER = 3;
/** 상태 조회 때 토스에 직접 입금 여부를 물어보는 간격 (웹훅이 늦거나 빠졌을 때 대비) */
const VBANK_POLL_MS = 15_000;

/** 토스 은행 코드 → 이름 (모르는 코드는 코드 그대로 보여 줌) */
const TOSS_BANKS: Record<string, string> = {
  '02': 'KDB산업', '03': 'IBK기업', '04': 'KB국민', '06': 'KB국민', '07': 'Sh수협', '11': 'NH농협', '12': '단위농협',
  '20': '우리', '23': 'SC제일', '27': '씨티', '31': 'iM뱅크(대구)', '32': '부산', '34': '광주', '35': '제주', '37': '전북',
  '39': '경남', '45': '새마을금고', '48': '신협', '50': '저축은행', '64': '산림조합', '71': '우체국', '81': '하나',
  '88': '신한', '89': '케이뱅크', '90': '카카오뱅크', '92': '토스뱅크',
};

function vbankInfoOf(data: TossPaymentBody): PendingCashOrder['vbank'] | undefined {
  const va = data.virtualAccount;
  if (!va?.accountNumber) return undefined;
  const code = String(va.bankCode ?? '');
  return {
    bankName: va.bank || TOSS_BANKS[code] || (code ? `은행코드 ${code}` : '은행'),
    accountNumber: String(va.accountNumber),
    holder: va.customerName ? String(va.customerName) : undefined,
    dueDate: va.dueDate ? String(va.dueDate) : undefined,
  };
}

function sameSecret(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function tossAuthHeader(cfg: TossCfg): string {
  return `Basic ${Buffer.from(`${cfg.secretKey}:`).toString('base64')}`;
}

/** 토스 결제 조회 */
async function getTossPayment(cfg: TossCfg, paymentKey: string): Promise<TossPaymentBody | null> {
  const g = await fetch(`${cfg.apiBase}/v1/payments/${encodeURIComponent(paymentKey)}`, { headers: { Authorization: tossAuthHeader(cfg) } });
  if (!g.ok) return null;
  return (await g.json().catch(() => ({}))) as TossPaymentBody;
}

/** 토스 결제 결과가 우리 주문(주문번호 · 금액 · 통화)과 정확히 같은지 확인 */
function assertTossPayment(data: TossPaymentBody, order: PendingCashOrder, okStatuses: readonly string[] = ['DONE']) {
  if (
    !okStatuses.includes(String(data.status)) ||
    data.orderId !== order.orderId ||
    Number(data.totalAmount) !== Number(order.expectedValue) ||
    (data.currency && data.currency !== 'KRW')
  ) {
    throw new Error('토스페이먼츠 결제 금액/주문이 일치하지 않습니다');
  }
}

/** 토스 결제 최종 승인 (서버에서 정한 금액으로 승인하고, 결과도 다시 검증) */
async function confirmTossPayment(
  cfg: TossCfg,
  order: PendingCashOrder,
  paymentKey: string,
  okStatuses: readonly string[] = ['DONE'],
): Promise<TossPaymentBody> {
  const auth = tossAuthHeader(cfg);
  const res = await fetch(`${cfg.apiBase}/v1/payments/confirm`, {
    method: 'POST',
    headers: {
      Authorization: auth,
      'Content-Type': 'application/json',
      // 응답을 못 받고 다시 보내도 한 번만 승인되게 (멱등 키)
      'Idempotency-Key': `confirm-${order.orderId}`,
    },
    body: JSON.stringify({ paymentKey, orderId: order.orderId, amount: Number(order.expectedValue) }),
  });
  const data = (await res.json().catch(() => ({}))) as TossPaymentBody;
  if (res.ok) {
    assertTossPayment(data, order, okStatuses);
    return data;
  }
  // 이미 승인된 결제(새로고침 · 중복 복귀): 결제를 다시 조회해 완료 여부 · 금액만 확인
  if (data.code === 'ALREADY_PROCESSED_PAYMENT') {
    const g = await fetch(`${cfg.apiBase}/v1/payments/${encodeURIComponent(paymentKey)}`, { headers: { Authorization: auth } });
    const got = (await g.json().catch(() => ({}))) as TossPaymentBody;
    if (g.ok) {
      assertTossPayment(got, order, okStatuses);
      return got;
    }
  }
  throw new Error(`토스페이먼츠 결제 승인 실패: ${data.message ?? data.code ?? res.statusText}`);
}

function orderProviderLabel(order: { provider?: string }): string {
  return order.provider === 'toss' ? `toss:${readTossConfig().env}` : `paypal:${readPayPalConfig().env}`;
}

/** 토스 결제창을 띄우는 페이지 (게임이 미리 열어 둔 창에서 열림) */
function renderTossCheckoutHtml(cfg: TossCfg, order: PendingCashOrder, origin: string): string {
  const vbank = order.tossMethod === 'VIRTUAL_ACCOUNT';
  const base = {
    amount: { currency: 'KRW', value: Number(order.expectedValue) },
    orderId: order.orderId,
    orderName: order.orderName,
    successUrl: `${origin}/pg-toss-success`,
    failUrl: `${origin}/pg-toss-fail?orderId=${encodeURIComponent(order.orderId)}`,
  };
  const req = vbank
    ? { ...base, method: 'VIRTUAL_ACCOUNT', virtualAccount: { validHours: VBANK_VALID_HOURS, cashReceipt: { type: '소득공제' }, useEscrow: false } }
    : { ...base, method: 'CARD', card: { useEscrow: false, flowMode: 'DEFAULT', useCardPoint: false, useAppCardOnly: false } };
  // <script> 안에 넣는 JSON: '<' 를 이스케이프해 태그 탈출 방지
  const js = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>토스페이먼츠 결제</title>
  <script src="https://js.tosspayments.com/v2/standard"></script>
  <style>
    body { margin: 0; min-height: 100vh; background: #f2f4f6; font-family: -apple-system, BlinkMacSystemFont, "Pretendard", sans-serif; display: flex; align-items: center; justify-content: center; padding: 20px; color: #191f28; }
    .card { width: 100%; max-width: 380px; background: #fff; border-radius: 20px; padding: 28px 24px; text-align: center; box-shadow: 0 12px 32px rgba(0, 27, 55, .1); }
    h1 { font-size: 20px; margin: 0 0 6px; }
    .amt { font-size: 26px; font-weight: 800; color: #3182f6; margin: 10px 0 18px; }
    p { font-size: 13px; color: #4e5968; margin: 0 0 16px; line-height: 1.5; }
    button { width: 100%; border: 0; border-radius: 12px; padding: 14px; background: #3182f6; color: #fff; font-size: 15px; font-weight: 700; cursor: pointer; }
    #err { color: #d8473b; font-size: 12px; margin-top: 10px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${escHtml(order.orderName)}</h1>
    <div class="amt">₩${escHtml(Number(order.expectedValue).toLocaleString('ko-KR'))}</div>
    <p>${vbank ? '나만의 입금 계좌(가상계좌)를 받아요. 그 계좌로 입금하면 <b>바로 자동으로</b> 캐쉬가 충전돼요.' : '카드 · 간편결제(토스페이 · 카카오페이 · 네이버페이 등)로 결제할 수 있어요.'}${cfg.env === 'test' ? '<br><b>테스트 결제</b>라 실제로 돈이 나가지 않아요.' : ''}</p>
    <button id="pay" type="button">${vbank ? '입금 계좌 받기' : '결제하기'}</button>
    <div id="err"></div>
  </div>
  <script>
    var req = ${js(req)};
    var payment = TossPayments(${js(cfg.clientKey)}).payment({ customerKey: TossPayments.ANONYMOUS });
    function pay() {
      document.getElementById('err').textContent = '';
      payment.requestPayment(req).catch(function (e) {
        // 결제창에서 취소: 실패 복귀 주소로 보내 서버가 주문을 취소 처리하고 게임에 알리게 함
        if (e && e.code === 'USER_CANCEL') { location.href = req.failUrl + '&code=PAY_PROCESS_CANCELED'; return; }
        document.getElementById('err').textContent = (e && e.message) || '결제창을 열 수 없어요. 다시 시도해 주세요.';
      });
    }
    document.getElementById('pay').addEventListener('click', pay);
    pay();
  </script>
</body>
</html>`;
}

/**
 * 결제(capture)가 끝난 주문의 캐쉬를 지급하고 완료 목록으로 옮김.
 * 접속 중이면 바로, 아니면 저장 데이터에 직접 지급. 같은 orderId 는 두 번 지급되지 않음(cashOrders 로 중복 방지).
 * 지급에 실패하면 주문을 지우지 않고 남겨서 다음 접속 · 상태 조회 때 다시 시도.
 */
async function fulfillCapturedOrder(
  order: PendingCashOrder,
  sim: FarmSimulation,
  storage: Storage,
  loadOfflineSave: (uid: string) => Promise<SaveData | null>,
  saveOfflineSave: (uid: string, data: SaveData) => Promise<void>,
): Promise<number> {
  const provider = orderProviderLabel(order);
  let newBalance = order.cashAmount;
  const onlineP = sim.players.get(order.uid);
  if (onlineP) {
    const cr = sim.creditCashOrder(order.uid, order.orderId, order.cashAmount, provider);
    if (!cr.ok) throw new Error('캐쉬 지급 실패');
    newBalance = onlineP.cash ?? order.cashAmount;
    const save = sim.exportSave(order.uid);
    if (save) await saveOfflineSave(order.uid, save);
  } else {
    // 모바일/별도 탭 결제 중 소켓이 끊긴 경우: 오프라인 세이브에 직접 안전 지급
    const saved = await loadOfflineSave(order.uid);
    if (!saved) throw new Error('캐릭터 저장 데이터를 찾을 수 없습니다');
    const orders = (saved.cashOrders ??= []);
    if (!orders.includes(order.orderId)) {
      orders.push(order.orderId);
      saved.cash = Math.max(0, Math.round((saved.cash ?? 0) + order.cashAmount));
      saved.saveSig = computeSaveSig({
        gold: saved.gold,
        cash: saved.cash,
        jailed: !!saved.jailed,
        muteRemainingSec: saved.muteRemainingSec ?? 0,
      });
      await saveOfflineSave(order.uid, saved);
    }
    newBalance = saved.cash ?? order.cashAmount;
  }
  pendingCashOrders.delete(order.orderId);
  finishedCashOrders.set(order.orderId, {
    uid: order.uid, status: 'paid', cashAmount: order.cashAmount, provider, returnOrigin: order.returnOrigin, updatedAt: Date.now(),
  });
  if (order.paypalCaptureId && !paypalLedger.has(order.paypalCaptureId)) {
    paypalLedger.set(order.paypalCaptureId, {
      captureId: order.paypalCaptureId, orderId: order.orderId, paypalOrderId: order.paypalOrderId, uid: order.uid,
      cashAmount: order.cashAmount, value: order.expectedValue, currency: order.currency, at: Date.now(),
      refundIds: [], revokedCash: 0, unrecoveredCash: 0,
    });
  }
  // 토스도 같은 장부에 남겨, 결제 취소 · 환불 웹훅이 오면 캐쉬를 회수할 수 있게 함
  const tossKey = order.provider === 'toss' && order.paymentKey ? tossLedgerKey(order.paymentKey) : '';
  if (tossKey && !paypalLedger.has(tossKey)) {
    paypalLedger.set(tossKey, {
      provider: 'toss', captureId: tossKey, orderId: order.orderId, paypalOrderId: '', uid: order.uid,
      cashAmount: order.cashAmount, value: order.expectedValue, currency: 'KRW', at: Date.now(),
      refundIds: [], revokedCash: 0, unrecoveredCash: 0,
    });
  }
  await persistOrders(storage);
  return newBalance;
}

const tossLedgerKey = (paymentKey: string) => `toss:${paymentKey}`;

/**
 * 장부에 있는 결제의 환불 · 취소 한 건을 반영: 남은 캐쉬 안에서 회수하고, 같은 eventKey 는 한 번만 처리.
 * ratio = 환불 금액 / 결제 금액 (전액이면 1)
 */
async function applyLedgerRefund(
  led: PaypalLedgerEntry, eventKey: string, ratio: number, reason: string, tag: string,
  sim: FarmSimulation, storage: Storage,
  loadOfflineSave: (uid: string) => Promise<SaveData | null>,
  saveOfflineSave: (uid: string, data: SaveData) => Promise<void>,
): Promise<void> {
  if (led.refundIds.includes(eventKey)) return;
  const left = Math.max(0, led.cashAmount - led.revokedCash - led.unrecoveredCash);
  const r = Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 1;
  const want = Math.min(left, Math.round(led.cashAmount * r));
  const got = await revokeCash(led.uid, want, reason, sim, loadOfflineSave, saveOfflineSave);
  led.refundIds.push(eventKey);
  led.revokedCash += got.revoked;
  led.unrecoveredCash += got.shortfall;
  await persistOrders(storage);
  const line = `${reason} · 주문 ${led.orderId} · 회수 ${got.revoked} 캐쉬${got.shortfall ? ` · 이미 써서 못 회수 ${got.shortfall} 캐쉬` : ''}`;
  console.log(`💳 ${line} (${led.uid})`);
  await storage.audit?.(`[${tag}] ${line} uid=${led.uid}`);
  // 이미 써 버린 캐쉬가 있으면 운영자 신고함에 남김 (관리자 탭에서 확인)
  if (got.shortfall > 0) {
    await storage.addReport({ id: `pay-${eventKey}`, uid: led.uid, name: '결제 알림', text: `${line}. 해당 유저 확인이 필요해요.`, where: tag, at: Date.now() }).catch(() => {});
  }
}

/** 환불 · 지불 거절: 접속 중이면 바로, 아니면 세이브에서 캐쉬 회수 (보유 캐쉬까지만) */
async function revokeCash(
  uid: string, amount: number, reason: string, sim: FarmSimulation,
  loadOfflineSave: (uid: string) => Promise<SaveData | null>,
  saveOfflineSave: (uid: string, data: SaveData) => Promise<void>,
): Promise<{ revoked: number; shortfall: number }> {
  const want = Math.max(0, Math.round(amount));
  if (sim.players.has(uid)) {
    const r = sim.revokeCash(uid, want, reason) ?? { revoked: 0, shortfall: want };
    const save = sim.exportSave(uid);
    if (save) await saveOfflineSave(uid, save);
    return r;
  }
  const saved = await loadOfflineSave(uid);
  if (!saved) return { revoked: 0, shortfall: want };
  const revoked = Math.min(want, Math.max(0, saved.cash ?? 0));
  saved.cash = Math.max(0, (saved.cash ?? 0) - revoked);
  saved.saveSig = computeSaveSig({ gold: saved.gold, cash: saved.cash, jailed: !!saved.jailed, muteRemainingSec: saved.muteRemainingSec ?? 0 });
  await saveOfflineSave(uid, saved);
  return { revoked, shortfall: want - revoked };
}

// ── PayPal 웹훅 ─────────────────────────────────────────────────────────────
// PayPal 개발자 대시보드 > 앱 > Webhooks 에 `<서버 주소>/api/shop/paypal-webhook` 을 등록하고
// 이벤트 PAYMENT.CAPTURE.COMPLETED · PAYMENT.CAPTURE.REFUNDED · PAYMENT.CAPTURE.REVERSED 를 고른 뒤,
// 발급된 Webhook ID 를 서버 환경변수 PAYPAL_WEBHOOK_ID 에 넣으면 켜짐 (없으면 모든 알림을 무시)
interface PayPalWebhookEvent {
  id?: string;
  event_type?: string;
  resource?: {
    id?: string;
    status?: string;
    amount?: { value?: string; currency_code?: string };
    links?: { rel?: string; href?: string }[];
    supplementary_data?: { related_ids?: { order_id?: string } };
  };
}

async function readRawBody(req: IncomingMessage, limit: number): Promise<string> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const c of req) {
    const buf = Buffer.isBuffer(c) ? c : Buffer.from(c);
    total += buf.length;
    if (total > limit) throw new Error('요청 본문이 너무 큽니다');
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/** PayPal 에 이 알림이 진짜인지 물어봄 (서명 · 인증서 · 웹훅 ID) */
async function verifyPayPalWebhook(cfg: PayPalCfg, webhookId: string, req: IncomingMessage, event: unknown): Promise<boolean> {
  const h = (k: string) => String(req.headers[k] ?? '');
  const need = ['paypal-auth-algo', 'paypal-cert-url', 'paypal-transmission-id', 'paypal-transmission-sig', 'paypal-transmission-time'];
  if (need.some((k) => !h(k))) return false;
  const token = await fetchPayPalToken(cfg);
  const res = await fetch(`${cfg.apiBase}/v1/notifications/verify-webhook-signature`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      auth_algo: h('paypal-auth-algo'),
      cert_url: h('paypal-cert-url'),
      transmission_id: h('paypal-transmission-id'),
      transmission_sig: h('paypal-transmission-sig'),
      transmission_time: h('paypal-transmission-time'),
      webhook_id: webhookId,
      webhook_event: event,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as { verification_status?: string };
  return res.ok && data.verification_status === 'SUCCESS';
}

/** 환불 알림의 capture 번호: links 의 rel=up (…/captures/<id>) */
const captureIdOfRefund = (r: PayPalWebhookEvent['resource']) => {
  const up = r?.links?.find((l) => l.rel === 'up')?.href ?? '';
  return /\/captures\/([^/?#]+)/.exec(up)?.[1] ?? '';
};

/** 돈은 빠져나갔는데 캐쉬를 아직 못 받은 주문을 다시 지급 (접속 시 · 상태 조회 시 호출) */
export async function retryCapturedOrders(uid: string, sim: FarmSimulation, storage: Storage): Promise<void> {
  await ensureOrdersLoaded(storage);
  for (const order of [...pendingCashOrders.values()]) {
    if (order.uid !== uid || !order.captured || inFlight.has(order.orderId)) continue;
    inFlight.add(order.orderId);
    try {
      await fulfillCapturedOrder(order, sim, storage, (u) => storage.load(u), (u, d) => storage.save(u, d));
    } catch (e) {
      console.warn(`⚠ 결제 완료 주문 ${order.orderId} 캐쉬 재지급 실패:`, (e as Error).message);
    } finally {
      inFlight.delete(order.orderId);
    }
  }
}

function safeClientOrigin(req: IncomingMessage): string | undefined {
  const raw = String(req.headers.origin ?? req.headers.referer ?? '').trim();
  if (!raw) return undefined;
  try {
    const u = new URL(raw);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.origin : undefined;
  } catch {
    return undefined;
  }
}

function renderPgResultHtml(opts: {
  ok: boolean;
  title: string;
  subtitle: string;
  orderId?: string;
  cashAdded?: number;
  newBalance?: number;
  returnOrigin?: string;
  /** 처리 중 · 지급 지연: 게임 창에 성공/실패를 알리지 않음 (게임은 상태 조회로 계속 기다림) */
  pending?: boolean;
}): string {
  const payload = JSON.stringify({
    type: 'lumi-pg-done',
    ok: opts.ok,
    orderId: opts.orderId ?? '',
    cashAmount: opts.cashAdded ?? 0,
    cash: opts.newBalance ?? 0,
    reason: opts.ok ? '' : opts.subtitle,
  });
  const backHref = opts.returnOrigin ? escHtml(opts.returnOrigin) : '';
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escHtml(opts.title)}</title>
  <style>
    body { margin: 0; min-height: 100vh; background: #f2f4f6; font-family: -apple-system, BlinkMacSystemFont, "Pretendard", sans-serif; display: flex; align-items: center; justify-content: center; padding: 20px; color: #191f28; }
    .card { width: 100%; max-width: 400px; background: #fff; border-radius: 20px; padding: 28px 24px; text-align: center; box-shadow: 0 12px 32px rgba(0, 27, 55, .1); }
    .ico { font-size: 48px; margin-bottom: 10px; }
    h1 { font-size: 22px; margin: 0 0 8px; color: ${opts.ok ? '#0070ba' : '#d8473b'}; }
    p { font-size: 14px; color: #4e5968; margin: 0 0 16px; line-height: 1.5; }
    .stat { background: #f9fafb; border: 1px solid #e5e8eb; border-radius: 12px; padding: 12px; font-size: 13px; margin-bottom: 18px; }
    .hint { font-size: 12px; color: #6b7684; margin-top: 10px; line-height: 1.45; }
    button, a.btn { display: block; width: 100%; box-sizing: border-box; text-decoration: none; border: 0; border-radius: 12px; padding: 14px; background: #0070ba; color: #fff; font-size: 15px; font-weight: 700; cursor: pointer; }
  </style>
</head>
<body>
  <div class="card">
    <div class="ico">${opts.ok ? '💎' : '⚠️'}</div>
    <h1>${escHtml(opts.title)}</h1>
    <p>${escHtml(opts.subtitle)}</p>
    ${opts.ok
      ? `<div class="stat">충전 캐쉬: <b>+${escHtml(formatCash(opts.cashAdded ?? 0))}</b><br>보유 캐쉬: <b>${escHtml(formatCash(opts.newBalance ?? 0))}</b></div>`
      : ''}
    <button id="closeBtn" type="button" onclick="tryClose()">창 닫고 게임으로 돌아가기</button>
    ${backHref ? `<a id="backLink" href="${backHref}" style="display:none;margin-top:8px;background:#4f9a45" class="btn">게임 화면으로 이동하기</a>` : ''}
    <div id="closeHint" class="hint" style="display:none">브라우저 보안 설정으로 창이 자동으로 닫히지 않을 때는 현재 탭을 직접 닫고 기존 게임 창으로 돌아가 주세요.</div>
  </div>
  <script>
    ${opts.pending ? '' : `try { window.opener && window.opener.postMessage(${payload}, '*'); } catch {}`}
    function tryClose() {
      try { window.close(); } catch {}
      setTimeout(function () {
        if (!window.closed) {
          var hint = document.getElementById('closeHint');
          var link = document.getElementById('backLink');
          if (hint) hint.style.display = 'block';
          if (link) link.style.display = 'block';
        }
      }, 50);
    }
  </script>
</body>
</html>`;
}

/**
 * `/api/shop/*` 및 PayPal return/cancel 콜백(`/pg-success`, `/pg-fail`) HTTP 핸들러.
 * 가짜 자체 결제창을 띄우지 않고 실제 PayPal 결제 링크로 연결합니다.
 */
export async function handleShopHttp(
  req: IncomingMessage,
  res: ServerResponse,
  sim: FarmSimulation,
  storage: Storage,
  hooksOrAdmin?: ((uid: string) => boolean) | ShopHttpHooks,
): Promise<boolean> {
  const hooks: ShopHttpHooks =
    typeof hooksOrAdmin === 'function' ? { isAdminOnline: hooksOrAdmin } : (hooksOrAdmin ?? {});
  const isAdminOnline = hooks.isAdminOnline;
  const loadOfflineSave = hooks.loadOfflineSave ?? ((uid: string) => storage.load(uid));
  const saveOfflineSave = hooks.saveOfflineSave ?? ((uid: string, data: SaveData) => storage.save(uid, data));

  const fullUrl = req.url ?? '';
  const qIdx = fullUrl.indexOf('?');
  const url = qIdx >= 0 ? fullUrl.slice(0, qIdx) : fullUrl;
  const query = new URLSearchParams(qIdx >= 0 ? fullUrl.slice(qIdx + 1) : '');

  if (!url.startsWith('/api/shop/') && !url.startsWith('/pg-')) return false;

  /**
   * 결제 대행사 승인(confirm) → 캐쉬 지급 → 결과 페이지까지 공통 처리.
   * 같은 주문은 동시에 한 번만 처리하고, 돈이 빠져나간 뒤 지급이 실패하면 주문을 남겨 재지급.
   */
  const settle = async (order: PendingCashOrder, brand: string, confirm: () => Promise<void>): Promise<void> => {
    const orderId = order.orderId;
    if (inFlight.has(orderId)) {
      sendHtml(res, 202, renderPgResultHtml({
        ok: false, pending: true, title: '결제를 처리하는 중이에요',
        subtitle: '잠시 후 게임 화면에서 캐쉬가 충전됐는지 확인해 주세요. 이 창은 닫아도 괜찮아요.',
        orderId, returnOrigin: order.returnOrigin,
      }));
      return;
    }
    inFlight.add(orderId);
    try {
      // 1) 결제 대행사에서 실제 결제 확정 (멱등 키 덕분에 재시도해도 한 번만 결제됨)
      if (!order.captured) {
        try {
          await confirm();
        } catch (err) {
          const msg = (err as Error).message || `${brand} 결제 승인 실패`;
          pendingCashOrders.delete(orderId);
          finishedCashOrders.set(orderId, { uid: order.uid, status: 'failed', cashAmount: 0, returnOrigin: order.returnOrigin, error: msg, updatedAt: Date.now() });
          await persistOrders(storage);
          sendHtml(res, 400, renderPgResultHtml({ ok: false, title: `${brand} 결제 승인 실패`, subtitle: msg, orderId, returnOrigin: order.returnOrigin }));
          return;
        }
        // 돈이 빠져나간 순간을 먼저 저장: 이후 지급이 실패해도 주문이 사라지지 않음
        order.captured = true;
        order.capturedAt = Date.now();
        await persistOrders(storage);
      }
      // 2) 캐쉬 지급 (실패하면 주문을 남겨 두고 다음 접속 때 자동 재지급)
      try {
        const newBalance = await fulfillCapturedOrder(order, sim, storage, loadOfflineSave, saveOfflineSave);
        sendHtml(res, 200, renderPgResultHtml({
          ok: true, title: `${brand} 결제 및 캐쉬 충전 완료!`,
          subtitle: '게임 내 보유 캐쉬가 즉시 충전되었습니다. 창을 닫고 게임으로 돌아가세요.',
          orderId, cashAdded: order.cashAmount, newBalance, returnOrigin: order.returnOrigin,
        }));
      } catch (err) {
        console.warn(`⚠ 결제 완료 주문 ${orderId} 캐쉬 지급 지연:`, (err as Error).message);
        sendHtml(res, 202, renderPgResultHtml({
          ok: false, pending: true, title: '결제는 완료됐어요',
          subtitle: '캐쉬 지급이 잠시 지연되고 있어요. 게임에 다시 접속하면 자동으로 지급돼요. 계속 안 들어오면 주문번호와 함께 문의해 주세요.',
          orderId, returnOrigin: order.returnOrigin,
        }));
      }
    } finally {
      inFlight.delete(orderId);
    }
  };

  /**
   * 가상계좌: 토스에 결제를 다시 조회해서 입금이 끝났으면 지급, 취소 · 만료면 주문 실패 처리.
   * 웹훅 내용은 믿지 않고 항상 토스 조회 결과로만 판단 (위조 웹훅으로 캐쉬를 받을 수 없음).
   */
  const checkVbankDeposit = async (order: PendingCashOrder): Promise<'paid' | 'failed' | 'waiting'> => {
    if (order.tossMethod !== 'VIRTUAL_ACCOUNT' || !order.paymentKey || inFlight.has(order.orderId)) return 'waiting';
    inFlight.add(order.orderId);
    try {
      if (!order.captured) {
        order.vbankCheckedAt = Date.now();
        const got = await getTossPayment(readTossConfig(), order.paymentKey).catch(() => null);
        if (!got) return 'waiting';
        if (got.status === 'DONE') {
          assertTossPayment(got, order);
          order.captured = true;
          order.capturedAt = Date.now();
          await persistOrders(storage);
          console.log(`🏧 가상계좌 입금 확인: ${order.orderId} +${order.cashAmount}`);
        } else if (got.status === 'CANCELED' || got.status === 'ABORTED' || got.status === 'EXPIRED' || got.virtualAccount?.expired) {
          pendingCashOrders.delete(order.orderId);
          finishedCashOrders.set(order.orderId, {
            uid: order.uid, status: 'failed', cashAmount: 0, provider: orderProviderLabel(order), returnOrigin: order.returnOrigin,
            error: '가상계좌 입금 기한이 지났거나 결제가 취소되었어요.', updatedAt: Date.now(),
          });
          await persistOrders(storage);
          return 'failed';
        } else {
          return 'waiting';
        }
      }
      try {
        await fulfillCapturedOrder(order, sim, storage, loadOfflineSave, saveOfflineSave);
        return 'paid';
      } catch (err) {
        console.warn(`⚠ 가상계좌 입금 주문 ${order.orderId} 캐쉬 지급 지연:`, (err as Error).message);
        return 'waiting';
      }
    } catch (err) {
      console.warn(`⚠ 가상계좌 확인 실패 ${order.orderId}:`, (err as Error).message);
      return 'waiting';
    } finally {
      inFlight.delete(order.orderId);
    }
  };

  /** 가상계좌 발급 완료 페이지 (게임 창에는 알리지 않음: 게임은 상태 조회로 계좌를 받아 보여 줌) */
  const sendVbankIssued = (order: PendingCashOrder) => {
    const v = order.vbank;
    sendHtml(res, 200, renderPgResultHtml({
      ok: false, pending: true, title: '입금 계좌가 발급됐어요',
      subtitle: v
        ? `${v.bankName} ${v.accountNumber} 로 ₩${Number(order.expectedValue).toLocaleString('ko-KR')} 을 입금하면 바로 캐쉬가 충전돼요. 계좌는 게임 화면에서도 볼 수 있어요. 이 창은 닫아도 괜찮아요.`
        : '게임 화면에 나온 계좌로 입금하면 바로 캐쉬가 충전돼요. 이 창은 닫아도 괜찮아요.',
      orderId: order.orderId, returnOrigin: order.returnOrigin,
    }));
  };

  /** 가상계좌 발급: 토스 승인(=계좌 발급) → 계좌 정보 저장 → 입금 기다림 */
  const issueVbank = async (order: PendingCashOrder, paymentKey: string): Promise<void> => {
    if (order.awaitingDeposit) { sendVbankIssued(order); return; }
    if (inFlight.has(order.orderId)) {
      sendHtml(res, 202, renderPgResultHtml({ ok: false, pending: true, title: '입금 계좌를 만드는 중이에요', subtitle: '잠시 후 게임 화면을 확인해 주세요.', orderId: order.orderId, returnOrigin: order.returnOrigin }));
      return;
    }
    inFlight.add(order.orderId);
    let data: TossPaymentBody;
    try {
      data = await confirmTossPayment(readTossConfig(), order, paymentKey, ['WAITING_FOR_DEPOSIT', 'DONE']);
    } catch (err) {
      const msg = (err as Error).message || '가상계좌 발급 실패';
      pendingCashOrders.delete(order.orderId);
      finishedCashOrders.set(order.orderId, { uid: order.uid, status: 'failed', cashAmount: 0, returnOrigin: order.returnOrigin, error: msg, updatedAt: Date.now() });
      await persistOrders(storage);
      inFlight.delete(order.orderId);
      sendHtml(res, 400, renderPgResultHtml({ ok: false, title: '가상계좌 발급 실패', subtitle: msg, orderId: order.orderId, returnOrigin: order.returnOrigin }));
      return;
    }
    order.paymentKey = paymentKey;
    order.tossSecret = data.secret ? String(data.secret) : undefined;
    order.vbank = vbankInfoOf(data);
    order.awaitingDeposit = true;
    await persistOrders(storage);
    inFlight.delete(order.orderId);
    console.log(`🏧 가상계좌 발급: ${order.orderId} ${order.vbank?.bankName ?? ''}`);
    // 아주 드물게 승인 때 이미 입금 완료(DONE)면 바로 지급
    if (data.status === 'DONE') {
      const r = await checkVbankDeposit(order);
      if (r === 'paid') {
        const done = finishedCashOrders.get(order.orderId);
        if (done) { await sendAlreadyPaid(order.orderId, done, '토스페이먼츠'); return; }
      }
    }
    sendVbankIssued(order);
  };

  /** 이미 지급된 주문의 복귀 페이지를 다시 연 경우 */
  const sendAlreadyPaid = async (orderId: string, done: CashOrderRecord, brand: string) => {
    const cur =
      sim.players.get(done.uid)?.cash ??
      (await loadOfflineSave(done.uid).catch(() => null))?.cash ??
      done.cashAmount;
    sendHtml(res, 200, renderPgResultHtml({
      ok: true, title: `${brand} 결제 및 캐쉬 충전 완료!`,
      subtitle: '이미 반영된 주문입니다. 창을 닫고 게임 상점에서 확인해 주세요.',
      orderId, cashAdded: done.cashAmount, newBalance: cur, returnOrigin: done.returnOrigin,
    }));
  };

  /** 결제 취소 · 실패 복귀: 아직 돈이 안 빠져나간 주문만 실패 처리 */
  const sendCancelled = async (orderId: string, brand: string, reason?: string) => {
    const order = pendingCashOrders.get(orderId);
    const returnOrigin = order?.returnOrigin;
    const msg = reason || `${brand} 결제가 취소되었습니다.`;
    if (order && !order.captured) {
      pendingCashOrders.delete(orderId);
      finishedCashOrders.set(orderId, { uid: order.uid, status: 'failed', cashAmount: 0, returnOrigin, error: msg, updatedAt: Date.now() });
      await persistOrders(storage);
    }
    sendHtml(res, 200, renderPgResultHtml({
      ok: false, title: `${brand} 결제가 취소되었습니다`,
      subtitle: reason ? `${reason} 창을 닫고 게임으로 돌아가세요.` : '결제가 완료되지 않았습니다. 창을 닫고 게임으로 돌아가세요.',
      orderId, returnOrigin,
    }));
  };

  try {
    await ensureOrdersLoaded(storage);

    // ── PayPal 결제 승인 복귀 콜백 (return_url / cancel_url) ─────────────────
    if (req.method === 'GET' && url === '/pg-success') {
      if (pruneOrders()) await persistOrders(storage);
      const orderId = query.get('orderId') ?? '';
      const paypalToken = query.get('token') ?? '';
      const done = finishedCashOrders.get(orderId);
      if (done?.status === 'paid') { await sendAlreadyPaid(orderId, done, 'PayPal'); return true; }
      const order = pendingCashOrders.get(orderId);
      if (!order || order.provider === 'toss' || !paypalToken || order.paypalOrderId !== paypalToken) {
        sendHtml(res, 400, renderPgResultHtml({
          ok: false, title: 'PayPal 주문 검증 실패',
          subtitle: '주문 정보가 일치하지 않거나 만료되었습니다.',
          orderId,
          returnOrigin: order?.returnOrigin,
        }));
        return true;
      }
      await settle(order, 'PayPal', () => capturePayPalOrder(readPayPalConfig(), order));
      return true;
    }

    if (req.method === 'GET' && url === '/pg-fail') {
      await sendCancelled(query.get('orderId') ?? '', 'PayPal');
      return true;
    }

    // ── 토스페이먼츠 결제창 페이지 · 성공/실패 복귀 ─────────────────────────
    if (req.method === 'GET' && url === '/pg-toss-checkout') {
      const orderId = query.get('orderId') ?? '';
      const order = pendingCashOrders.get(orderId);
      const tcfg = readTossConfig();
      if (!order || order.provider !== 'toss' || order.captured || !tossEnabled(tcfg)) {
        sendHtml(res, 400, renderPgResultHtml({
          ok: false, title: '결제를 시작할 수 없어요',
          subtitle: '주문이 만료되었거나 이미 처리되었습니다. 게임에서 다시 시도해 주세요.',
          orderId, returnOrigin: order?.returnOrigin,
        }));
        return true;
      }
      sendHtml(res, 200, renderTossCheckoutHtml(tcfg, order, publicOrigin(req)));
      return true;
    }

    if (req.method === 'GET' && url === '/pg-toss-success') {
      if (pruneOrders()) await persistOrders(storage);
      const orderId = query.get('orderId') ?? '';
      const paymentKey = query.get('paymentKey') ?? '';
      const amount = Number(query.get('amount') ?? NaN);
      const done = finishedCashOrders.get(orderId);
      if (done?.status === 'paid') { await sendAlreadyPaid(orderId, done, '토스페이먼츠'); return true; }
      const order = pendingCashOrders.get(orderId);
      // 복귀 주소의 금액이 주문 때 정한 금액과 다르면 승인하지 않음 (금액 조작 방지)
      if (!order || order.provider !== 'toss' || !paymentKey || paymentKey.length > 200 || amount !== Number(order.expectedValue)) {
        sendHtml(res, 400, renderPgResultHtml({
          ok: false, title: '토스페이먼츠 주문 검증 실패',
          subtitle: '주문 정보가 일치하지 않거나 만료되었습니다.',
          orderId, returnOrigin: order?.returnOrigin,
        }));
        return true;
      }
      if (order.tossMethod === 'VIRTUAL_ACCOUNT') {
        await issueVbank(order, paymentKey);
        return true;
      }
      await settle(order, '토스페이먼츠', async () => {
        await confirmTossPayment(readTossConfig(), order, paymentKey);
        order.paymentKey = paymentKey;
      });
      return true;
    }

    // ── PayPal 웹훅 (결제 완료 · 환불 · 지불 거절) ─────────────────────────
    if (req.method === 'POST' && url === '/api/shop/paypal-webhook') {
      const webhookId = process.env.PAYPAL_WEBHOOK_ID?.trim() ?? '';
      let event: PayPalWebhookEvent;
      try { event = JSON.parse(await readRawBody(req, 128 * 1024)) as PayPalWebhookEvent; } catch { sendJson(res, 400, { ok: false }); return true; }
      // 아직 웹훅 ID 를 안 넣었으면 처리하지 않고 PayPal 이 나중에 다시 보내게 둠
      if (!webhookId) { sendJson(res, 503, { ok: false, error: 'PAYPAL_WEBHOOK_ID not set' }); return true; }
      const cfg = readPayPalConfig();
      const valid = await verifyPayPalWebhook(cfg, webhookId, req, event).catch(() => false);
      if (!valid) { console.warn(`⚠ PayPal 웹훅 서명 검증 실패: ${event.event_type} ${event.id}`); sendJson(res, 400, { ok: false }); return true; }
      await ensureOrdersLoaded(storage);
      const r = event.resource ?? {};
      const type = event.event_type ?? '';
      try {
        if (type === 'PAYMENT.CAPTURE.COMPLETED') {
          // 복귀 페이지를 못 거친 결제(창 닫힘 등): 금액이 맞으면 지급
          const paypalOrderId = r.supplementary_data?.related_ids?.order_id ?? '';
          const order = [...pendingCashOrders.values()].find((o) => o.paypalOrderId && o.paypalOrderId === paypalOrderId);
          if (order && !inFlight.has(order.orderId)) {
            const sameAmount = r.amount?.currency_code === order.currency && Math.abs(Number(r.amount?.value) - Number(order.expectedValue)) <= 0.001;
            if (sameAmount && r.status === 'COMPLETED') {
              inFlight.add(order.orderId);
              try {
                order.captured = true; order.capturedAt ??= Date.now(); order.paypalCaptureId = r.id ?? order.paypalCaptureId;
                await persistOrders(storage);
                await fulfillCapturedOrder(order, sim, storage, loadOfflineSave, saveOfflineSave);
              } finally { inFlight.delete(order.orderId); }
            } else console.warn(`⚠ PayPal 웹훅 금액 불일치: ${order.orderId}`);
          }
        } else if (type === 'PAYMENT.CAPTURE.REFUNDED' || type === 'PAYMENT.CAPTURE.REVERSED') {
          // 환불: resource = 환불(capture 는 links 의 up) · 지불 거절: resource = capture 자신
          const refund = type === 'PAYMENT.CAPTURE.REFUNDED';
          const captureId = refund ? captureIdOfRefund(r) : r.id ?? '';
          const eventKey = refund ? `refund:${r.id ?? event.id}` : `reversal:${event.id ?? r.id}`;
          const led = paypalLedger.get(captureId);
          if (led) {
            const ratio = refund ? Number(r.amount?.value) / Math.max(0.01, Number(led.value)) : 1;
            const reason = refund ? '결제 환불' : '결제 취소(지불 거절)';
            await applyLedgerRefund(led, eventKey, ratio, reason, 'paypal-webhook', sim, storage, loadOfflineSave, saveOfflineSave);
          } else console.warn(`⚠ PayPal 웹훅: 장부에 없는 capture ${captureId} (${type})`);
        }
      } catch (e) {
        // 처리 실패는 500 으로 돌려 PayPal 이 다시 보내게 함
        console.warn('⚠ PayPal 웹훅 처리 실패:', (e as Error).message);
        sendJson(res, 500, { ok: false });
        return true;
      }
      sendJson(res, 200, { ok: true });
      return true;
    }

    // ── 토스 웹훅 (가상계좌 입금 · 취소 알림) ─────────────────────────────
    // 개발자센터 > 웹훅에 `<서버 주소>/api/shop/toss-webhook` 등록: DEPOSIT_CALLBACK(가상계좌 입금) + PAYMENT_STATUS_CHANGED(취소 · 환불)
    if (req.method === 'POST' && url === '/api/shop/toss-webhook') {
      const body = await readJsonBody(req).catch(() => ({} as Record<string, unknown>));
      // 결제 상태 변경 (PAYMENT_STATUS_CHANGED): 카드 · 간편결제 · 가상계좌 취소 · 부분 취소 → 캐쉬 회수
      // 웹훅 본문은 믿지 않고 paymentKey 로 토스에 다시 조회한 결과로만 판단 (위조 웹훅으로는 아무 일도 안 생김)
      if (body.eventType === 'PAYMENT_STATUS_CHANGED') {
        const data = (body.data ?? {}) as TossPaymentBody;
        const paymentKey = String(data.paymentKey ?? '');
        const status = String(data.status ?? '');
        const led = paymentKey ? paypalLedger.get(tossLedgerKey(paymentKey)) : undefined;
        if (!led || (status !== 'CANCELED' && status !== 'PARTIAL_CANCELED')) {
          // 아직 입금 대기 중인 가상계좌면 입금 여부만 다시 확인 (DONE · 만료 반영)
          const pending = data.orderId ? pendingCashOrders.get(String(data.orderId)) : undefined;
          if (pending && pending.paymentKey === paymentKey) await checkVbankDeposit(pending);
          sendJson(res, 200, { ok: true, ignored: !led });
          return true;
        }
        try {
          const cfg = readTossConfig();
          if (!tossEnabled(cfg)) throw new Error('토스 키 없음');
          const got = await getTossPayment(cfg, paymentKey);
          if (!got) throw new Error('토스 결제 조회 실패');
          if (got.orderId !== led.orderId) {
            console.warn(`⚠ 토스 웹훅: 주문번호 불일치 ${paymentKey}`);
            sendJson(res, 200, { ok: true, ignored: true });
            return true;
          }
          const total = Math.max(1, Number(got.totalAmount) || Number(led.value) || 1);
          for (const c of got.cancels ?? []) {
            if (c.cancelStatus && c.cancelStatus !== 'DONE') continue;
            const eventKey = `toss-cancel:${c.transactionKey ?? `${paymentKey}:${c.cancelAmount}`}`;
            const ratio = Number(c.cancelAmount) / total;
            const reason = got.status === 'CANCELED' ? '결제 취소(토스)' : '결제 부분 취소(토스)';
            await applyLedgerRefund(led, eventKey, ratio, reason, 'toss-webhook', sim, storage, loadOfflineSave, saveOfflineSave);
          }
        } catch (e) {
          // 처리 실패는 500 으로 돌려 토스가 다시 보내게 함
          console.warn('⚠ 토스 웹훅 처리 실패:', (e as Error).message);
          sendJson(res, 500, { ok: false });
          return true;
        }
        sendJson(res, 200, { ok: true });
        return true;
      }
      const orderId = String(body.orderId ?? '');
      const secret = String(body.secret ?? '');
      const order = pendingCashOrders.get(orderId);
      // 모르는 주문 · 위조 의심이면 아무것도 하지 않음 (토스가 재전송하지 않게 200 응답)
      if (!order || order.tossMethod !== 'VIRTUAL_ACCOUNT' || !order.paymentKey) { sendJson(res, 200, { ok: true, ignored: true }); return true; }
      if (order.tossSecret && !sameSecret(secret, order.tossSecret)) {
        console.warn(`⚠ 토스 웹훅 secret 불일치: ${orderId}`);
        sendJson(res, 200, { ok: true, ignored: true });
        return true;
      }
      const r = await checkVbankDeposit(order);
      sendJson(res, 200, { ok: true, result: r });
      return true;
    }

    if (req.method === 'GET' && url === '/pg-toss-fail') {
      const code = query.get('code') ?? '';
      const message = (query.get('message') ?? '').slice(0, 200);
      await sendCancelled(query.get('orderId') ?? '', '토스페이먼츠', code === 'PAY_PROCESS_CANCELED' ? '' : message);
      return true;
    }

    // ── 상점 REST API ───────────────────────────────────────────────────────
    if (req.method === 'GET' && url === '/api/shop/config') {
      const cfg = readPayPalConfig();
      sendJson(res, 200, {
        mode: pgMode(),
        paypalEnv: cfg.env,
        currency: cfg.currency,
        // ready=false 면 일반 유저에게 '준비 중' (테스트 키는 운영자 점검용)
        toss: { enabled: tossEnabled(), env: readTossConfig().env, ready: tossOpenToAll(), card: tossCardEnabled() },
        totalCatalogKrw: BM_ALL_TOTAL_KRW,
        cashPacks: BM_CASH_PACKS,
        products: BM_PRODUCTS,
      });
      return true;
    }

    if (req.method === 'POST' && url === '/api/shop/cash-orders') {
      pruneOrders();
      const actor = await resolveActor(req, isAdminOnline);
      const p = sim.players.get(actor.uid);
      if (!p) { sendJson(res, 404, { error: '접속 중인 캐릭터를 찾을 수 없습니다' }); return true; }
      const body = await readJsonBody(req);
      const packId = String(body.packId ?? '');
      const pack = BM_CASH_PACK_MAP[packId];
      if (!pack) { sendJson(res, 404, { error: '존재하지 않는 캐쉬 패키지입니다' }); return true; }

      const cfg = readPayPalConfig();
      const mode = pgMode();

      if (body.provider === 'toss') {
        if (!tossEnabled()) {
          sendJson(res, 503, { code: 'TOSS_NOT_CONFIGURED', error: '토스페이먼츠 결제가 아직 설정되지 않았어요. 서버에 TOSS_CLIENT_KEY / TOSS_SECRET_KEY를 넣어 주세요.' });
          return true;
        }
        // 테스트 키로는 돈 없이 캐쉬가 지급되므로 운영자만 (화면을 우회해 직접 요청해도 막힘)
        if (!tossOpenToAll() && !actor.isAdmin) {
          sendJson(res, 403, { code: 'TOSS_PREPARING', error: '토스 결제는 준비 중이에요. 조금만 기다려 주세요!' });
          return true;
        }
        const tossMethod = body.tossMethod === 'VIRTUAL_ACCOUNT' ? 'VIRTUAL_ACCOUNT' : 'CARD';
        if (tossMethod === 'CARD' && !tossCardEnabled()) {
          sendJson(res, 403, { code: 'TOSS_CARD_DISABLED', error: '카드 · 간편결제는 지금 이용할 수 없어요. 가상계좌 입금을 이용해 주세요.' });
          return true;
        }
        if (tossMethod === 'VIRTUAL_ACCOUNT') {
          const mine = [...pendingCashOrders.values()].filter((o) => o.uid === actor.uid && o.awaitingDeposit && !o.captured);
          if (mine.length >= VBANK_MAX_PENDING_PER_USER) {
            sendJson(res, 429, { code: 'VBANK_TOO_MANY', error: `입금을 기다리는 가상계좌가 이미 ${mine.length}건 있어요. 먼저 입금하거나 기한이 지나길 기다려 주세요.` });
            return true;
          }
        }
        // 토스 주문번호 규칙: 영문 · 숫자 · - _ = 로 6~64자
        const orderId = `ts_${randomUUID().replace(/-/g, '').slice(0, 20)}`;
        const amountValue = String(Math.round(pack.priceKrw));
        pendingCashOrders.set(orderId, {
          orderId,
          provider: 'toss',
          tossMethod,
          paypalOrderId: '',
          uid: actor.uid,
          packId: pack.id,
          orderName: pack.name,
          currency: 'KRW',
          expectedValue: amountValue,
          cashAmount: pack.totalCash,
          returnOrigin: safeClientOrigin(req),
          createdAt: Date.now(),
        });
        await persistOrders(storage);
        sendJson(res, 200, {
          ok: true,
          mode: 'toss',
          orderId,
          packId: pack.id,
          orderName: pack.name,
          currency: 'KRW',
          amountValue,
          cashAmount: pack.totalCash,
          checkoutUrl: `${publicOrigin(req)}/pg-toss-checkout?orderId=${encodeURIComponent(orderId)}`,
        });
        return true;
      }

      if (mode === 'paypal') {
        const orderId = `pp_${randomUUID().slice(0, 16)}`;
        const origin = publicOrigin(req);
        const returnOrigin = safeClientOrigin(req);
        const created = await createPayPalOrder(cfg, orderId, pack, actor.uid, origin);
        pendingCashOrders.set(orderId, {
          orderId,
          provider: 'paypal',
          paypalOrderId: created.paypalOrderId,
          uid: actor.uid,
          packId: pack.id,
          orderName: pack.name,
          currency: cfg.currency,
          expectedValue: created.expectedValue,
          cashAmount: pack.totalCash,
          returnOrigin,
          createdAt: Date.now(),
        });
        await persistOrders(storage);
        sendJson(res, 200, {
          ok: true,
          mode: 'paypal',
          paypalEnv: cfg.env,
          orderId,
          paypalOrderId: created.paypalOrderId,
          packId: pack.id,
          orderName: pack.name,
          currency: cfg.currency,
          amountValue: created.expectedValue,
          cashAmount: pack.totalCash,
          checkoutUrl: created.approveUrl,
        });
        return true;
      }

      if (mode === 'paypal-link') {
        const directUrl = directPackPayPalUrl(pack, cfg);
        if (!directUrl) {
          sendJson(res, 400, { error: `${pack.name}에 연결된 PayPal 링크(.env)를 찾을 수 없어요.` });
          return true;
        }
        const orderId = `pplk_${randomUUID().slice(0, 14)}`;
        sendJson(res, 200, {
          ok: true,
          mode: 'paypal-link',
          orderId,
          packId: pack.id,
          orderName: pack.name,
          currency: cfg.currency,
          amountValue: cfg.currency === 'KRW' ? String(pack.priceKrw) : pack.priceUsd.toFixed(2),
          cashAmount: pack.totalCash,
          checkoutUrl: directUrl,
        });
        return true;
      }

      sendJson(res, 503, {
        code: 'PAYPAL_NOT_CONFIGURED',
        error: 'PayPal 실결제 링크가 아직 .env에 설정되지 않았어요. PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET (또는 PAYPAL_ME_URL / PAYPAL_LINK_CASH_*)를 설정해 주세요.',
      });
      return true;
    }

    if (req.method === 'GET' && url === '/api/shop/cash-order-status') {
      pruneOrders();
      const actor = await resolveActor(req, isAdminOnline);
      const orderId = query.get('orderId') ?? '';
      if (pendingCashOrders.get(orderId)?.captured) await retryCapturedOrders(actor.uid, sim, storage);
      const done = finishedCashOrders.get(orderId);
      if (done && done.uid === actor.uid) {
        const curCash = sim.players.get(actor.uid)?.cash ?? 0;
        sendJson(res, 200, { status: done.status, cash: curCash, cashAdded: done.cashAmount, error: done.error });
        return true;
      }
      const pend = pendingCashOrders.get(orderId);
      if (pend && pend.uid === actor.uid) {
        // 가상계좌: 웹훅이 늦거나 등록 전이어도 게임을 켜 두면 입금이 반영되게 가끔 토스에 직접 확인
        if (pend.awaitingDeposit && !pend.captured && Date.now() - (pend.vbankCheckedAt ?? 0) > VBANK_POLL_MS) {
          const r = await checkVbankDeposit(pend);
          if (r !== 'waiting') {
            const fin = finishedCashOrders.get(orderId);
            if (fin) {
              sendJson(res, 200, { status: fin.status, cash: sim.players.get(actor.uid)?.cash ?? 0, cashAdded: fin.cashAmount, error: fin.error });
              return true;
            }
          }
        }
        sendJson(res, 200, pend.awaitingDeposit
          ? { status: 'pending', vbank: pend.vbank, amountKrw: Number(pend.expectedValue), expiresAt: pend.createdAt + VBANK_ORDER_TTL_MS }
          : { status: 'pending' });
        return true;
      }
      sendJson(res, 404, { error: '주문을 찾을 수 없습니다' });
      return true;
    }

    if (req.method === 'POST' && url === '/api/shop/cash-buy') {
      const actor = await resolveActor(req, isAdminOnline);
      const p = sim.players.get(actor.uid);
      if (!p) { sendJson(res, 404, { error: '접속 중인 캐릭터를 찾을 수 없습니다' }); return true; }
      const body = await readJsonBody(req);
      // 스타일 공방: 유료 파츠 여러 개를 한 번에 (전부 검증한 뒤에만 차감 · 지급)
      if (Array.isArray(body.productIds)) {
        const ids = [...new Set((body.productIds as unknown[]).map((v) => String(v)))];
        if (!ids.length || ids.length > 20) { sendJson(res, 400, { error: '구매할 파츠를 다시 골라 주세요' }); return true; }
        const prods: BmProduct[] = [];
        for (const id of ids) {
          const prod = BM_PRODUCT_MAP[id];
          if (!prod || prod.category !== 'style') { sendJson(res, 404, { error: '존재하지 않는 스타일 파츠입니다' }); return true; }
          const u = isBmUnlocked(prod, p, actor.isAdmin);
          if (!u.unlocked) { sendJson(res, 403, { error: u.reason }); return true; }
          if (isOwnedOrPending(p, id)) { sendJson(res, 409, { error: `이미 보유한 파츠가 있어요: ${prod.name}` }); return true; }
          prods.push(prod);
        }
        const total = prods.reduce((s, x) => s + x.priceKrw, 0);
        if ((p.cash ?? 0) < total) { sendJson(res, 400, { error: '보유 캐쉬가 부족합니다. 먼저 캐쉬를 충전해 주세요!' }); return true; }
        const orderIds: string[] = [];
        for (let i = 0; i < prods.length; i++) {
          const last = i === prods.length - 1;
          const orderId = `cash_${randomUUID().slice(0, 12)}`;
          const r = sim.deliverBmOrder(actor.uid, prods[i].id, orderId, 'cash-shop', {
            admin: actor.isAdmin, deductCash: true, silentToast: !last,
            toastText: last ? `스타일 파츠 ${prods.length}개 구매 완료! 바로 입어 볼게요.` : undefined,
          });
          if (!r.ok) { sendJson(res, 400, { error: r.reason === 'no-cash' ? '보유 캐쉬가 부족합니다' : r.reason ?? '구매 실패', orderIds }); return true; }
          orderIds.push(orderId);
        }
        const save = sim.exportSave(actor.uid);
        if (save) await storage.save(actor.uid, save);
        sendJson(res, 200, { ok: true, orderIds, cashRemaining: p.cash ?? 0 });
        return true;
      }
      const productId = String(body.productId ?? '');
      const prod = BM_PRODUCT_MAP[productId];
      if (!prod) { sendJson(res, 404, { error: '존재하지 않는 상품입니다' }); return true; }
      const unlock = isBmUnlocked(prod, p, actor.isAdmin);
      if (!unlock.unlocked) { sendJson(res, 403, { error: unlock.reason }); return true; }
      if (isOwnedOrPending(p, productId)) { sendJson(res, 409, { error: '이미 보유하거나 우편함으로 배송된 상품입니다' }); return true; }

      const orderId = `cash_${randomUUID().slice(0, 12)}`;
      const r = sim.deliverBmOrder(actor.uid, prod.id, orderId, 'cash-shop', {
        admin: actor.isAdmin,
        deductCash: true,
      });
      if (!r.ok) {
        sendJson(res, 400, { error: r.reason === 'no-cash' ? '보유 캐쉬가 부족합니다. 먼저 캐쉬를 충전해 주세요!' : r.reason ?? '구매 실패' });
        return true;
      }
      const save = sim.exportSave(actor.uid);
      if (save) await storage.save(actor.uid, save);
      sendJson(res, 200, { ok: true, orderId, productId: prod.id, cashRemaining: p.cash ?? 0 });
      return true;
    }

    if (req.method === 'POST' && url === '/api/shop/cash-buy-all') {
      const actor = await resolveActor(req, isAdminOnline);
      if (!actor.isAdmin) { sendJson(res, 403, { error: '관리자 계정 전용 기능입니다' }); return true; }
      const p = sim.players.get(actor.uid);
      if (!p) { sendJson(res, 404, { error: '접속 중인 캐릭터를 찾을 수 없습니다' }); return true; }
      const unowned = BM_PRODUCTS.filter((prod) => !isOwnedOrPending(p, prod.id));
      if (!unowned.length) { sendJson(res, 409, { error: '이미 모든 상점 상품을 보유 중입니다' }); return true; }
      const totalNeeded = unowned.reduce((s, prod) => s + prod.priceKrw, 0);
      if ((p.cash ?? 0) < totalNeeded) {
        sendJson(res, 400, { error: `미보유 전 품목 합계(${formatCash(totalNeeded)})보다 보유 캐쉬(${formatCash(p.cash ?? 0)})가 부족합니다` });
        return true;
      }
      for (const prod of unowned) {
        const orderId = `cash_all_${randomUUID().slice(0, 10)}`;
        sim.deliverBmOrder(actor.uid, prod.id, orderId, 'cash-shop', { admin: true, deductCash: true, silentToast: true });
      }
      const save = sim.exportSave(actor.uid);
      if (save) await storage.save(actor.uid, save);
      sendJson(res, 200, { ok: true, boughtCount: unowned.length, totalSpent: totalNeeded, cashRemaining: p.cash ?? 0 });
      return true;
    }

    if (req.method === 'POST' && url === '/api/shop/test-connection') {
      const actor = await resolveActor(req, isAdminOnline);
      const p = sim.players.get(actor.uid);
      if (!p) { sendJson(res, 404, { error: '접속 중인 캐릭터를 찾을 수 없습니다' }); return true; }
      const cfg = readPayPalConfig();
      const mode = pgMode();
      const remCost = remainingBmCostKrw(p);
      const origin = publicOrigin(req);
      const steps: { name: string; ok: boolean; detail: string }[] = [];

      if (mode === 'paypal') {
        try {
          await fetchPayPalToken(cfg);
          steps.push({
            name: '1. PayPal OAuth 인증 점검',
            ok: true,
            detail: `PayPal API 인증 정상 (통화 ${cfg.currency})`,
          });
        } catch (e) {
          steps.push({
            name: '1. PayPal OAuth 인증 점검',
            ok: false,
            detail: (e as Error).message,
          });
        }
      } else if (mode === 'paypal-link') {
        const sample = directPackPayPalUrl(BM_CASH_PACKS[2], cfg) ?? directPackPayPalUrl(BM_CASH_PACKS[0], cfg);
        steps.push({
          name: '1. PayPal 직접 결제 링크 상태',
          ok: !!sample,
          detail: `직접 PayPal 링크 연결됨 (${sample ?? '설정 확인'}). 자동 즉시 충전까지 쓰려면 PAYPAL_CLIENT_ID·SECRET을 추가하세요.`,
        });
      } else {
        steps.push({
          name: '1. PayPal 결제 링크 미설정',
          ok: false,
          detail: '.env 에 PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET (또는 PAYPAL_ME_URL / PAYPAL_LINK_CASH_*)이 비어 있습니다.',
        });
      }

      const hasCash = (p.cash ?? 0) >= remCost;
      steps.push({
        name: '2. 관리자 계정 · 전 품목 캐쉬 잔액 검증',
        ok: actor.isAdmin && hasCash,
        detail: `관리자=${actor.isAdmin ? '확인됨' : '일반'} · 보유 ${formatCash(p.cash ?? 0)} / 미보유 전체(${BM_PRODUCTS.length}종) 필요 ${formatCash(remCost)}`,
      });

      const dryProd = BM_PRODUCTS[0];
      const dryUnlock = dryProd ? isBmUnlocked(dryProd, p, actor.isAdmin) : { unlocked: false, reason: 'none' };
      steps.push({
        name: '3. PayPal 콜백 · 우편함 배송 파이프라인',
        ok: !!dryProd && dryUnlock.unlocked,
        detail: `콜백 주소=${origin}/pg-success · 어드민 해금=${dryUnlock.unlocked} · ${BM_CASH_PACKS[2]?.name ?? ''} (${formatUsd(BM_CASH_PACKS[2]?.priceUsd ?? 0)})`,
      });

      steps.push({
        name: '4. 저장소 영속성 상태',
        ok: true,
        detail: storage.kind,
      });

      sendJson(res, 200, {
        ok: steps.every((s) => s.ok),
        mode,
        paypalEnv: cfg.env,
        isAdmin: actor.isAdmin,
        cash: p.cash ?? 0,
        allCatalogKrw: BM_ALL_TOTAL_KRW,
        remainingCostKrw: remCost,
        steps,
        checkedAt: Date.now(),
      });
      return true;
    }

    sendJson(res, 404, { error: 'Not found' });
    return true;
  } catch (err) {
    sendJson(res, 400, { error: (err as Error).message || '결제 요청 오류' });
    return true;
  }
}
