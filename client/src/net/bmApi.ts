import { BM_PRODUCTS, type BmCashPack, type BmProduct } from '@shared/bmShop';
import type { Authority } from './Authority';

export type ShopPgMode = 'paypal' | 'paypal-link' | 'unconfigured';

export interface ShopConfigInfo {
  mode: ShopPgMode;
  paypalEnv?: 'sandbox' | 'live';
  currency?: 'USD' | 'KRW';
  /** 토스페이먼츠(국내 카드 · 간편결제) 사용 가능 여부 */
  toss?: { enabled: boolean; env: 'test' | 'live'; ready?: boolean };
  /** 무통장 입금(일반 계좌이체) 사용 가능 여부 */
  bank?: { enabled: boolean };
  totalCatalogKrw?: number;
  cashPacks?: BmCashPack[];
}

export type CashPayProvider = 'paypal' | 'toss' | 'bank';

export interface BankAccountInfo {
  bankName: string;
  account: string;
  holder: string;
}

/** 운영자 화면: 입금 확인을 기다리는 무통장 입금 주문 */
export interface BankOrderRow {
  orderId: string;
  uid: string;
  playerName: string;
  depositor: string;
  orderName: string;
  amountKrw: number;
  cashAmount: number;
  createdAt: number;
  captured: boolean;
}

export interface CashOrderCreated {
  ok: boolean;
  mode?: ShopPgMode | 'toss' | 'bank';
  paypalEnv?: 'sandbox' | 'live';
  orderId?: string;
  paypalOrderId?: string;
  packId?: string;
  orderName?: string;
  currency?: 'USD' | 'KRW';
  amountValue?: string;
  cashAmount?: number;
  checkoutUrl?: string;
  /** 무통장 입금: 입금할 계좌 · 입금자명 · 입금 기한 */
  bank?: BankAccountInfo;
  depositor?: string;
  expiresAt?: number;
  code?: string;
  error?: string;
}

/** 토스 가상계좌: 이 주문 전용으로 발급된 입금 계좌 */
export interface VbankInfo {
  bankName: string;
  accountNumber: string;
  holder?: string;
  dueDate?: string;
}

export interface CashOrderStatus {
  status: 'pending' | 'paid' | 'failed';
  cash?: number;
  cashAdded?: number;
  error?: string;
  /** 가상계좌가 발급돼 입금을 기다리는 중이면 계좌 정보 */
  vbank?: VbankInfo;
  amountKrw?: number;
  expiresAt?: number;
}

export interface PgSystemTestStep {
  name: string;
  ok: boolean;
  detail: string;
}

export interface PgSystemTestResult {
  ok: boolean;
  mode: ShopPgMode;
  paypalEnv?: 'sandbox' | 'live';
  isAdmin: boolean;
  cash: number;
  allCatalogKrw: number;
  remainingCostKrw?: number;
  steps: PgSystemTestStep[];
  checkedAt?: number;
  error?: string;
}

/** 서버에서 PayPal / PG 연결 상태 조회 */
export async function fetchShopConfig(auth: Authority): Promise<ShopConfigInfo> {
  const base = auth.shopServerUrl();
  if (!base) return { mode: 'unconfigured' };
  try {
    const res = await fetch(`${base}/api/shop/config`);
    if (!res.ok) return { mode: 'unconfigured' };
    return (await res.json()) as ShopConfigInfo;
  } catch {
    return { mode: 'unconfigured' };
  }
}

/** 실결제 주문 생성 → 결제 페이지 주소(checkoutUrl) 반환 (PayPal · 토스) / 무통장 입금은 입금 안내(bank) 반환 */
export async function createCashTopupOrder(
  auth: Authority,
  pack: BmCashPack,
  provider: CashPayProvider = 'paypal',
  depositor?: string,
  tossMethod?: 'CARD' | 'VIRTUAL_ACCOUNT',
): Promise<CashOrderCreated> {
  const base = auth.shopServerUrl();
  if (!auth.online || !base) {
    return { ok: false, error: '캐쉬 충전은 게임 서버에 접속한 상태에서 이용할 수 있어요.' };
  }
  try {
    const res = await fetch(`${base}/api/shop/cash-orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await auth.shopHeaders()) },
      body: JSON.stringify({ packId: pack.id, provider, depositor, tossMethod }),
    });
    const data = (await res.json()) as CashOrderCreated & { error?: string; code?: string };
    if (!res.ok || (!data.checkoutUrl && !data.bank)) {
      return {
        ok: false,
        code: data.code,
        error: data.error ?? '결제 페이지를 준비하지 못했어요.',
      };
    }
    return { ...data, ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message || '결제 서버와 통신할 수 없어요.' };
  }
}

/** PayPal 결제 승인 완료 여부 폴링 조회 */
export async function fetchCashOrderStatus(
  auth: Authority,
  orderId: string,
): Promise<CashOrderStatus | null> {
  const base = auth.shopServerUrl();
  if (!auth.online || !base) return null;
  try {
    const res = await fetch(`${base}/api/shop/cash-order-status?orderId=${encodeURIComponent(orderId)}`, {
      headers: await auth.shopHeaders(),
    });
    if (!res.ok) return null;
    return (await res.json()) as CashOrderStatus;
  } catch {
    return null;
  }
}

/** 보유 캐쉬로 상점 상품(UI·의상·루미 코디) 구매 → 모든 마을 밭 우편함 배송 */
export async function purchaseBmItemWithCash(
  auth: Authority,
  product: BmProduct,
): Promise<{ ok: boolean; orderId?: string; cashRemaining?: number; error?: string }> {
  const base = auth.shopServerUrl();
  if (!auth.online || !base) {
    const orderId = `local_cash_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const r = await auth.request({ kind: 'bmDeliver', productId: product.id, orderId, provider: 'cash-shop', useCash: true });
    return r.ok
      ? { ok: true, orderId, cashRemaining: auth.me.cash ?? 0 }
      : { ok: false, error: r.reason === 'no-cash' ? '보유 캐쉬가 부족해요!' : r.reason === 'locked' ? product.unlock.label : '구매 실패' };
  }
  try {
    const headers = { 'Content-Type': 'application/json', ...(await auth.shopHeaders()) };
    const res = await fetch(`${base}/api/shop/cash-buy`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ productId: product.id }),
    });
    const data = (await res.json()) as { ok?: boolean; orderId?: string; cashRemaining?: number; error?: string };
    if (!res.ok || !data.ok) return { ok: false, error: data.error ?? '캐쉬 구매에 실패했어요.' };
    if (typeof data.cashRemaining === 'number') auth.me.cash = data.cashRemaining;
    return { ok: true, orderId: data.orderId, cashRemaining: data.cashRemaining };
  } catch (e) {
    return { ok: false, error: (e as Error).message || '상점 서버 통신 오류' };
  }
}

/** 어드민 테스트용: 미보유 전 품목 보유 캐쉬로 일괄 구매 */
export async function purchaseAllWithAdminCash(
  auth: Authority,
): Promise<{ ok: boolean; boughtCount?: number; totalSpent?: number; cashRemaining?: number; error?: string }> {
  const base = auth.shopServerUrl();
  if (!auth.online || !base) {
    const me = auth.me;
    const owned = new Set([
      ...(me.ownedThemes ?? []),
      ...(me.ownedOutfits ?? []),
      ...(me.ownedLumiCoords ?? []),
      ...(me.ownedBubbles ?? []),
    ]);
    const unowned = BM_PRODUCTS.filter((p) => !p.repeatable && !owned.has(p.id));
    let count = 0;
    for (const prod of unowned) {
      const orderId = `local_all_${Date.now().toString(36)}_${prod.id}`;
      const r = await auth.request({ kind: 'bmDeliver', productId: prod.id, orderId, provider: 'cash-shop', useCash: true });
      if (r.ok) count++;
    }
    return count > 0
      ? { ok: true, boughtCount: count, cashRemaining: me.cash ?? 0 }
      : { ok: false, error: '이미 모든 코스메틱 상품을 보유 중이거나 캐쉬가 부족해요.' };
  }
  try {
    const res = await fetch(`${base}/api/shop/cash-buy-all`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await auth.shopHeaders()) },
      body: '{}',
    });
    const data = (await res.json()) as { ok?: boolean; boughtCount?: number; totalSpent?: number; cashRemaining?: number; error?: string };
    if (!res.ok || !data.ok) return { ok: false, error: data.error ?? '일괄 구매에 실패했어요.' };
    if (typeof data.cashRemaining === 'number') auth.me.cash = data.cashRemaining;
    return { ok: true, boughtCount: data.boughtCount, totalSpent: data.totalSpent, cashRemaining: data.cashRemaining };
  } catch (e) {
    return { ok: false, error: (e as Error).message || '결제 서버 통신 오류' };
  }
}

/** PayPal 실결제 연동 · 어드민 캐쉬 진단 점검 */
export async function runPgSystemTest(auth: Authority): Promise<PgSystemTestResult> {
  const base = auth.shopServerUrl();
  if (!auth.online || !base) {
    return {
      ok: false, mode: 'unconfigured', isAdmin: false, cash: 0, allCatalogKrw: 0,
      steps: [{ name: '서버 연결 확인', ok: false, detail: '구글 로그인으로 게임 서버(2567)에 접속해야 PayPal 연동을 점검할 수 있어요.' }],
      error: '오프라인 상태입니다.',
    };
  }
  try {
    const res = await fetch(`${base}/api/shop/test-connection`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await auth.shopHeaders()) },
      body: '{}',
    });
    const data = (await res.json()) as PgSystemTestResult;
    if (!res.ok) return { ...data, ok: false, steps: data.steps ?? [{ name: '요청 실패', ok: false, detail: data.error ?? '점검 실패' }] };
    return data;
  } catch (e) {
    return {
      ok: false, mode: 'unconfigured', isAdmin: false, cash: 0, allCatalogKrw: 0,
      steps: [{ name: '네트워크 오류', ok: false, detail: (e as Error).message || '결제 서버와 통신할 수 없어요.' }],
      error: (e as Error).message,
    };
  }
}

async function shopPost(auth: Authority, path: string, body: unknown): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const base = auth.shopServerUrl();
  if (!auth.online || !base) return { ok: false, status: 0, data: { error: '게임 서버에 접속한 상태에서 이용할 수 있어요.' } };
  try {
    const res = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await auth.shopHeaders()) },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: res.ok, status: res.status, data };
  } catch (e) {
    return { ok: false, status: 0, data: { error: (e as Error).message || '결제 서버와 통신할 수 없어요.' } };
  }
}

/** 무통장 입금 주문 취소 (입금 전) */
export async function cancelBankOrder(auth: Authority, orderId: string): Promise<{ ok: boolean; error?: string }> {
  const r = await shopPost(auth, '/api/shop/bank-cancel', { orderId });
  return { ok: r.ok, error: r.data.error as string | undefined };
}

/** 운영자: 입금 확인 대기 목록 */
export async function fetchBankOrders(auth: Authority): Promise<{ ok: boolean; orders: BankOrderRow[]; error?: string }> {
  const base = auth.shopServerUrl();
  if (!auth.online || !base) return { ok: false, orders: [], error: '게임 서버에 접속한 상태에서 이용할 수 있어요.' };
  try {
    const res = await fetch(`${base}/api/shop/admin/bank-orders`, { headers: await auth.shopHeaders() });
    const data = (await res.json().catch(() => ({}))) as { orders?: BankOrderRow[]; error?: string };
    return { ok: res.ok, orders: data.orders ?? [], error: data.error };
  } catch (e) {
    return { ok: false, orders: [], error: (e as Error).message };
  }
}

/** 운영자: 입금 확인(승인 → 캐쉬 지급) 또는 거절 */
export async function decideBankOrder(auth: Authority, orderId: string, approve: boolean): Promise<{ ok: boolean; message?: string }> {
  const r = await shopPost(auth, `/api/shop/admin/bank-orders/${approve ? 'approve' : 'reject'}`, { orderId });
  return { ok: r.ok, message: (r.data.message ?? r.data.error) as string | undefined };
}
